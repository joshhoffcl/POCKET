-- Proves the rules for shared transactions, splits and settlements. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/shared_transactions.sql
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

-- One person's part of an expense.
create function pg_temp.part(expense uuid, person uuid, out share bigint, out settled bigint, out outstanding bigint) language sql as $$
  select share, settled, outstanding from public.shared_split_balances where transaction_id = expense and member_id = person;
$$;

do $$
declare
  ana uuid := gen_random_uuid(); -- owner
  ben uuid := gen_random_uuid(); -- admin
  cara uuid := gen_random_uuid(); -- member
  dan uuid := gen_random_uuid(); -- viewer
  eve uuid := gen_random_uuid(); -- owns another space
  fay uuid := gen_random_uuid(); -- a second member
  trip uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  dinner uuid := gen_random_uuid();
  taxi uuid := gen_random_uuid();
  others_expense uuid := gen_random_uuid();
  paid uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where name = 'Dining');
  gifts uuid := (select id from public.transaction_categories where name = 'Gifts');
  today date := public.today_in_manila();
  person uuid;
  -- %L placeholders: space, amount, payer, method, people, weights
  spend text := format('insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids, split_weights) select v.space, ''expense'', ''Test'', %L, %L, v.amount, v.payer, v.method, v.people, v.weights from', dining, today)
    || ' (select %L::uuid as space, %L::bigint as amount, %L::uuid as payer, %L::text as method, %L::uuid[] as people, %L::bigint[] as weights) v';
  -- %L placeholders: space, expense, from, amount
  settle text := 'insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (%L, %L, %L, %L, public.today_in_manila())';
