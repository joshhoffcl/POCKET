-- Proves the pocket rules and that one user cannot reach another's pockets. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/pockets.sql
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

create function pg_temp.balance(pocket uuid) returns bigint language sql as $$
  select balance from public.money_pocket_summaries where id = pocket;
$$;

do $$
declare
  ana uuid := gen_random_uuid();
  ben uuid := gen_random_uuid();
  cara uuid := gen_random_uuid();
  food uuid := gen_random_uuid();
  fun uuid := gen_random_uuid();
  loose uuid := gen_random_uuid();
  goal uuid := gen_random_uuid();
  ben_pocket uuid := gen_random_uuid();
  lunch uuid := gen_random_uuid();
  gift uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where type = 'expense' and name = 'Dining');
  gifts uuid := (select id from public.transaction_categories where type = 'income' and name = 'Gifts');
  today date := public.today_in_manila();
  place record;
  touched int;
  -- %L placeholders: from, to, amount
  move text := 'insert into public.pocket_entries (from_pocket_id, to_pocket_id, amount, entry_date) values (%L, %L, %L, public.today_in_manila())';
  -- %L placeholders: type, amount, category, pocket
  add_one text := 'insert into public.financial_transactions (type, title, amount, category_id, occurred_on, pocket_id) values (%L, ''Test'', %L, %L, public.today_in_manila(), %L)';
