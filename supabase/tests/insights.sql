-- Proves the figures behind Insights against amounts worked out by hand. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/insights.sql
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

-- Fixed dates in 2025, so the figures below don't depend on the day the test runs.
do $$
declare
  ana uuid := gen_random_uuid();
  ben uuid := gen_random_uuid();
  trip uuid := gen_random_uuid();
  phone uuid := gen_random_uuid();
  wallet uuid := gen_random_uuid();
  savings uuid := gen_random_uuid();
  mistake uuid := gen_random_uuid();
  typo uuid := gen_random_uuid();
  lunch uuid := gen_random_uuid();
  now_goal uuid := gen_random_uuid();
  cal uuid := gen_random_uuid();
  home uuid := gen_random_uuid();
  others uuid := gen_random_uuid();
  feast uuid := gen_random_uuid();
  oops uuid := gen_random_uuid();
  fridge uuid := gen_random_uuid();
  gate uuid := gen_random_uuid();
  slip uuid := gen_random_uuid();
  boat uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where name = 'Dining');
  transport uuid := (select id from public.transaction_categories where name = 'Transport');
  salary uuid := (select id from public.transaction_categories where name = 'Salary');
  refund uuid := (select id from public.transaction_categories where name = 'Refund');
  got jsonb;
begin
  insert into auth.users (id, aud, role, email) values
    (ana, 'authenticated', 'authenticated', 'ana@in.test'), (ben, 'authenticated', 'authenticated', 'ben@in.test');

  perform pg_temp.act_as(ben);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values
    ('income', 'Ben salary', 9999999, salary, '2025-11-15'), ('expense', 'Ben lunch', 8888888, dining, '2025-11-15');
  perform public.create_savings_goal(gen_random_uuid(), 'Ben goal', 7777777, 'other', 'target', null, '', 7777777);

  perform pg_temp.act_as(ana);
  insert into public.money_pockets (id, name, color, icon) values (wallet, 'Wallet', 'black', 'wallet'), (savings, 'Envelope', 'white', 'gift');
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on, pocket_id) values
    (gen_random_uuid(), 'income', 'October salary', 3000000, salary, '2025-10-31', null),
    (gen_random_uuid(), 'income', 'November salary', 3000001, salary, '2025-11-01', wallet),
    (gen_random_uuid(), 'income', 'Shoes returned', 150000, refund, '2025-11-30', null),
    (gen_random_uuid(), 'expense', 'Jeep', 1300, transport, '2025-10-01', null),
    (gen_random_uuid(), 'expense', 'Jeep', 1500, transport, '2025-11-01', null),
    (gen_random_uuid(), 'expense', 'Dinner', 85050, dining, '2025-11-30', wallet),
    (lunch, 'expense', 'Lunch twice', 85050, dining, '2025-11-30', null),
    (gen_random_uuid(), 'expense', 'December', 999, dining, '2025-12-01', null);
  update public.financial_transactions set voided_at = now() where id = lunch;
  -- Moving money between pockets is neither income nor spending.
  insert into public.pocket_entries (to_pocket_id, amount, entry_date) values (wallet, 500000, '2025-11-02');
  insert into public.pocket_entries (from_pocket_id, to_pocket_id, amount, entry_date) values (wallet, savings, 200000, '2025-11-03');

  insert into public.savings_goals (id, name, target_amount, category, icon) values (trip, 'Trip', 100000, 'travel', 'plane'), (phone, 'Phone', 900000, 'gadgets', 'smartphone');
  insert into public.savings_goal_entries (id, goal_id, type, amount, entry_date) values
    (gen_random_uuid(), trip, 'deposit', 110000, '2025-10-05'),
    (gen_random_uuid(), phone, 'deposit', 40000, '2025-11-30'),
    (mistake, phone, 'deposit', 70000, '2025-11-06'),
    (typo, phone, 'deposit', 90000, '2025-11-07'),
    (gen_random_uuid(), trip, 'withdrawal', 5000, '2025-11-08');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date, reverses_id) values (phone, 'withdrawal', 1, '2025-11-06', mistake);
  perform public.correct_goal_entry(typo, gen_random_uuid(), 'deposit', 9000, '2025-11-01');

  insert into public.budgets (name, category_id, amount, starts_on, ends_on) values
    ('Eating out', dining, 100000, '2025-11-01', '2025-11-30'), ('Rides', transport, 50000, '2025-10-20', '2025-11-10'), ('Later', dining, 100000, '2025-12-01', '2025-12-31');
  update public.budgets set archived_at = now() where name = 'Eating out';
  insert into public.budgets (name, category_id, amount, starts_on, ends_on) values ('Eating out again', dining, 170100, '2025-11-01', '2025-11-30');

  got := public.insights_overview('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31', 'month');
  assert got -> 'current' = '{"income": 3150001, "expenses": 86550, "contributions": 49000, "withdrawals": 5000, "contribution_count": 2}',
    'the period, first and last day included: no voids, pocket moves, cancelled entries or reversals: ' || (got -> 'current')::text;
  assert got -> 'previous' = '{"income": 3000000, "expenses": 1300, "contributions": 110000, "withdrawals": 0, "contribution_count": 1}', 'the period before';
  assert got -> 'series' = '[{"starts_on": "2025-11-01", "income": 3150001, "expenses": 86550}]', 'by month';
  assert got -> 'goals' = '{"active": 1, "completed": 1}', 'goals as they are now';
  assert got -> 'budgets' = '{"count": 2, "amount": 220100, "spent": 86550}'::jsonb,
    'budgets that touch the period, each over its own days, without the archived one: ' || (got -> 'budgets')::text;
  assert (select array_agg(r ->> 'title') from jsonb_array_elements(got -> 'recent') with ordinality x(r, place) where place = 4) = array['Trip']
    and jsonb_array_length(got -> 'recent') = 6 and got #>> '{recent,0,day}' = '2025-11-30' and got #>> '{recent,5,day}' = '2025-11-01',
    'the newest six, without what was cancelled: ' || (got -> 'recent')::text;

  -- The savings figures have to agree with the balances the goals show.
  got := public.insights_overview('2000-01-01', public.today_in_manila(), '1990-01-01', '1999-12-31', 'year');
  assert (got #>> '{current,contributions}')::bigint - (got #>> '{current,withdrawals}')::bigint
    = (select sum(balance) from public.savings_goal_summaries), 'contributions less withdrawals are the balances';
  assert (select sum((s ->> 'income')::bigint - (s ->> 'expenses')::bigint) from jsonb_array_elements(got -> 'series') s)
    = (select income - expenses from public.money_position()), 'and the bars add up to the money position';
  assert got -> 'previous' ->> 'income' = '0', 'an empty period is zero, not nothing';

  got := public.insights_overview('2025-11-24', '2025-11-30', '2025-11-17', '2025-11-23', 'day');
  assert jsonb_array_length(got -> 'series') = 7 and got #> '{series,0}' = '{"starts_on": "2025-11-24", "income": 0, "expenses": 0}', 'every day has a bar, the empty ones too';

  perform pg_temp.act_as(ben);
  got := public.insights_overview('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31', 'month');
  assert got -> 'current' ->> 'income' = '9999999' and got -> 'current' ->> 'expenses' = '8888888', 'everyone gets their own figures only';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select public.insights_overview(''2025-11-01'', ''2025-11-30'', ''2025-10-01'', ''2025-10-31'', ''month'')', 'permission denied');
  -- Income and expenses.
  perform pg_temp.act_as(ana);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values
    ('expense', 'Rent', 1000, transport, '2025-06-01'), ('expense', ' rent ', 1001, transport, '2025-07-31'),
    ('expense', 'RENT', 1000, transport, '2025-08-15'), ('expense', 'Rent', 500, transport, '2025-08-16'),
    ('expense', 'Twice only', 100, transport, '2025-10-02'), ('expense', 'Twice only', 100, transport, '2025-10-20'),
    ('expense', 'Old habit', 100, transport, '2025-03-01'), ('expense', 'Old habit', 100, transport, '2025-04-01'),
    ('expense', 'Old habit', 100, transport, '2025-05-31'), ('expense', 'Last year', 700, dining, '2024-12-01'),
    ('expense', 'Too long ago', 900, dining, '2024-11-30');
  got := public.insights_spending('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31');
  assert got -> 'current' = '{"income": 3150001, "expenses": 86550, "count": 4}' and got -> 'previous' = '{"income": 3000000, "expenses": 1500, "count": 4}',
    'the same totals as the overview: ' || (got -> 'current')::text || (got -> 'previous')::text;
  assert (select jsonb_agg(c -> 'name' || jsonb_build_array(c -> 'amount', c -> 'previous', c -> 'count')) from jsonb_array_elements(got -> 'categories') c)
    = '[["Salary", 3000001, 3000000, 1], ["Refund", 150000, 0, 1], ["Dining", 85050, 0, 1], ["Transport", 1500, 1500, 1]]',
    'by category, with the period before and without voids: ' || (got -> 'categories')::text;
  assert jsonb_array_length(got -> 'months') = 12 and got #> '{months,0}' = '{"starts_on": "2024-12-01", "income": 0, "expenses": 700}'
    and got #> '{months,11}' = '{"starts_on": "2025-11-01", "income": 3150001, "expenses": 86550}', 'twelve months: ' || (got -> 'months')::text;
  assert got -> 'days' = '{"count": 2, "top": {"day": "2025-11-30", "amount": 85050}}', 'the highest-spending day: ' || (got -> 'days')::text;
  assert got -> 'recurring' = '[{"title": "Rent", "category": "Transport", "icon": "bus", "months": 3, "monthly": 1167, "last_on": "2025-08-16"}]',
    'three different months of the last six, however the name was typed: ' || (got -> 'recurring')::text;

  got := public.insights_spending('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31', dining);
  assert got -> 'current' = '{"income": 0, "expenses": 85050, "count": 1}' and jsonb_array_length(got -> 'categories') = 1
    and got #>> '{months,11,expenses}' = '85050' and got -> 'recurring' = '[]', 'one category alone';
  got := public.insights_spending('2025-06-01', '2025-11-30', '2022-01-01', '2024-11-30');
  assert got #>> '{previous,expenses}' = '900' and got #>> '{months,0,starts_on}' = '2024-12-01', 'a period before that starts long ago is complete';

  perform pg_temp.act_as(ben);
  got := public.insights_spending('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31');
  assert got -> 'current' = '{"income": 9999999, "expenses": 8888888, "count": 2}' and jsonb_array_length(got -> 'categories') = 2, 'only their own';
  got := public.insights_spending('2020-01-01', '2020-01-31', '2019-12-01', '2019-12-31');
  assert got -> 'categories' = '[]' and got -> 'recurring' = '[]' and got -> 'days' = '{"count": 0, "top": null}', 'nothing recorded';
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select public.insights_spending(''2025-11-01'', ''2025-11-30'', ''2025-10-01'', ''2025-10-31'')', 'permission denied');
  -- Savings.
  perform pg_temp.act_as(ana);
  insert into public.savings_goals (id, name, target_amount, category, icon) values (now_goal, 'Now', 50000, 'other', 'piggy-bank');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values
    (now_goal, 'deposit', 7000, public.today_in_manila() - 90), (now_goal, 'deposit', 5000, public.today_in_manila() - 89),
    (now_goal, 'withdrawal', 1000, public.today_in_manila());
  got := public.insights_savings('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31');
  assert got -> 'current' = '{"contributions": 49000, "withdrawals": 5000, "contribution_count": 2}'
    and got -> 'previous' = '{"contributions": 110000, "withdrawals": 0, "contribution_count": 1}', 'the same totals as the overview: ' || (got -> 'current')::text;
  assert jsonb_array_length(got -> 'months') = 12 and got #> '{months,9}' = '{"starts_on": "2025-09-01", "contributions": 0, "withdrawals": 0, "balance": 0}'
    and got #> '{months,10}' = '{"starts_on": "2025-10-01", "contributions": 110000, "withdrawals": 0, "balance": 110000}'
    and got #> '{months,11}' = '{"starts_on": "2025-11-01", "contributions": 49000, "withdrawals": 5000, "balance": 154000}', 'months: ' || (got -> 'months')::text;
  assert (select jsonb_object_agg(g ->> 'name', jsonb_build_array(g -> 'balance', g -> 'contributions', g -> 'previous', g -> 'recent_net', g -> 'status')) from jsonb_array_elements(got -> 'goals') g)
    = '{"Trip": [105000, 0, 110000, 0, "completed"], "Phone": [49000, 49000, 0, 0, "active"], "Now": [11000, 0, 0, 4000, "active"]}', 'goals: ' || (got -> 'goals')::text;
  assert jsonb_array_length(got -> 'recent') = 3 and got #>> '{recent,0,day}' = '2025-11-30', 'the latest entries of the period';

  got := public.insights_savings('2026-01-01', public.today_in_manila(), '2025-01-01', '2025-12-31');
  assert (got #>> '{months,11,balance}')::bigint = (select sum(balance) from public.savings_goal_summaries),
    'the line ends at the balances the goals show, older entries included: ' || (got -> 'months')::text;
  got := public.insights_savings('2025-11-01', '2025-11-15', '2025-10-01', '2025-10-15', phone);
  assert got #> '{months,11}' = '{"starts_on": "2025-11-01", "contributions": 9000, "withdrawals": 0, "balance": 9000}'
    and jsonb_array_length(got -> 'goals') = 1 and got #>> '{previous,contributions}' = '0', 'one goal alone, and nothing after the last day: ' || (got -> 'months')::text;

  -- Budgets. The archived one covered the same expenses.
  got := public.insights_budgets('2025-11-01', '2025-11-30');
  assert (select jsonb_agg(jsonb_build_array(b -> 'name', b -> 'amount', b -> 'spent')) from jsonb_array_elements(got -> 'budgets') b)
    = '[["Eating out again", 170100, 85050], ["Rides", 50000, 1600]]', 'each over its own days: ' || (got -> 'budgets')::text;
  assert got #> '{months,10}' = '{"starts_on": "2025-10-01", "amount": 50000, "spent": 1600}'
    and got #> '{months,11}' = '{"starts_on": "2025-11-01", "amount": 170100, "spent": 85050}' and got #>> '{months,0,amount}' = '0', 'by the month they start in: ' || (got -> 'months')::text;
  got := public.insights_budgets('2025-11-11', '2025-11-30');
  assert jsonb_array_length(got -> 'budgets') = 1 and got #>> '{months,10,amount}' = '50000', 'a budget that ended before the period is history only';
  got := public.insights_budgets('2025-11-01', '2025-11-30', transport);
  assert jsonb_array_length(got -> 'budgets') = 1 and got #>> '{months,11,amount}' = '0', 'one category alone';

  perform pg_temp.act_as(ben);
  assert public.insights_budgets('2025-11-01', '2025-11-30') -> 'budgets' = '[]', 'nobody else''s budgets';
  assert public.insights_savings('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31', phone) -> 'goals' = '[]'
    and public.insights_savings('2000-01-01', public.today_in_manila(), '1999-01-01', '1999-12-31', phone) #>> '{current,contributions}' = '0', 'nor their goals, even by id';
  assert jsonb_array_length(public.insights_savings('2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') -> 'goals') = 1, 'only their own';
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select public.insights_savings(''2025-11-01'', ''2025-11-30'', ''2025-10-01'', ''2025-10-31'')', 'permission denied');
  perform pg_temp.refused('select public.insights_budgets(''2025-11-01'', ''2025-11-30'')', 'permission denied');
  -- Shared spaces: Ana and Ben share one, Cal has another.
  perform set_config('role', 'postgres', true);
  insert into auth.users (id, aud, role, email) values (cal, 'authenticated', 'authenticated', 'cal@in.test');
  perform pg_temp.act_as(cal);
  insert into public.shared_spaces (id, name, type) values (others, 'Others', 'friends');
  insert into public.shared_transactions (space_id, type, title, amount, category_id, occurred_on, paid_by) values (others, 'expense', 'Theirs', 7777, dining, '2025-11-05', cal);
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (boat, others, 'Boat', 5000, 'other', 'home');
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (others, boat, 'deposit', 4000, '2025-11-05');
  perform pg_temp.act_as(ana);
  insert into public.shared_spaces (id, name, type) values (home, 'Home', 'family');
  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role) values (home, ben, 'member'), (others, ana, 'viewer');
  update public.shared_space_members set joined_at = '2024-01-01';
  perform pg_temp.act_as(ana);
  insert into public.shared_transactions (id, space_id, type, title, amount, category_id, occurred_on, paid_by, split_method, split_member_ids, split_weights) values
    (feast, home, 'expense', 'Feast', 10001, dining, '2025-11-30', ana, 'equal', array[ana, ben], null);
  insert into public.shared_transactions (id, space_id, type, title, amount, category_id, occurred_on, paid_by) values
    (gen_random_uuid(), home, 'income', 'Rent from the lodger', 50000, salary, '2025-11-01', ana), (gen_random_uuid(), home, 'expense', 'Jeep', 900, transport, '2025-10-31', ana),
    (oops, home, 'expense', 'Typed twice', 10001, dining, '2025-11-30', ana);
  update public.shared_transactions set voided_at = now() where id = oops;
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (fridge, home, 'Fridge', 20000, 'other', 'home'), (gate, home, 'Gate', 1000, 'other', 'home');
  insert into public.shared_savings_goal_entries (id, space_id, goal_id, type, amount, entry_date) values
    (gen_random_uuid(), home, fridge, 'deposit', 3000, '2025-11-01'), (slip, home, fridge, 'deposit', 800, '2025-11-02'), (gen_random_uuid(), home, gate, 'deposit', 1000, '2025-10-02');
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date, reverses_id) values (home, fridge, 'withdrawal', 800, public.today_in_manila(), slip);
  insert into public.shared_budgets (space_id, name, category_id, amount, starts_on, ends_on) values (home, 'Food', dining, 9000, '2025-11-01', '2025-11-30'), (home, 'Rides', transport, 9000, '2025-10-01', '2025-10-31');
  perform pg_temp.act_as(ben);
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (home, fridge, 'deposit', 500, '2025-11-30');
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (home, fridge, 'withdrawal', 100, '2025-11-30');
  insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (home, feast, ben, 2000, public.today_in_manila());
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Private', 123456, dining, '2025-11-10');

  got := public.insights_shared(home, '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31');
  assert got -> 'current' = '{"income": 50000, "expenses": 10001, "contributions": 3500, "withdrawals": 100}',
    'a split expense counts once, and settling it, voids, reversals and private records don''t: ' || (got -> 'current')::text;
  assert got -> 'previous' = '{"income": 0, "expenses": 900, "contributions": 1000, "withdrawals": 0}', 'the period before: ' || (got -> 'previous')::text;
  assert jsonb_array_length(got -> 'months') = 12 and got #> '{months,11}' = (got -> 'current') || '{"starts_on": "2025-11-01"}' and got #> '{months,10}' = (got -> 'previous') || '{"starts_on": "2025-10-01"}', 'months: ' || (got -> 'months')::text;
  assert (select jsonb_agg(jsonb_build_array(c -> 'name', c -> 'amount', c -> 'previous')) from jsonb_array_elements(got -> 'categories') c) = '[["Salary", 50000, 0], ["Dining", 10001, 0], ["Transport", 0, 900]]', 'by category: ' || (got -> 'categories')::text;
  assert (select jsonb_object_agg(m ->> 'id', m -> 'amount') from jsonb_array_elements(got -> 'members') m) = jsonb_build_object(ana, 3000, ben, 500), 'what each person added: ' || (got -> 'members')::text;
  assert (select jsonb_agg(jsonb_build_array(g -> 'name', g -> 'balance', g -> 'status')) from jsonb_array_elements(got -> 'goals') g) = '[["Gate", 1000, "completed"], ["Fridge", 3400, "active"]]', 'goals: ' || (got -> 'goals')::text;
  assert (select jsonb_agg(jsonb_build_array(b -> 'name', b -> 'spent')) from jsonb_array_elements(got -> 'budgets') b) = '[["Food", 10001]]', 'budgets: ' || (got -> 'budgets')::text;
  assert got -> 'debts' = '{"open": 3000, "i_owe": 3000, "owed_to_me": 0}', 'what is still open after a payment: ' || (got -> 'debts')::text;

  assert public.insights_shared(home, '2020-01-01', public.today_in_manila(), '2010-01-01', '2019-12-31') -> 'current' = '{"income": 50000, "expenses": 10901, "contributions": 4500, "withdrawals": 100}',
    'a reversal is no withdrawal on the day it was made either';
  assert public.insights_shared(others, '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') is null, 'another space by its id gives nothing at all';
  assert public.insights_shared(gen_random_uuid(), '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') is null, 'like a space that doesn''t exist';
  perform pg_temp.act_as(ana);
  assert public.insights_shared(others, '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') #>> '{current,expenses}' = '7777', 'a viewer may read';
  assert public.insights_shared(home, '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') #>> '{current,contributions}' = '3500', 'in two spaces, each keeps its own savings';
  assert public.insights_shared(home, '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') -> 'debts' = '{"open": 3000, "i_owe": 0, "owed_to_me": 3000}', 'seen from the other side';
  perform set_config('role', 'postgres', true);
  update public.shared_space_members set status = 'removed', ended_at = now() where space_id = home and user_id = ben;
  perform pg_temp.act_as(ben);
  assert public.insights_shared(home, '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') is null, 'someone who was removed no longer sees it';
  perform pg_temp.act_as(ana);
  assert public.insights_shared(home, '2025-11-01', '2025-11-30', '2025-10-01', '2025-10-31') #>> '{current,contributions}' = '3500', 'but what they added still counts';
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused(format('select public.insights_shared(%L, ''2025-11-01'', ''2025-11-30'', ''2025-10-01'', ''2025-10-31'')', home), 'permission denied');
end;
$$;

rollback;

select 'insights: all checks passed' as result;
