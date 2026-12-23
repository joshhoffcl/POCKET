-- Proves the transaction rules and that one user cannot reach another's transactions. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/transactions.sql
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
  lunch uuid := gen_random_uuid();
  pay uuid := gen_random_uuid();
  ben_pay uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where type = 'expense' and name = 'Dining');
  groceries uuid := (select id from public.transaction_categories where type = 'expense' and name = 'Groceries');
  salary uuid := (select id from public.transaction_categories where type = 'income' and name = 'Salary');
  today date := public.today_in_manila();
  totals record;
  touched int;
  -- %L placeholders: type, title, amount, category, date
  add_one text := 'insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values (%L, %L, %L, %L, %L)';
begin
  insert into auth.users (id, aud, role, email) values
    (ana, 'authenticated', 'authenticated', 'ana@transactions.test'),
    (ben, 'authenticated', 'authenticated', 'ben@transactions.test'),
    (cara, 'authenticated', 'authenticated', 'cara@transactions.test');

  perform pg_temp.act_as(ben);
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on)
  values (ben_pay, 'income', 'Ben''s pay', 9000000, salary, today);

  perform pg_temp.act_as(ana);
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on, payment_method, notes) values
    (pay, 'income', 'December pay', 2500000, salary, today - 5, 'bank-transfer', ''),
    (lunch, 'expense', 'Lunch', 25000, dining, today, 'cash', 'With the team');
  assert (select owner_id = ana and created_by = ana from public.financial_transactions where id = lunch), 'the creator is kept';

  select * into totals from public.transaction_totals();
  assert totals.income = 2500000 and totals.expenses = 25000, 'income and expenses are added up separately, and only Ana''s';
  select * into totals from public.transaction_totals(from_date => today);
  assert totals.income = 0 and totals.expenses = 25000, 'totals follow the period';
  select * into totals from public.transaction_totals(search_pattern => '%team%');
  assert totals.income = 0 and totals.expenses = 25000, 'totals follow the search, notes included';

  -- Validation
  perform pg_temp.refused(format(add_one, 'expense', 'Zero', 0, dining, today), 'amount');
  perform pg_temp.refused(format(add_one, 'expense', '  ', 100, dining, today), 'title');
  perform pg_temp.refused(format(add_one, 'transfer', 'Odd', 100, dining, today), 'type');
  perform pg_temp.refused(format(add_one, 'expense', 'Wrong kind', 100, salary, today), 'category_id');
  perform pg_temp.refused(format(add_one, 'expense', 'Tomorrow', 100, dining, today + 1), 'future_date');
  perform pg_temp.refused(format('update public.financial_transactions set type = %L where id = %L', 'income', lunch), 'category_id');
  perform pg_temp.refused(format('update public.financial_transactions set occurred_on = %L where id = %L', today + 1, lunch), 'future_date');

  -- Edits change the totals and are logged
  update public.financial_transactions set amount = 30000, category_id = groceries where id = lunch;
  assert (select expenses from public.transaction_totals()) = 30000, 'an edit changes the totals';
  assert (select expenses from public.transaction_totals(category => dining)) = 0, 'and leaves its old category';
  assert (select changes -> 'amount' from public.financial_audit_logs where record_id = lunch) = '{"from": 25000, "to": 30000}',
    'the old and new amounts are logged';

  -- Ownership and deletion
  perform pg_temp.refused(format('update public.financial_transactions set owner_id = %L where id = %L', ben, lunch), 'permission denied');
  perform pg_temp.refused(format('update public.financial_transactions set created_at = now() where id = %L', lunch), 'permission denied');
  perform pg_temp.refused(format('delete from public.financial_transactions where id = %L', lunch), 'permission denied');
  perform pg_temp.refused('insert into public.transaction_categories (type, name, icon, position) values (''income'', ''Mine'', ''x'', 1)', 'permission denied');

  -- Voiding
  update public.financial_transactions set voided_at = '2020-01-01', amount = 1, title = 'Sneaky' where id = lunch;
  assert (select amount = 30000 and title = 'Lunch' and voided_at = now() from public.financial_transactions where id = lunch),
    'voiding changes nothing else and uses the real time';
  assert (select expenses from public.transaction_totals()) = 0, 'a voided transaction counts toward nothing';
  perform pg_temp.refused(format('update public.financial_transactions set amount = 1 where id = %L', lunch), 'transaction_voided');
  perform pg_temp.refused(format('update public.financial_transactions set voided_at = null where id = %L', lunch), 'transaction_voided');

  -- Ana against Ben
  assert not exists (select from public.financial_transactions where id = ben_pay), 'Ana cannot read Ben''s transaction';
  update public.financial_transactions set voided_at = now() where id = ben_pay;
  get diagnostics touched = row_count;
  assert touched = 0, 'Ana cannot void Ben''s transaction';

  -- Without a filter only the write policies protect a row, so try that as someone who owns nothing.
  perform pg_temp.act_as(cara);
  update public.financial_transactions set notes = 'Hacked';
  get diagnostics touched = row_count;
  assert touched = 0, 'an unfiltered update reaches nobody else''s transactions';

  perform pg_temp.act_as(ben);
  assert (select amount = 9000000 and voided_at is null from public.financial_transactions where id = ben_pay), 'Ben''s is unchanged';
  assert not exists (select from public.financial_audit_logs), 'Ben cannot read Ana''s log';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.financial_transactions', 'permission denied');
  perform pg_temp.refused('select from public.transaction_categories', 'permission denied');
  perform pg_temp.refused('select * from public.transaction_totals()', 'permission denied');

  perform set_config('role', 'postgres', true);
  delete from auth.users where id = ana;
  assert not exists (select from public.financial_transactions where owner_id = ana), 'an account can be deleted with its transactions';
end;
$$;

rollback;

select 'transactions: all checks passed' as result;
