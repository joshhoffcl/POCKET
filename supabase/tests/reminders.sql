-- Proves that reminders and summaries go to the right person, on the right day, once. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/reminders.sql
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
  laptop uuid := gen_random_uuid();
  trip uuid := gen_random_uuid();
  late uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where name = 'Dining');
  salary uuid := (select id from public.transaction_categories where name = 'Salary');
  day date := public.today_in_manila();
  monday date := date_trunc('week', public.today_in_manila()::timestamp);
  told text;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (ana, ana || '@pocket-e2e.dev', '{"full_name": "Ana Reyes"}'),
    (ben, ben || '@pocket-e2e.dev', '{"full_name": "Ben Cruz"}');

  -- ------------------------------------------------------ savings reminders
  perform pg_temp.act_as(ana);
  insert into public.savings_goals (id, name, target_amount, target_date, category, icon) values
    (laptop, 'Laptop', 5000000, day + 7, 'gadgets', 'laptop'), (trip, 'Trip', 100000, null, 'travel', 'plane');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (laptop, 'deposit', 1000000, day), (trip, 'deposit', 100000, day);
  insert into public.savings_reminders (goal_id, amount, unit, starts_on) values (laptop, 50000, 'week', day), (trip, null, 'day', day);
  assert (select next_on = day from public.savings_reminders where goal_id = laptop), 'the first day is wrong';
  perform pg_temp.refused('update public.savings_reminders set next_on = ''2020-01-01''', 'permission denied');
  perform pg_temp.refused('update public.savings_reminders set unit = ''hour''', 'unit_check');
  perform pg_temp.refused('select private.run_automation()', 'permission denied');
  perform pg_temp.act_as(ben);
  perform pg_temp.refused(
    format('insert into public.savings_reminders (goal_id, unit, starts_on) values (%L, ''day'', %L)', laptop, day), 'savings_reminders_pkey'
  );
  assert (select count(*) from public.savings_reminders) = 0, 'Ben sees Ana''s reminders';
  assert pg_temp.touched('delete from public.savings_reminders') = 0, 'Ben deleted Ana''s reminder';

  perform set_config('role', 'postgres', true);
  perform private.run_automation(day);
  perform private.run_savings_reminders(day);
  perform pg_temp.act_as(ana);
  assert (select count(*) from public.notifications where type = 'savings_reminder' and entity_id = laptop and amount = 50000) = 1, 'not reminded exactly once';
  assert (select count(*) from public.notifications where type = 'savings_reminder' and entity_id = trip) = 0, 'reminded about a goal that is reached';
  assert (select next_on = day + 7 from public.savings_reminders where goal_id = laptop), 'the reminder didn''t move on a week';
  assert (select count(*) from public.financial_transactions) = 0, 'a reminder recorded something';
  -- Three missed weeks give one reminder, and the weekday stays.
  perform set_config('role', 'postgres', true);
  perform private.run_savings_reminders(day + 23);
  perform pg_temp.act_as(ana);
  assert (select count(*) from public.notifications where type = 'savings_reminder') = 2, 'a break gives a pile of reminders';
  assert (select next_on = day + 28 from public.savings_reminders where goal_id = laptop), 'the weekday moved';
  assert pg_temp.touched(format('delete from public.savings_reminders where goal_id = %L', trip)) = 1, 'Ana can''t stop a reminder';

  -- -------------------------------------------------------------- deadlines
  -- Made today with a week to go: that isn't news.
  assert (select count(*) from public.notifications where type = 'goal_deadline') = 0, 'told about the deadline that was just chosen';
  perform set_config('role', 'postgres', true);
  delete from public.notifications where user_id = ana;
  insert into public.savings_goals (id, owner_id, name, target_amount, target_date, category, icon, created_at)
  values (late, ana, 'Roof', 200000, day + 7, 'home', 'house', now() - interval '60 days');
  perform private.run_savings_reminders(day);
  perform private.run_savings_reminders(day + 1);
  perform pg_temp.act_as(ana);
  assert (select array_agg(text) from public.notifications where type = 'goal_deadline' and entity_id = late)
    = array['“Roof” is due in 7 days and still needs ₱2,000.00'], 'the 7-day notice is wrong or repeated';
  perform set_config('role', 'postgres', true);
  perform private.run_savings_reminders(day + 6);
  perform private.run_savings_reminders(day + 7);
  perform private.run_savings_reminders(day + 8);
  perform pg_temp.act_as(ana);
  assert (select count(*) from public.notifications where type = 'goal_deadline' and entity_id = late) = 2, 'the last notice is missing or repeated';
  assert exists (select from public.notifications where entity_id = late and text like '%is due tomorrow%'), 'tomorrow isn''t called tomorrow';

  -- -------------------------------------------------------------- summaries
  -- Last week, Monday to Sunday. The day before and after, voided ones and other people's don't count.
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values
    ('expense', 'First day', 10000, dining, monday - 7), ('expense', 'Last day', 5050, dining, monday - 1),
    ('expense', 'Before', 900000, dining, monday - 8), ('expense', 'After', 800000, dining, monday),
    ('expense', 'Voided', 700000, dining, monday - 3), ('income', 'Pay', 2000000, salary, monday - 2);
  update public.financial_transactions set voided_at = now() where title = 'Voided';
  insert into public.recurring_transactions (id, type, title, amount, category_id, every, unit, starts_on) values
    (gen_random_uuid(), 'expense', 'Coffee', 1000, dining, 2, 'day', monday), (gen_random_uuid(), 'income', 'Salary', 5000, salary, 1, 'day', monday);
  insert into public.summary_schedules (kind, every) values ('money', 'week'), ('commitments', 'week'), ('goals', 'month');
  perform pg_temp.refused('insert into public.summary_schedules (kind, every) values (''money'', ''day'')', 'every_check');
  perform pg_temp.act_as(ben);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Ben''s', 600000, dining, monday - 2);
  assert (select count(*) from public.summary_schedules) = 0, 'Ben sees Ana''s choices';
  assert pg_temp.touched('delete from public.summary_schedules') = 0, 'Ben switched off Ana''s summary';

  -- Switched on today, so nothing about the week before.
  perform set_config('role', 'postgres', true);
  perform private.run_summaries(day);
  assert (select count(*) from public.notifications where user_id = ana and type like 'summary%') = 0, 'a summary of the time before it was switched on';
  update public.summary_schedules set created_at = now() - interval '90 days' where user_id = ana;
  perform private.run_automation(day);
  perform private.run_summaries(day);
  perform pg_temp.act_as(ana);
  told := (select text from public.notifications where type = 'summary_money');
  assert told like '%₱150.50 spent, ₱20,000.00 received', 'the week adds up wrong: ' || told;
  assert (select from_date = monday - 7 and to_date = monday - 1 from public.notifications where type = 'summary_money'), 'the wrong week';
  told := (select text from public.notifications where type = 'summary_commitments');
  assert told like '4 recurring expenses are planned%₱40.00 in total', 'the commitments are wrong: ' || told;
  assert (select count(*) from public.notifications where type = 'summary_goals') = 1, 'no goal summary, or two';
  assert (select count(*) from public.notifications where type like 'summary%') = 3, 'not one summary each';
  perform pg_temp.act_as(ben);
  assert (select count(*) from public.notifications) = 0, 'Ben was told something';

  -- ---------------------------------------------------------------- choices
  perform pg_temp.act_as(ana);
  insert into public.notification_settings (muted) values ('{goals,recurring}');
  perform pg_temp.refused('update public.notification_settings set muted = ''{everything}''', 'muted_check');
  perform pg_temp.refused(format('update public.notification_settings set user_id = %L', ben), 'permission denied');
  perform pg_temp.refused('insert into public.notifications (user_id, type, text) values (auth.uid(), ''goal_deadline'', ''x'')', 'permission denied');
  perform set_config('role', 'postgres', true);
  perform private.tell_person(ana, 'goal_deadline', 'muted', 'k1');
  perform private.tell_person(ana, 'recurring_due', 'muted', 'k2');
  perform private.tell_person(ana, 'savings_reminder', 'always', 'k3');
  perform private.tell_person(ana, 'budget_near_limit', 'not muted', 'k4');
  perform private.tell_person(ana, 'budget_near_limit', 'again', 'k4');
  perform private.tell_person(ben, 'goal_deadline', 'Ben didn''t mute it', 'k1');
  perform pg_temp.act_as(ana);
  assert (select array_agg(text order by dedupe_key) from public.notifications where dedupe_key like 'k_') = array['always', 'not muted'], 'choices aren''t kept';
  perform pg_temp.act_as(ben);
  assert (select count(*) from public.notifications) = 1, 'Ana''s choices are used for Ben';
  assert (select count(*) from public.notification_settings) = 0, 'Ben sees Ana''s choices';
  assert pg_temp.touched('update public.notification_settings set muted = ''{}''') = 0, 'Ben changed Ana''s choices';

  -- ------------------------------------------------- one part that breaks down
  perform set_config('role', 'postgres', true);
  create or replace function private.run_recurring(on_day date) returns void language plpgsql as 'begin raise exception ''broken''; end';
  update public.savings_reminders set next_on = day - 1 where goal_id = laptop;
  perform private.run_automation(day);
  assert exists (select from public.notifications where dedupe_key = format('save:%s:%s', laptop, day - 1)), 'one broken part stopped the others';
  assert exists (select from cron.job where jobname = 'run-automation' and schedule = '5 * * * *' and active), 'the job isn''t scheduled';

  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select count(*) from public.savings_reminders', 'permission denied');
  perform pg_temp.refused('select count(*) from public.summary_schedules', 'permission denied');
  perform pg_temp.refused('select count(*) from public.notification_settings', 'permission denied');
  perform set_config('role', 'postgres', true);
end;
$$;

select 'reminders: all checks passed' as result;
rollback;