begin
  -- Shares always add up to the amount, for any amount and weights, and nobody is off by a whole centavo
  assert (
    select bool_and(total = amount and closest) from (
      select amount, (select sum(share) from private.split_shares(amount, weights)) as total,
        (select bool_and(abs(share - amount::numeric * weights[place] / (select sum(w) from unnest(weights) w)) < 1) from private.split_shares(amount, weights)) as closest
      from (
        select (random() * 10 ^ (1 + n % 11))::bigint + 1 as amount, array(select (random() * 10 ^ (1 + (n + i) % 8))::bigint + 1 from generate_series(1, 1 + n % 9) i) as weights
        from generate_series(1, 400) n
      ) cases
    ) results
  ), 'every split adds up exactly';
  assert array(select share from private.split_shares(100, array[1, 1, 1]) order by place) = array[34, 33, 33]::bigint[], 'the odd centavo goes to the first person';
  assert array(select share from private.split_shares(100000000000, array[3333, 3333, 3334]) order by place) = array[33330000000, 33330000000, 33340000000]::bigint[], 'large amounts keep every centavo';

  insert into auth.users (id, aud, role, email, raw_user_meta_data) values
    (ana, 'authenticated', 'authenticated', 'ana@tx.test', '{"full_name": "Ana Cruz"}'),
    (ben, 'authenticated', 'authenticated', 'ben@tx.test', '{"full_name": "Ben Reyes"}'),
    (cara, 'authenticated', 'authenticated', 'cara@tx.test', '{"full_name": "Cara Lim"}'),
    (dan, 'authenticated', 'authenticated', 'dan@tx.test', '{"full_name": "Dan Uy"}'),
    (eve, 'authenticated', 'authenticated', 'eve@tx.test', '{"full_name": "Eve Tan"}'),
    (fay, 'authenticated', 'authenticated', 'fay@tx.test', '{"full_name": "Fay Ong"}');
  perform pg_temp.act_as(eve);
  insert into public.shared_spaces (id, name, type) values (other, 'Other', 'custom');
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by) values (others_expense, other, 'expense', 'Theirs', dining, today, 500, eve);
  perform pg_temp.act_as(ana);
  insert into public.shared_spaces (id, name, type) values (trip, 'Trip', 'travel');
  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role) values (trip, ben, 'admin'), (trip, cara, 'member'), (trip, fay, 'member'), (trip, dan, 'viewer');

  -- The brief's example: 1,500 between three people, all paid by Ana
  perform pg_temp.act_as(cara);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids)
  values (dinner, trip, 'expense', 'Dinner', dining, today, 150000, ana, 'equal', array[ana, ben, cara]);
  assert (select created_by = cara and paid_by = ana from public.shared_transactions where id = dinner), 'whoever records it is on record, apart from whoever paid';
  assert (select count(*) = 3 and bool_and(share = 50000) from public.shared_split_balances where transaction_id = dinner), '1,500 between three is 500 each';
  assert (select outstanding from pg_temp.part(dinner, ana)) = 0 and (select outstanding from pg_temp.part(dinner, ben)) = 50000 and (select outstanding from pg_temp.part(dinner, cara)) = 50000, 'the payer owes nothing, the others 500';
  assert (select status = 'unsettled' and outstanding = 100000 from public.shared_transaction_summaries where id = dinner), 'and 1,000 is open';

  -- Other methods, and what each refuses
  execute format(spend, trip, 100000, ben, 'exact', array[ana, cara], array[25000, 75000]);
  execute format(spend, trip, 10001, ben, 'percentage', array[ana, ben, cara], array[3333, 3333, 3334]);
  execute format(spend, trip, 90000, ben, 'shares', array[ana, ben], array[2, 1]);
  assert (select count(*) = 0 from (select t.id from public.shared_transactions t join public.shared_expense_splits s on s.transaction_id = t.id group by t.id having sum(s.share) <> t.amount) wrong), 'every method adds up to the expense';
  assert exists (select from public.shared_split_balances where paid_by = ben and member_id = ana and share = 60000), 'two shares of three is two thirds';
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'exact', array[ana, cara], array[25000, 74999]), 'split_total');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'percentage', array[ana, cara], array[5000, 5001]), 'split_total');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'percentage', array[ana, cara], array[-5000, 15000]), 'split_invalid');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'shares', array[ana, cara], array[1, 0]), 'split_invalid');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'shares', array[ana, cara], array[1]), 'split_invalid');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'equal', array[ana, ana], null), 'split_invalid');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'equal', '{}', null), 'split_invalid');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'equal', null, null), 'split_invalid');
  perform pg_temp.refused(format(spend, trip, 100000, ben, 'guess', array[ana], array[1]), 'split_method_check');
  perform pg_temp.refused(format('insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids) values (%L, ''income'', ''x'', %L, %L, 5, %L, ''equal'', %L)', trip, gifts, today, ana, array[ana, ben]), 'only_expenses_split');

  -- People and places that don't belong
  perform pg_temp.refused(format(spend, trip, 100, eve, null, null, null), 'member_not_found');
  perform pg_temp.refused(format(spend, trip, 100, null, null, null, null), 'member_not_found');
  perform pg_temp.refused(format(spend, trip, 100, ana, 'equal', array[ana, eve], null), 'member_not_found');
  perform pg_temp.refused(format(spend, other, 100, eve, null, null, null), 'row-level security');
  perform pg_temp.refused(format(spend, trip, 0, ana, null, null, null), 'amount_check');
  perform pg_temp.refused(format('insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by) values (%L, ''expense'', ''x'', %L, %L, 5, %L)', trip, dining, today + 1, ana), 'future_date');
  perform pg_temp.refused(format('insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by) values (%L, ''income'', ''x'', %L, %L, 5, %L)', trip, dining, today, ana), 'category_id');
  perform pg_temp.refused(format('insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by, created_by) values (%L, ''expense'', ''x'', %L, %L, 5, %L, %L)', trip, dining, today, ana, ana), 'permission denied');
  perform pg_temp.act_as(dan);
  perform pg_temp.refused(format(spend, trip, 100, dan, null, null, null), 'row-level security');
  assert pg_temp.touched('update public.shared_transactions set title = ''x''') = 0, 'a viewer can''t edit';
  assert (select count(*) from public.shared_transaction_summaries where space_id = trip) = 4, 'but can read';

  -- Nobody writes shares, or rewrites who recorded what
  perform pg_temp.act_as(ana);
  perform pg_temp.refused(format('insert into public.shared_expense_splits (space_id, transaction_id, member_id, share) values (%L, %L, %L, 1)', trip, dinner, fay), 'permission denied');
  perform pg_temp.refused('update public.shared_expense_splits set share = 0', 'permission denied');
  perform pg_temp.refused('delete from public.shared_expense_splits', 'permission denied');
  perform pg_temp.refused('delete from public.shared_transactions', 'permission denied');
  perform pg_temp.refused('delete from public.shared_settlements', 'permission denied');
  perform pg_temp.refused('update public.shared_transactions set created_by = null', 'permission denied');
  perform pg_temp.refused(format('update public.shared_transactions set space_id = %L', other), 'permission denied');

  -- Editing: your own, or anything for owners and admins. The log keeps both versions in words
  perform pg_temp.act_as(fay);
  assert pg_temp.touched(format('update public.shared_transactions set amount = 1 where id = %L', dinner)) = 0, 'a member can''t edit what someone else recorded';
  assert pg_temp.touched(format('update public.shared_transactions set voided_at = now() where id = %L', dinner)) = 0, 'or void it';
  perform pg_temp.act_as(cara);
  update public.shared_transactions set amount = 160000, split_member_ids = array[ana, ben, cara, fay], title = 'Dinner at the pier' where id = dinner;
  assert (select count(*) = 4 and bool_and(share = 40000) from public.shared_expense_splits where transaction_id = dinner), 'an edit works the shares out again';
  assert (select changes -> 'split' -> 'to' -> 'shares' -> 3 = '{"name": "Fay Ong", "share": 40000}' and changes -> 'amount' = '{"from": 150000, "to": 160000}' and not changes ? 'paid_by' from public.shared_activity_logs where type = 'transaction_updated'), 'and the log says what changed';
  update public.shared_transactions set title = 'Dinner at the pier' where id = dinner;
  assert (select count(*) from public.shared_activity_logs where type = 'transaction_updated') = 1, 'saving without a change isn''t logged';

  -- Settling: the one who owes, the one who paid, or an admin. Never more than is owed
  perform pg_temp.refused(format(settle, trip, dinner, fay, 40000), 'not_your_settlement');
  perform pg_temp.refused(format(settle, trip, dinner, ana, 40000), 'nothing_owed');
  perform pg_temp.refused(format(settle, trip, dinner, dan, 40000), 'nothing_owed');
  perform pg_temp.refused(format(settle, trip, dinner, cara, 40001), 'settlement_too_large');
  perform pg_temp.refused(format(settle, trip, dinner, cara, 0), 'amount_check');
  perform pg_temp.refused(format(settle, trip, others_expense, cara, 100), 'transaction_not_found');
  perform pg_temp.refused(format(settle, other, others_expense, cara, 100), 'not_allowed');
  perform pg_temp.refused(format('insert into public.shared_settlements (space_id, transaction_id, from_member, to_member, amount, settled_on) values (%L, %L, %L, %L, 5, %L)', trip, dinner, cara, cara, today), 'permission denied');
  perform pg_temp.refused(format('insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (%L, %L, %L, 5, %L)', trip, dinner, cara, today + 1), 'future_date');
  insert into public.shared_settlements (id, space_id, transaction_id, from_member, amount, settled_on) values (paid, trip, dinner, cara, 15000, today);
  assert (select to_member = ana and created_by = cara from public.shared_settlements where id = paid), 'a settlement goes to whoever paid';
  perform pg_temp.refused(format(settle, trip, dinner, cara, 25001), 'settlement_too_large');
  execute format(settle, trip, dinner, cara, 25000);
  perform pg_temp.refused(format(settle, trip, dinner, cara, 1), 'already_settled');
  perform pg_temp.act_as(ana);
  execute format(settle, trip, dinner, fay, 40000);
  perform pg_temp.act_as(dan);
  perform pg_temp.refused(format(settle, trip, dinner, ben, 40000), 'not_allowed');
  assert pg_temp.touched('update public.shared_settlements set cancelled_at = now()') = 0, 'a viewer can''t cancel a settlement';

  -- Settling is bookkeeping: the expense, the totals and the income stay as they were
  perform pg_temp.act_as(ana);
  assert (select amount from public.shared_transactions where id = dinner) = 160000, 'the expense keeps its amount';
  assert (select spent = 360001 and spent_this_month = 360001 from public.shared_space_summaries where id = trip), 'spending counts each expense once';
  assert not exists (select from public.shared_transactions where type = 'income'), 'and nobody gets an income from it';
  assert (select owed_to_me = 40000 and i_owe = 25000 + 3333 + 60000 from public.shared_space_summaries where id = trip), 'the overview knows where the reader stands';
  assert (select amount = 88333 and expenses = 3 from public.shared_debts where from_member = ana and to_member = ben), 'debts add up per pair';

  -- While settlements stand, what they are based on can't change. Words can
  perform pg_temp.refused(format('update public.shared_transactions set amount = 200000 where id = %L', dinner), 'transaction_settled');
  perform pg_temp.refused(format('update public.shared_transactions set paid_by = %L where id = %L', ben, dinner), 'transaction_settled');
  perform pg_temp.refused(format('update public.shared_transactions set split_method = null where id = %L', dinner), 'transaction_settled');
  perform pg_temp.refused(format('update public.shared_transactions set voided_at = now() where id = %L', dinner), 'transaction_settled');
  update public.shared_transactions set notes = 'Table by the window' where id = dinner;

  -- Cancelling a settlement: once, by the people it concerns, and it stays on record
  perform pg_temp.act_as(fay);
  assert pg_temp.touched(format('update public.shared_settlements set cancelled_at = now() where id = %L', paid)) = 0, 'someone else''s settlement can''t be cancelled';
  perform pg_temp.refused('update public.shared_settlements set amount = 1', 'permission denied');
  perform pg_temp.act_as(cara);
  update public.shared_settlements set cancelled_at = '2020-01-01' where id = paid;
  assert (select cancelled_at > now() - interval '1 minute' and cancelled_by = cara and amount = 15000 from public.shared_settlements where id = paid), 'a cancelled settlement stays, with when and by whom';
  assert exists (select from public.shared_activity_logs where type = 'settlement_cancelled' and actor_id = cara and description = 'cancelled their settlement for “Dinner at the pier”'), 'and the log says it in words';
  perform pg_temp.refused(format('update public.shared_settlements set cancelled_at = null where id = %L', paid), 'settlement_cancelled');
  assert (select outstanding from pg_temp.part(dinner, cara)) = 15000, 'and the amount is owed again';
  perform pg_temp.act_as(ben);
  update public.shared_settlements set cancelled_at = now() where cancelled_at is null;
  assert (select outstanding from public.shared_transaction_summaries where id = dinner) = 120000, 'an admin can cancel them all';

  -- Voiding: once, for good, and out of every total
  update public.shared_transactions set voided_at = '2020-01-01', amount = 1, title = 'Hidden' where id = dinner;
  assert (select title = 'Dinner at the pier' and amount = 160000 and voided_by = ben and voided_at > now() - interval '1 minute' and status = 'voided' and outstanding = 0 from public.shared_transaction_summaries where id = dinner), 'voiding changes nothing else';
  assert (select spent from public.shared_space_summaries where id = trip) = 200001, 'a voided expense counts toward nothing';
  assert not exists (select from public.shared_debts where to_member = ana), 'and is owed by nobody';
  perform pg_temp.refused(format('update public.shared_transactions set voided_at = null where id = %L', dinner), 'transaction_voided');
  perform pg_temp.refused(format(settle, trip, dinner, cara, 100), 'transaction_voided');

  -- Someone who left stays on old expenses, and can't be put on new ones
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids) values (taxi, trip, 'expense', 'Taxi', dining, today, 30000, cara, 'equal', array[cara, ben, fay]);
  perform public.end_space_membership(trip, cara);
  perform pg_temp.refused(format(spend, trip, 100, cara, null, null, null), 'member_not_found');
  update public.shared_transactions set amount = 33000 where id = taxi;
  assert (select share from pg_temp.part(taxi, cara)) = 11000, 'an old expense can still be corrected with them on it';
  perform pg_temp.refused(format('update public.shared_transactions set paid_by = %L where id <> %L and voided_at is null', cara, taxi), 'member_not_found');
  perform pg_temp.act_as(cara);
  assert not exists (select from public.shared_transactions) and not exists (select from public.shared_expense_splits) and not exists (select from public.shared_settlements)
    and not exists (select from public.shared_split_balances) and not exists (select from public.shared_debts) and not exists (select from public.shared_transaction_summaries), 'a removed member sees none of it';
  assert pg_temp.touched(format('update public.shared_transactions set title = ''x'' where created_by = %L', cara)) = 0, 'or edits what they once recorded';

  -- An archived space is read-only
  perform pg_temp.act_as(ana);
  update public.shared_spaces set archived_at = now() where id = trip;
  perform pg_temp.refused(format(spend, trip, 100, ana, null, null, null), 'space_archived');
  perform pg_temp.refused(format('update public.shared_transactions set voided_at = now() where id = %L', taxi), 'space_archived');
  perform pg_temp.refused(format(settle, trip, taxi, ben, 100), 'space_archived');
  update public.shared_spaces set archived_at = null where id = trip;

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.shared_transactions', 'permission denied');
  perform pg_temp.refused('select from public.shared_expense_splits', 'permission denied');
  perform pg_temp.refused('select from public.shared_settlements', 'permission denied');
  perform pg_temp.refused('select from public.shared_split_balances', 'permission denied');
  perform pg_temp.refused('select from public.shared_debts', 'permission denied');
  perform pg_temp.refused('select from public.shared_transaction_summaries', 'permission denied');

  -- A deleted account leaves the amounts behind without a name
  perform set_config('role', 'postgres', true);
  delete from auth.users where id = cara;
  assert (select paid_by is null and amount = 33000 from public.shared_transactions where id = taxi), 'deleting an account changes no amount';
  assert (select sum(share) from public.shared_expense_splits where transaction_id = taxi) = 33000, 'or share';
  perform pg_temp.act_as(ana);
  update public.shared_transactions set amount = 36000 where id = taxi;
  assert (select count(*) = 3 and sum(share) = 36000 from public.shared_expense_splits where transaction_id = taxi), 'and the expense can still be corrected';
end;
$$;

rollback;

select 'shared_transactions: all checks passed' as result;
