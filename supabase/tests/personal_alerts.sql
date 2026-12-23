-- Proves that budget alerts, milestones, receipt notices and shares reach the right person, once. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/personal_alerts.sql
begin;

create function pg_temp.act_as(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- What someone was told since the last time, as "type: text", oldest first. Reads as that person.
create function pg_temp.expect(person uuid, expected text[], what text) returns void language plpgsql as $$
declare
  got text[];
begin
  perform pg_temp.act_as(person);
  got := array(select type || ': ' || text from public.notifications where read_at is null order by created_at, text);
  update public.notifications set read_at = now() where read_at is null;
  if got is distinct from expected then
    raise exception 'FAILED: %: expected %, got %', what, expected, got;
  end if;
end;
$$;

do $$
declare
  ana uuid := gen_random_uuid();
  ben uuid := gen_random_uuid();
  cara uuid := gen_random_uuid();
  food uuid := gen_random_uuid();
  snack uuid := gen_random_uuid();
  laptop uuid := gen_random_uuid();
  first_deposit uuid := gen_random_uuid();
  receipt uuid := gen_random_uuid();
  trip uuid := gen_random_uuid();
  hotel uuid := gen_random_uuid();
  dinner uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where name = 'Dining');
  groceries uuid := (select id from public.transaction_categories where name = 'Groceries');
  other uuid := (select id from public.transaction_categories where type = 'expense' and name not in ('Dining', 'Groceries') limit 1);
  today date := public.today_in_manila();
  none text[] := '{}';
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data, email_confirmed_at) values
    (ana, 'authenticated', 'authenticated', 'ana@pa.test', '{"full_name": "Ana Cruz"}', now()),
    (ben, 'authenticated', 'authenticated', 'ben@pa.test', '{"full_name": "Ben Reyes"}', now()),
    (cara, 'authenticated', 'authenticated', 'cara@pa.test', '{"full_name": "Cara Lim"}', now());

  -- Budgets: 50, 75, 90 and 100%, once each
  perform pg_temp.act_as(ben);
  insert into public.budgets (name, category_id, amount, period, starts_on, ends_on) values ('Ben food', dining, 1000, 'monthly', today, today + 6);
  perform pg_temp.act_as(ana);
  insert into public.budgets (id, name, category_id, amount, period, starts_on, ends_on) values (food, 'Food', dining, 100000, 'monthly', today, today + 6);
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on) values (snack, 'expense', 'Snack', 49999, dining, today);
  perform pg_temp.expect(ana, none, 'a centavo under half is quiet');
  update public.financial_transactions set amount = 50000 where id = snack;
  perform pg_temp.expect(ana, array['budget_near_limit: The budget “Food” is 50% used'], 'exactly half');
  assert (select (space_id is null, entity_id, amount) = (true, food, 50000::bigint) from public.notifications), 'names the budget and what was spent';
  update public.financial_transactions set amount = 60000 where id = snack;
  perform pg_temp.expect(ana, none, 'more of the same step is quiet');
  update public.financial_transactions set amount = 89999 where id = snack;
  perform pg_temp.expect(ana, array['budget_near_limit: The budget “Food” is 89% used'], 'the 75% step, rounded down');
  update public.financial_transactions set amount = 90000 where id = snack;
  perform pg_temp.expect(ana, array['budget_near_limit: The budget “Food” is 90% used'], 'the 90% step');
  update public.financial_transactions set amount = 55000 where id = snack;
  perform pg_temp.expect(ana, none, 'going back down is quiet');
  update public.financial_transactions set amount = 80000 where id = snack;
  perform pg_temp.expect(ana, none, 'and so is a step that was passed before');
  update public.financial_transactions set amount = 100000 where id = snack;
  perform pg_temp.expect(ana, array['budget_over_limit: The budget “Food” has reached its limit'], 'all of it');
  update public.financial_transactions set amount = 200000 where id = snack;
  perform pg_temp.expect(ana, none, 'over it isn''t told a second time');
  update public.financial_transactions set voided_at = now() where id = snack;
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Again', 100000, dining, today);
  perform pg_temp.expect(ana, none, 'not even after a void');
  perform pg_temp.expect(ben, none, 'someone else''s spending never counts');
  perform pg_temp.act_as(ana);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Rice', 90000, groceries, today), ('expense', 'Old rice', 90000, groceries, today - 40);
  perform pg_temp.expect(ana, none, 'nor another category');
  perform pg_temp.act_as(ana);
  insert into public.budgets (name, category_id, amount, period, starts_on, ends_on) values ('Groceries', groceries, 80000, 'monthly', today, today + 6);
  perform pg_temp.expect(ana, array['budget_over_limit: The budget “Groceries” is over its limit'], 'a new budget counts what was already spent, skipping the lower steps');
  update public.financial_transactions set amount = 50000 where title = 'Rice';
  perform pg_temp.expect(ana, none, 'and doesn''t come back to them when spending goes down');

  -- Only this person's expenses of this category and period that weren't voided
  perform pg_temp.act_as(ben);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Ben bus', 10000, other, today);
  perform pg_temp.act_as(ana);
  insert into public.budgets (name, category_id, amount, period, starts_on, ends_on) values ('Bus', other, 10000, 'monthly', today, today + 6);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Old bus', 10000, other, today - 40), ('expense', 'Bus', 4000, other, today);
  update public.financial_transactions set voided_at = now() where title = 'Bus';
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Bus again', 4000, other, today);
  perform pg_temp.expect(ana, none, 'forty percent');
  perform pg_temp.act_as(ana);
  insert into public.budgets (name, category_id, amount, period, starts_on, ends_on) values ('Last month', groceries, 80000, 'monthly', today - 42, today - 36);
  perform pg_temp.expect(ana, none, 'a budget that ended is history');
  perform pg_temp.act_as(ana);
  insert into public.notification_settings (muted) values (array['budgets']);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Quiet', 10000, other, today);
  perform pg_temp.expect(ana, none, 'nobody hears what they turned off');

  -- Goals: a quarter, half, three quarters and all
  perform pg_temp.act_as(ana);
  insert into public.savings_goals (id, name, target_amount, category, icon) values (laptop, 'Laptop', 100000, 'gadgets', 'laptop');
  insert into public.savings_goal_entries (id, goal_id, type, amount, entry_date) values (first_deposit, laptop, 'deposit', 24999, today);
  perform pg_temp.expect(ana, none, 'under a quarter is quiet');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (laptop, 'deposit', 30000, today);
  perform pg_temp.expect(ana, array['goal_milestone: “Laptop” has reached 50% of its target'], 'only the highest step');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (laptop, 'withdrawal', 20000, today);
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (laptop, 'deposit', 20000, today);
  perform pg_temp.expect(ana, none, 'money taken out and put back repeats nothing');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (laptop, 'deposit', 45001, today);
  perform pg_temp.expect(ana, array['goal_completed: You reached your goal “Laptop”'], 'the whole target');
  update public.savings_goals set target_amount = 400000 where id = laptop;
  perform pg_temp.expect(ana, none, 'a higher target is quiet');
  update public.savings_goals set target_amount = 200000 where id = laptop;
  perform pg_temp.expect(ana, array['goal_milestone: “Laptop” has reached 50% of its target'], 'a lower one counts anew');

  -- Receipts
  perform pg_temp.act_as(ana);
  insert into public.receipts (id, image_hash) values (receipt, repeat('a', 64));
  perform pg_temp.expect(ana, none, 'an unread receipt is quiet');
  perform set_config('role', 'postgres', true);
  update public.receipts set reading = '{}' where id = receipt;
  update public.receipts set reading = '{"merchant": "x"}' where id = receipt;
  perform pg_temp.expect(ben, none, 'nobody else hears about it');
  perform pg_temp.expect(ana, array['receipt_read: A receipt was read. Check it and save it'], 'told once');
  perform pg_temp.act_as(ana);
  delete from public.receipts where id = receipt;
  assert not exists (select from public.notifications where type = 'receipt_read'), 'a removed receipt takes its notice along';

  -- Shared goals and shares
  insert into public.shared_spaces (id, name, type) values (trip, 'Trip', 'travel');
  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role) values (trip, ben, 'member'), (trip, cara, 'member');
  update public.notifications set read_at = now();
  perform pg_temp.act_as(ana);
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (hotel, trip, 'Hotel', 100000, 'travel', 'plane');
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (trip, hotel, 'deposit', 50000, today);
  perform pg_temp.expect(ben, array['contribution_recorded: Ana Cruz added to “Hotel”', 'goal_milestone: “Hotel” has reached 50% of its target'], 'the others hear about a shared milestone');
  perform pg_temp.expect(ana, none, 'whoever made it knows');
  perform pg_temp.act_as(ben);
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (trip, hotel, 'withdrawal', 10000, today), (trip, hotel, 'deposit', 10000, today);
  perform pg_temp.expect(cara, array['contribution_recorded: Ana Cruz added to “Hotel”', 'goal_milestone: “Hotel” has reached 50% of its target', 'contribution_recorded: Ben Reyes withdrew from “Hotel”', 'contribution_recorded: Ben Reyes added to “Hotel”'], 'once');
  perform pg_temp.expect(ana, array['contribution_recorded: Ben Reyes withdrew from “Hotel”', 'contribution_recorded: Ben Reyes added to “Hotel”', 'goal_milestone: “Hotel” has reached 50% of its target'], 'each person once');
  perform pg_temp.act_as(ana);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids) values (dinner, trip, 'expense', 'Dinner', dining, today, 90000, ana, 'equal', array[ana, ben]);
  perform pg_temp.expect(ben, array['split_assigned: Ana Cruz split “Dinner” with you. Your share'], 'who owes a part hears that part');
  assert (select amount from public.notifications where type = 'split_assigned') = 45000, 'and not the total';
  perform pg_temp.expect(cara, array['transaction_created: Ana Cruz added the expense “Dinner”'], 'the others hear about the expense');
  perform pg_temp.act_as(ben);
  insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids) values (trip, 'expense', 'Taxi', dining, today, 90000, ana, 'equal', array[ana, ben]);
  perform pg_temp.expect(ana, array['transaction_created: Ben Reyes added the expense “Taxi”'], 'whoever paid owes nothing');
  perform pg_temp.act_as(ben);
  assert not exists (select from public.notifications where user_id <> ben), 'only your own are visible';
end;
$$;

rollback;

select 'personal_alerts: all checks passed' as result;
