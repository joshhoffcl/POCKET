-- Proves that plans come due on the right days, once, and record nothing without their owner’s choice. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/recurring.sql
begin;

create function pg_temp.act_as(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Runs a statement that must fail, and checks the reason.
create function pg_temp.refused(statement text, reason text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm not like '%' || reason || '%' then
      raise exception 'FAILED: % was refused for the wrong reason: %', statement, sqlerrm;
    end if;
    return;
  end;
  raise exception 'FAILED: allowed %', statement;
end;
$$;

-- How many rows a statement changes.
create function pg_temp.touched(statement text) returns int language plpgsql as $$
declare
  changed int;
begin
  execute statement;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

do $$
declare
  ana uuid := gen_random_uuid();
  ben uuid := gen_random_uuid();
  rent uuid := gen_random_uuid();
  phone uuid := gen_random_uuid();
  coffee uuid := gen_random_uuid();
  gym uuid := gen_random_uuid();
  pocket uuid := gen_random_uuid();
  home uuid := (select id from public.transaction_categories where name = 'Rent and home');
  salary uuid := (select id from public.transaction_categories where name = 'Salary');
  day date := public.today_in_manila();
  due uuid;
  first_day date;
  start date;
  step integer;
  plan text := 'insert into public.recurring_transactions (id, type, title, amount, category_id, every, unit, starts_on) values (%L, ''expense'', ''Rent'', 1000000, %L, %s, %L, %L)';
  record text := 'select public.record_occurrence(%L, ''Rent'', 1000000, %L, %L, null, null, '''')';
begin
  -- Dates: short months, leap years, and every day of three years against the plain definition.
  assert private.occurrence('2026-01-31', 1, 'month', 1) = '2026-02-28', 'January 31 plus a month';
  assert private.occurrence('2026-01-31', 1, 'month', 2) = '2026-03-31', 'the 31st didn''t come back';
  assert private.occurrence('2028-02-29', 12, 'month', 1) = '2029-02-28', 'February 29 plus a year';
  assert private.occurrence('2028-02-29', 12, 'month', 4) = '2032-02-29', 'February 29 didn''t come back';
  assert private.occurrence('2026-11-30', 3, 'month', 1) = '2027-02-28', 'a quarter later';
  assert private.occurrence('2026-12-23', 2, 'week', 3) = '2027-02-03', 'six weeks later';
  foreach start in array array['2025-01-31', '2024-02-29', '2025-06-15']::date[] loop
    for first_day in select generate_series(start - 5, start + 1100, interval '1 day')::date loop
      for step in select private.steps_until(start, v.every, v.unit, first_day)
        from (values (1, 'day'), (10, 'day'), (1, 'week'), (2, 'week'), (1, 'month'), (3, 'month'), (12, 'month')) v (every, unit)
        where private.occurrence(start, v.every, v.unit, private.steps_until(start, v.every, v.unit, first_day)) < first_day
          or (
            private.steps_until(start, v.every, v.unit, first_day) > 0
            and private.occurrence(start, v.every, v.unit, private.steps_until(start, v.every, v.unit, first_day) - 1) >= first_day
          )
      loop
        raise exception 'FAILED: wrong first day from % at %', start, first_day;
      end loop;
    end loop;
  end loop;

  insert into auth.users (id, email, raw_user_meta_data) values
    (ana, ana || '@pocket-e2e.dev', '{"full_name": "Ana Reyes"}'),
    (ben, ben || '@pocket-e2e.dev', '{"full_name": "Ben Cruz"}');

  -- A plan that began years ago starts now. It never fills in the past, and is no transaction.
  perform pg_temp.act_as(ana);
  execute format(plan, rent, home, 1, 'month', '2020-01-31');
  assert (select next_on >= day and next_on < day + 32 from public.recurring_transactions where id = rent), 'the next day is wrong';
  assert (select count(*) from public.recurring_occurrences) = 0, 'a new plan filled in the past';
  assert (select count(*) from public.financial_transactions) = 0, 'a plan is a transaction';
  assert (select not is_automatic from public.recurring_transactions where id = rent), 'automatic without a choice';

  perform pg_temp.refused(format(plan, gen_random_uuid(), salary, 1, 'month', day), 'foreign key');
  perform pg_temp.refused(format(plan, gen_random_uuid(), home, 0, 'month', day), 'every_check');
  perform pg_temp.refused(format(plan, gen_random_uuid(), home, 1, 'hour', day), 'unit_check');
  perform pg_temp.refused('update public.recurring_transactions set next_on = ''2020-01-01''', 'permission denied');
  perform pg_temp.refused(format('update public.recurring_transactions set owner_id = %L', ben), 'permission denied');
  perform pg_temp.refused(format('update public.recurring_transactions set ends_on = %L', '2019-01-01'), 'dates_in_order');
  perform pg_temp.refused(
    format('insert into public.recurring_occurrences (recurring_id, owner_id, due_on) values (%L, %L, %L)', rent, ana, day), 'permission denied'
  );
  perform pg_temp.refused('select private.run_recurring(''2030-01-01'')', 'permission denied');

  -- Due today: it waits, and counts for nothing until its owner records it. The job may run as often as it likes.
  update public.recurring_transactions set starts_on = day where id = rent;
  perform set_config('role', 'postgres', true);
  perform private.run_recurring(day);
  perform private.run_recurring(day);
  perform pg_temp.act_as(ana);
  assert (select count(*) from public.recurring_occurrences where status = 'waiting' and due_on = day) = 1, 'not due exactly once';
  assert (select count(*) from public.financial_transactions) = 0, 'recorded without its owner';
  assert (select count(*) from public.notifications where type = 'recurring_due') = 1, 'not told exactly once';
  assert (select next_on > day from public.recurring_transactions where id = rent), 'the plan didn''t move on';
  -- Changing the plan on the day it was due doesn't bring that day back.
  update public.recurring_transactions set every = 2 where id = rent;
  assert (select next_on > day from public.recurring_transactions where id = rent), 'the same day came back';

  -- Nobody else sees any of it, or can use it.
  due := (select id from public.recurring_occurrences);
  perform pg_temp.act_as(ben);
  assert (select count(*) from public.recurring_transactions) + (select count(*) from public.recurring_occurrences) = 0, 'Ben sees Ana''s plans';
  perform pg_temp.refused(format(record, due, home, day), 'occurrence_not_found');
  assert pg_temp.touched('delete from public.recurring_transactions') = 0, 'Ben deleted Ana''s plan';
  assert pg_temp.touched('update public.recurring_transactions set amount = 1') = 0, 'Ben changed Ana''s plan';
  assert pg_temp.touched('update public.recurring_occurrences set status = ''skipped''') = 0, 'Ben skipped Ana''s rent';

  -- Recording: once, even when it is sent twice.
  perform pg_temp.act_as(ana);
  perform pg_temp.refused(format(record, due, home, day + 1), 'future_date');
  execute format(record, due, home, day);
  perform pg_temp.refused(format(record, due, home, day), 'financial_transactions_pkey');
  assert (select expenses from public.transaction_totals()) = 1000000, 'the rent doesn''t count once';
  assert pg_temp.touched('update public.recurring_occurrences set status = ''skipped'', transaction_id = null') = 0, 'a recorded day was undone';

  -- By itself, only for the plan whose owner chose that. After a break it catches up, with the right dates.
  execute format(plan, coffee, home, 1, 'day', day);
  update public.recurring_transactions set is_automatic = true where id = coffee;
  perform set_config('role', 'postgres', true);
  update public.recurring_transactions set starts_on = day - 3 where id = coffee;
  update public.recurring_transactions set next_on = day - 3, next_step = 0 where id = coffee;
  perform private.run_recurring(day);
  perform private.run_recurring(day);
  perform pg_temp.act_as(ana);
  assert (select array_agg(t.occurred_on order by t.occurred_on) from public.recurring_occurrences o
    join public.financial_transactions t on t.id = o.transaction_id where o.recurring_id = coffee and o.is_automatic)
    = array[day - 3, day - 2, day - 1, day], 'the break wasn''t caught up once';
  assert (select count(*) from public.financial_transactions where created_by is null) = 4, 'an automatic record looks made by hand';
  assert (select count(*) from public.notifications where type = 'recurring_recorded') = 4, 'not told about automatic records';

  -- What can't be recorded waits for its owner, and doesn't hold up the others.
  perform public.create_money_pocket(pocket, 'Bills', 'graphite', 'wallet');
  execute format(plan, phone, home, 1, 'month', day);
  update public.recurring_transactions set is_automatic = true, pocket_id = pocket where id = phone;
  execute format(plan, gym, home, 1, 'week', day);
  perform set_config('role', 'postgres', true);
  perform private.run_recurring(day);
  perform pg_temp.act_as(ana);
  assert (select status = 'waiting' and problem = 'insufficient_pocket_balance' from public.recurring_occurrences where recurring_id = phone), 'an empty pocket paid';
  assert (select count(*) from public.notifications where type = 'recurring_failed') = 1, 'not told that it failed';
  assert (select status = 'waiting' from public.recurring_occurrences where recurring_id = gym), 'one failure held up another plan';
  perform pg_temp.act_as(ben);
  execute format(plan, gen_random_uuid(), home, 1, 'month', day);
  perform pg_temp.refused(format('update public.recurring_transactions set pocket_id = %L', pocket), 'foreign key');
  perform pg_temp.act_as(ana);

  -- Skipping, pausing, resuming, ending.
  update public.recurring_occurrences set status = 'skipped' where recurring_id = gym;
  perform pg_temp.refused(format(record, (select id from public.recurring_occurrences where recurring_id = gym), home, day), 'occurrence_not_found');
  update public.recurring_transactions set paused_at = now() where id = coffee;
  perform set_config('role', 'postgres', true);
  update public.recurring_transactions set next_on = day - 10, next_step = 0 where id = coffee;
  perform private.run_recurring(day);
  perform pg_temp.act_as(ana);
  assert (select count(*) from public.recurring_occurrences where recurring_id = coffee) = 4, 'a paused plan came due';
  update public.recurring_transactions set paused_at = null where id = coffee;
  assert (select next_on = day + 1 from public.recurring_transactions where id = coffee), 'resuming brought back the days in between';
  update public.recurring_transactions set ends_on = day where id = coffee;
  assert (select next_on is null from public.recurring_transactions where id = coffee), 'a plan goes on after its last day';

  -- Told ahead of time, once. Not when it is switched off.
  update public.recurring_transactions set starts_on = day + 2, remind_days = 3 where id = gym;
  update public.recurring_transactions set starts_on = day + 2, remind_days = 0 where id = rent;
  perform set_config('role', 'postgres', true);
  perform private.run_recurring(day);
  perform private.run_recurring(day);
  perform pg_temp.act_as(ana);
  assert (select count(*) from public.notifications where type = 'recurring_upcoming') = 1, 'not told ahead exactly once';

  -- Deleting a plan keeps what was recorded. What happened to it stays in the audit log, without the job's own steps.
  assert pg_temp.touched(format('delete from public.recurring_transactions where id = %L', coffee)) = 1, 'Ana can''t delete her plan';
  assert (select count(*) from public.financial_transactions) = 5, 'deleting a plan took its transactions along';
  assert exists (select from public.financial_audit_logs where record_id = coffee and action = 'delete'), 'the audit log misses a deleted plan';
  assert not exists (select from public.financial_audit_logs where table_name = 'recurring_transactions' and actor_id is null and not changes ? 'starts_on'), 'the job fills the audit log';
  -- A pocket without history can go. Its plan stays.
  assert pg_temp.touched(format('delete from public.money_pockets where id = %L', pocket)) = 1, 'a plan holds on to a pocket';
  assert (select pocket_id is null from public.recurring_transactions where id = phone), 'the plan lost more than its pocket';

  perform pg_temp.refused(
    format('insert into public.recurring_transactions (id, type, title, amount, category_id, every, unit, starts_on)
      select gen_random_uuid(), ''expense'', ''Many'', 1, %L, 1, ''month'', %L from generate_series(1, 101)', home, day), 'too_many_recurring'
  );

  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select count(*) from public.recurring_transactions', 'permission denied');
  perform pg_temp.refused('select count(*) from public.recurring_occurrences', 'permission denied');
  perform pg_temp.refused(format(record, due, home, day), 'permission denied');
  perform set_config('role', 'postgres', true);
end;
$$;

select 'recurring: all checks passed' as result;
rollback;
