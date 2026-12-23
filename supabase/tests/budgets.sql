-- Proves the budget rules and that one user cannot reach another's budgets. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/budgets.sql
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

do $$
declare
  ana uuid := gen_random_uuid();
  ben uuid := gen_random_uuid();
  cara uuid := gen_random_uuid();
  food uuid := gen_random_uuid();
  next_food uuid := gen_random_uuid();
  ben_food uuid := gen_random_uuid();
  lunch uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where type = 'expense' and name = 'Dining');
  transport uuid := (select id from public.transaction_categories where type = 'expense' and name = 'Transport');
  salary uuid := (select id from public.transaction_categories where type = 'income' and name = 'Salary');
  today date := public.today_in_manila();
  -- A period with today inside it, whatever day this runs.
  first_day date := today - 10;
  last_day date := today + 10;
  touched int;
  -- %L placeholders: category, amount, start, end
  add_one text := 'insert into public.budgets (name, category_id, amount, starts_on, ends_on) values (''Test'', %L, %L, %L, %L)';
begin
  insert into auth.users (id, aud, role, email) values
    (ana, 'authenticated', 'authenticated', 'ana@budgets.test'),
    (ben, 'authenticated', 'authenticated', 'ben@budgets.test'),
    (cara, 'authenticated', 'authenticated', 'cara@budgets.test');

  perform pg_temp.act_as(ben);
  insert into public.budgets (id, name, category_id, amount, starts_on, ends_on) values (ben_food, 'Ben''s food', dining, 700000, first_day, last_day);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Ben''s lunch', 99900, dining, today);

  perform pg_temp.act_as(ana);
  insert into public.budgets (id, name, category_id, amount, starts_on, ends_on) values (food, 'Eating out', dining, 100000, first_day, last_day);
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on) values
    (lunch, 'expense', 'Lunch', 25000, dining, today),
    (gen_random_uuid(), 'expense', 'First day', 10000, dining, first_day),
    (gen_random_uuid(), 'expense', 'Day before', 40000, dining, first_day - 1),
    (gen_random_uuid(), 'expense', 'Another category', 5000, transport, today),
    (gen_random_uuid(), 'income', 'Pay', 2500000, salary, today);

  assert (select spent = 35000 and remaining = 65000 and share_used = 0.35 and status = 'current' from public.budget_summaries where id = food),
    'spending is this category''s expenses inside the period, first day included, and only Ana''s';

  -- Edits and voids show at once
  update public.financial_transactions set amount = 100000 where id = lunch;
  assert (select spent = 110000 and remaining = -10000 from public.budget_summaries where id = food), 'an overspent budget goes below zero';
  update public.financial_transactions set category_id = transport where id = lunch;
  assert (select spent from public.budget_summaries where id = food) = 10000, 'a recategorised expense leaves the budget';
  update public.financial_transactions set category_id = dining, occurred_on = first_day - 1 where id = lunch;
  assert (select spent from public.budget_summaries where id = food) = 10000, 'an expense moved out of the period leaves the budget';
  update public.financial_transactions set occurred_on = today where id = lunch;
  update public.financial_transactions set voided_at = now() where id = lunch;
  assert (select spent from public.budget_summaries where id = food) = 10000, 'a voided expense leaves the budget';

  -- Validation
  perform pg_temp.refused(format(add_one, transport, 0, first_day, last_day), 'amount');
  perform pg_temp.refused(format(add_one, salary, 100, first_day, last_day), 'category_id');
  perform pg_temp.refused(format(add_one, transport, 100, last_day, first_day), 'budgets_dates_in_order');
  perform pg_temp.refused(format(add_one, transport, 100, '2026-01-01', '2026-02-01'), 'budgets_month_length');
  insert into public.budgets (name, category_id, amount, starts_on, ends_on) values
    ('Longest month', transport, 100, '2026-01-01', '2026-01-31'),
    ('Mid-month', transport, 100, '2026-02-15', '2026-03-14');

  -- No double counting
  perform pg_temp.refused(format(add_one, dining, 100, last_day, last_day + 5), 'budgets_no_overlap');
  insert into public.budgets (id, name, category_id, amount, starts_on, ends_on) values (next_food, 'Next', dining, 100000, last_day + 1, last_day + 20);
  assert (select status from public.budget_summaries where id = next_food) = 'upcoming', 'a later period is upcoming';
  perform pg_temp.refused(format('update public.budgets set starts_on = %L where id = %L', last_day, next_food), 'budgets_no_overlap');
  update public.budgets set archived_at = now() where id = food;
  assert (select status = 'archived' and spent = 10000 from public.budget_summaries where id = food), 'an archived budget still shows what was spent';
  update public.budgets set starts_on = last_day where id = next_food;
  perform pg_temp.refused(format('update public.budgets set archived_at = null where id = %L', food), 'budgets_no_overlap');

  -- Deleting a budget keeps the money history, and the log keeps the budget
  delete from public.budgets where id = food;
  assert (select count(*) from public.financial_transactions) = 5, 'deleting a budget deletes no transaction';
  assert (select changes -> 'amount' -> 'from' from public.financial_audit_logs where record_id = food and action = 'delete') = '100000',
    'the log keeps a deleted budget';

  -- Ownership
  perform pg_temp.refused(format('update public.budgets set owner_id = %L where id = %L', ben, next_food), 'permission denied');
  perform pg_temp.refused(format('update public.budgets set created_at = now() where id = %L', next_food), 'permission denied');
  assert not exists (select from public.budgets where id = ben_food), 'Ana cannot read Ben''s budget';
  assert not exists (select from public.budget_summaries where id = ben_food), 'or its summary';

  -- Without a filter only the write policies protect a row, so try that as someone who owns nothing.
  perform pg_temp.act_as(cara);
  update public.budgets set amount = 1;
  get diagnostics touched = row_count;
  assert touched = 0, 'an unfiltered update reaches nobody else''s budgets';
  delete from public.budgets;
  get diagnostics touched = row_count;
  assert touched = 0, 'an unfiltered delete reaches nobody else''s budgets';

  perform pg_temp.act_as(ben);
  assert (select amount = 700000 and spent = 99900 from public.budget_summaries where id = ben_food), 'Ben''s is unchanged and counts only his spending';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.budgets', 'permission denied');
  perform pg_temp.refused('select from public.budget_summaries', 'permission denied');

  perform set_config('role', 'postgres', true);
  delete from auth.users where id = ana;
  assert not exists (select from public.budgets where owner_id = ana), 'an account can be deleted with its budgets';
end;
$$;

rollback;

select 'budgets: all checks passed' as result;