begin
  insert into auth.users (id, aud, role, email) values
    (ana, 'authenticated', 'authenticated', 'ana@pockets.test'),
    (ben, 'authenticated', 'authenticated', 'ben@pockets.test'),
    (cara, 'authenticated', 'authenticated', 'cara@pockets.test');

  perform pg_temp.act_as(ben);
  perform public.create_money_pocket(ben_pocket, 'Ben''s pocket', 'black', 'wallet', initial_amount => 700000);

  perform pg_temp.act_as(ana);
  perform public.create_money_pocket(food, 'Food', 'black', 'utensils', target_amount => 500000, initial_amount => 100000);
  perform public.create_money_pocket(fun, 'Fun', 'silver', 'music');
  assert pg_temp.balance(food) = 100000 and pg_temp.balance(fun) = 0, 'a pocket opens with its starting amount';

  -- Transfers move money in one row
  execute format(move, food, fun, 30000);
  assert pg_temp.balance(food) = 70000 and pg_temp.balance(fun) = 30000, 'a transfer takes from one and adds to the other';
  assert (select count(*) from public.pocket_entries where from_pocket_id = food) = 1, 'and is one record';
  execute format(move, fun, null, 10000);
  assert pg_temp.balance(fun) = 20000, 'money can be taken out';
  perform pg_temp.refused(format(move, food, fun, 70001), 'insufficient_pocket_balance');
  perform pg_temp.refused(format(move, food, null, 70001), 'insufficient_pocket_balance');
  perform pg_temp.refused(format(move, food, food, 1), 'pocket_entries_two_ends');
  perform pg_temp.refused(format(move, null, null, 1), 'pocket_entries_two_ends');
  perform pg_temp.refused(format(move, null, food, 0), 'amount');
  perform pg_temp.refused(format(move, null, food, -5), 'amount');
  perform pg_temp.refused(format('insert into public.pocket_entries (to_pocket_id, amount, entry_date) values (%L, 1, %L)', food, today + 1), 'future_date');

  -- Spending is the transaction itself, never a copy
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on, pocket_id) values
    (lunch, 'expense', 'Lunch', 25000, dining, today, food),
    (gift, 'income', 'Gift', 5000, gifts, today, food);
  assert (select balance = 50000 and allocated = 75000 and spent = 25000 from public.money_pocket_summaries where id = food),
    'expenses lower a pocket and income raises it';
  perform pg_temp.refused(format(add_one, 'expense', 50001, dining, food), 'insufficient_pocket_balance');
  perform pg_temp.refused(format('update public.financial_transactions set amount = 75001 where id = %L', lunch), 'insufficient_pocket_balance');
  perform pg_temp.refused(format('update public.financial_transactions set pocket_id = %L where id = %L', fun, lunch), 'insufficient_pocket_balance');
  update public.financial_transactions set amount = 75000 where id = lunch;
  assert pg_temp.balance(food) = 0, 'a pocket can be spent to exactly zero';
  perform pg_temp.refused(format('update public.financial_transactions set voided_at = now() where id = %L', gift), 'insufficient_pocket_balance');
  update public.financial_transactions set voided_at = now() where id = lunch;
  assert pg_temp.balance(food) = 75000, 'voiding an expense gives the money back';
  assert (select count(*) from public.pocket_activity where pocket_id = food) = 4, 'the activity lists entries and transactions together, voided ones too';
  assert (select sum(amount) from public.pocket_activity where pocket_id = food and voided_at is null) = 75000, 'and adds up to the balance';
  assert (select other_pocket_name = 'Fun' and kind = 'transfer' and amount = -30000 from public.pocket_activity where pocket_id = food and other_pocket_id = fun),
    'a transfer names the other pocket';

  -- A pocket may go below zero only when its owner says so
  perform public.create_money_pocket(loose, 'Loose', 'gray', 'wallet', allow_overspend => true);
  execute format(add_one, 'expense', 4000, dining, loose);
  assert pg_temp.balance(loose) = -4000, 'overspending works when allowed';
  perform pg_temp.refused(format(move, loose, food, 1), 'insufficient_pocket_balance');
  update public.money_pockets set allow_overspend = false where id = loose;
  perform pg_temp.refused(format(add_one, 'expense', 1, dining, loose), 'insufficient_pocket_balance');
  execute format(move, null, loose, 1000);
  assert pg_temp.balance(loose) = -3000, 'a pocket below zero can always be topped up';

  -- Where the money is: 5,000 income and 4,000 spent, against 75,000 + 20,000 - 3,000 in pockets and 9,000 in a goal
  perform public.create_savings_goal(goal, 'Trip', 100000, 'travel', 'plane', initial_amount => 9000);
  select * into place from public.money_position();
  assert place.income = 5000 and place.expenses = 4000 and place.in_goals = 9000 and place.in_pockets = 92000
    and place.unassigned = -100000, 'every peso is in a goal, a pocket or neither';

  -- Archiving keeps everything and stops new links
  update public.money_pockets set archived_at = now() where id = food;
  assert pg_temp.balance(food) = 75000, 'an archived pocket keeps its balance';
  assert (select in_pockets from public.money_position()) = 17000, 'but it leaves the total until restored';
  perform pg_temp.refused(format(move, null, food, 1), 'pocket_archived');
  perform pg_temp.refused(format(move, food, fun, 1), 'pocket_archived');
  perform pg_temp.refused(format(add_one, 'expense', 1, dining, food), 'pocket_archived');
  update public.financial_transactions set title = 'Birthday gift' where id = gift;
  assert exists (select from public.financial_audit_logs where record_id = gift and changes ? 'title'), 'a linked transaction can still be renamed, and is logged';
  update public.money_pockets set archived_at = null where id = food;

  -- History can't be changed or removed
  perform pg_temp.refused(format('delete from public.money_pockets where id = %L', food), 'foreign key');
  perform pg_temp.refused('update public.pocket_entries set amount = 1', 'permission denied');
  perform pg_temp.refused('delete from public.pocket_entries', 'permission denied');
  perform pg_temp.refused(format('update public.money_pockets set owner_id = %L where id = %L', ben, food), 'permission denied');
  update public.money_pockets set name = 'Groceries' where id = food;
  assert (select changes -> 'name' from public.financial_audit_logs where record_id = food and changes ? 'name') = '{"from": "Food", "to": "Groceries"}',
    'a rename is logged';

  -- Ana against Ben
  assert not exists (select from public.money_pockets where id = ben_pocket), 'Ana cannot read Ben''s pocket';
  assert not exists (select from public.money_pocket_summaries where id = ben_pocket), 'or its summary';
  assert not exists (select from public.pocket_activity where pocket_id = ben_pocket), 'or its activity';
  perform pg_temp.refused(format(move, ben_pocket, food, 1), 'pocket_not_found');
  perform pg_temp.refused(format(move, food, ben_pocket, 1), 'pocket_not_found');
  perform pg_temp.refused(format(add_one, 'expense', 1, dining, ben_pocket), 'pocket_not_found');

  -- Without a filter only the write policies protect a row, so try that as someone who owns nothing.
  perform pg_temp.act_as(cara);
  update public.money_pockets set description = 'Hacked';
  get diagnostics touched = row_count;
  assert touched = 0, 'an unfiltered update reaches nobody else''s pockets';
  delete from public.money_pockets;
  get diagnostics touched = row_count;
  assert touched = 0, 'an unfiltered delete reaches nobody else''s pockets';
  select * into place from public.money_position();
  assert place.in_pockets = 0 and place.unassigned = 0, 'and nobody else''s money is counted';

  perform pg_temp.act_as(ben);
  assert pg_temp.balance(ben_pocket) = 700000, 'Ben''s is unchanged';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.money_pockets', 'permission denied');
  perform pg_temp.refused('select from public.pocket_entries', 'permission denied');
  perform pg_temp.refused('select from public.money_pocket_summaries', 'permission denied');
  perform pg_temp.refused('select from public.pocket_activity', 'permission denied');
  perform pg_temp.refused('select * from public.money_position()', 'permission denied');
  perform pg_temp.refused(format('select public.create_money_pocket(%L, ''x'', ''black'', ''x'')', gen_random_uuid()), 'permission denied');

  perform set_config('role', 'postgres', true);
  delete from auth.users where id = ana;
  assert not exists (select from public.money_pockets where owner_id = ana), 'an account can be deleted with its pockets';
end;
$$;

rollback;

select 'pockets: all checks passed' as result;
