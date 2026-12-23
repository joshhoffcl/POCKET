-- Proves the savings goal rules and that one user cannot reach another's goals. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/savings_goals.sql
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
  trip uuid := gen_random_uuid();
  empty_goal uuid := gen_random_uuid();
  ben_goal uuid := gen_random_uuid();
  deposit uuid := gen_random_uuid();
  fixed uuid := gen_random_uuid();
  today date := public.today_in_manila();
  goal record;
  touched int;
begin
  insert into auth.users (id, aud, role, email) values
    (ana, 'authenticated', 'authenticated', 'ana@goals.test'),
    (ben, 'authenticated', 'authenticated', 'ben@goals.test'),
    (cara, 'authenticated', 'authenticated', 'cara@goals.test');

  perform pg_temp.act_as(ben);
  perform public.create_savings_goal(ben_goal, 'Ben''s bike', 1000000, 'other', 'bike', null, '', 300000);

  perform pg_temp.act_as(ana);
  perform public.create_savings_goal(trip, 'Baguio trip', 1000000, 'travel', 'plane', today + 90, 'Panagbenga', 250000);
  perform public.create_savings_goal(empty_goal, 'Laptop', 5500000, 'gadgets', 'laptop');

  select * into goal from public.savings_goal_summaries where id = trip;
  assert goal.balance = 250000 and goal.remaining = 750000 and goal.progress = 25 and goal.status = 'active',
    'the starting amount becomes the first ledger entry';
  assert (select owner_id = ana and created_by = ana from public.savings_goal_entries where goal_id = trip), 'the creator is kept';

  -- Validation
  perform pg_temp.refused(format('select public.create_savings_goal(%L, %L, 0, %L, %L)', gen_random_uuid(), 'Zero', 'other', 'x'), 'target_amount');
  perform pg_temp.refused(format('select public.create_savings_goal(%L, %L, 100, %L, %L)', gen_random_uuid(), '   ', 'other', 'x'), 'name');
  perform pg_temp.refused(format('select public.create_savings_goal(%L, %L, 100, %L, %L)', gen_random_uuid(), 'Odd', 'yachts', 'x'), 'category');
  perform pg_temp.refused(format('select public.create_savings_goal(%L, %L, 100, %L, %L)', trip, 'Twice', 'other', 'x'), 'savings_goals_pkey');
  perform pg_temp.refused(format('insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (%L, %L, -5, %L)', trip, 'deposit', today), 'amount');
  perform pg_temp.refused(format('insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (%L, %L, 5, %L)', trip, 'deposit', today + 1), 'future_date');

  -- Deposits, withdrawals and completion
  insert into public.savings_goal_entries (id, goal_id, type, amount, entry_date) values (deposit, trip, 'deposit', 750000, today - 3);
  select * into goal from public.savings_goal_summaries where id = trip;
  assert goal.status = 'completed' and goal.progress = 100 and goal.remaining = 0, 'reaching the target completes the goal';
  perform pg_temp.refused(format('insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (%L, %L, 1000001, %L)', trip, 'withdrawal', today), 'insufficient_goal_balance');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date, note) values (trip, 'withdrawal', 400000, today, 'Bus tickets');
  assert (select balance from public.savings_goal_summaries where id = trip) = 600000, 'a withdrawal lowers the balance';

  -- Corrections: 250000 + 750000 - 400000, then the 750000 becomes 500000
  perform public.correct_goal_entry(deposit, fixed, 'deposit', 500000, today - 3, 'Typed it wrong');
  perform public.correct_goal_entry(deposit, fixed, 'deposit', 500000, today - 3, 'Typed it wrong');
  assert (select balance from public.savings_goal_summaries where id = trip) = 350000, 'a correction counts once, even when sent twice';
  assert (select status from public.savings_goal_history where id = deposit) = 'corrected', 'the original stays, marked as corrected';
  assert (select amount from public.savings_goal_entries where id = deposit) = 750000, 'the original amount is untouched';
  perform pg_temp.refused(format('select public.correct_goal_entry(%L, %L, %L, 1, %L)', deposit, gen_random_uuid(), 'deposit', today), 'reverses_id');
  perform pg_temp.refused(format('select public.correct_goal_entry(%L, %L, %L, 100, %L)', fixed, gen_random_uuid(), 'deposit', today), 'insufficient_goal_balance');
  assert (select status from public.savings_goal_history where id = fixed) = 'recorded', 'a refused correction leaves nothing behind';

  -- Reversals mirror the original whatever is sent, and only once
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date, reverses_id)
  select trip, 'deposit', 99999999, today, id from public.savings_goal_entries where note = 'Bus tickets';
  assert (select balance from public.savings_goal_summaries where id = trip) = 750000, 'reversing a withdrawal returns exactly its amount';
  perform pg_temp.refused(format('insert into public.savings_goal_entries (goal_id, type, amount, entry_date, reverses_id) select %L, %L, 1, %L, id from public.savings_goal_entries where note = %L', trip, 'deposit', today, 'Bus tickets'), 'reverses_id');
  perform pg_temp.refused(format('insert into public.savings_goal_entries (goal_id, type, amount, entry_date, corrects_id) values (%L, %L, 1, %L, %L)', trip, 'deposit', today, fixed), 'correction_without_reversal');

  -- The ledger is append-only, and ownership cannot be written
  perform pg_temp.refused(format('update public.savings_goal_entries set amount = 1 where goal_id = %L', trip), 'permission denied');
  perform pg_temp.refused(format('delete from public.savings_goal_entries where goal_id = %L', trip), 'permission denied');
  perform pg_temp.refused(format('update public.savings_goals set owner_id = %L where id = %L', ben, trip), 'permission denied');
  perform pg_temp.refused(format('insert into public.savings_goals (owner_id, name, target_amount, category, icon) values (%L, %L, 1, %L, %L)', ben, 'Planted', 'other', 'x'), 'permission denied');

  -- Archive, restore, delete
  update public.savings_goals set archived_at = now() where id = trip;
  assert (select status from public.savings_goal_summaries where id = trip) = 'archived', 'archiving changes the status';
  perform pg_temp.refused(format('insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (%L, %L, 5, %L)', trip, 'deposit', today), 'goal_archived');
  update public.savings_goals set archived_at = null, target_amount = 500000 where id = trip;
  assert (select status from public.savings_goal_summaries where id = trip) = 'completed', 'lowering the target below the balance completes the goal';
  perform pg_temp.refused(format('delete from public.savings_goals where id = %L', trip), 'savings_goal_entries');
  delete from public.savings_goals where id = empty_goal;
  assert not exists (select from public.savings_goals where id = empty_goal), 'a goal without history can be deleted';
  assert (select changes -> 'target_amount' from public.financial_audit_logs where record_id = trip and changes ? 'target_amount')
    = '{"from": 1000000, "to": 500000}', 'edits are logged with both values';
  assert exists (select from public.financial_audit_logs where record_id = empty_goal and action = 'delete'), 'deletes are logged';
  perform pg_temp.refused(format('insert into public.financial_audit_logs (owner_id, table_name, record_id, action, changes) values (%L, %L, %L, %L, %L)', ana, 'x', trip, 'update', '{}'), 'permission denied');

  -- Ana against Ben
  assert not exists (select from public.savings_goals where id = ben_goal), 'Ana cannot read Ben''s goal';
  assert not exists (select from public.savings_goal_entries where goal_id = ben_goal), 'or its entries';
  assert not exists (select from public.savings_goal_summaries where id = ben_goal), 'or its summary';
  assert not exists (select from public.savings_goal_history where goal_id = ben_goal), 'or its history';
  update public.savings_goals set name = 'Hacked' where id = ben_goal;
  get diagnostics touched = row_count;
  assert touched = 0, 'Ana cannot rename Ben''s goal';
  delete from public.savings_goals where id = ben_goal;
  get diagnostics touched = row_count;
  assert touched = 0, 'Ana cannot delete Ben''s goal';
  perform pg_temp.refused(format('insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (%L, %L, 5, %L)', ben_goal, 'withdrawal', today), 'goal_not_found');

  insert into storage.objects (bucket_id, name) values ('goal-covers', ana::text || '/' || trip::text);
  perform pg_temp.refused(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'goal-covers', ben::text || '/' || ben_goal::text), 'row-level security');
  perform pg_temp.refused(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'goal-covers', ana::text || '/' || ben_goal::text), 'row-level security');
  perform pg_temp.refused(format('update public.savings_goals set cover_path = %L where id = %L', ben::text || '/' || ben_goal::text, trip), 'cover_path');

  -- Without a filter only the write policies protect a row, so try that as someone who owns nothing.
  perform pg_temp.act_as(cara);
  update public.savings_goals set description = 'Hacked';
  get diagnostics touched = row_count;
  assert touched = 0, 'an unfiltered update reaches nobody else''s goals';
  delete from public.savings_goals;
  get diagnostics touched = row_count;
  assert touched = 0, 'an unfiltered delete reaches nobody else''s goals';

  perform pg_temp.act_as(ben);
  assert (select name from public.savings_goals where id = ben_goal) = 'Ben''s bike', 'Ben''s goal is unchanged';
  assert not exists (select from public.financial_audit_logs), 'Ben cannot read Ana''s log';
  assert not exists (select from storage.objects where bucket_id = 'goal-covers'), 'or her cover images';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.savings_goals', 'permission denied');
  perform pg_temp.refused('select from public.savings_goal_summaries', 'permission denied');
  perform pg_temp.refused('select from public.savings_goal_history', 'permission denied');
  perform pg_temp.refused('select from public.financial_audit_logs', 'permission denied');
  perform pg_temp.refused(format('select public.create_savings_goal(%L, %L, 100, %L, %L)', gen_random_uuid(), 'Anon', 'other', 'x'), 'permission denied');

  -- Deleting an account is the one thing that removes a ledger
  perform set_config('role', 'postgres', true);
  delete from auth.users where id = ana;
  assert not exists (select from public.savings_goals where owner_id = ana), 'an account can be deleted with its goals';
  assert not exists (select from public.financial_audit_logs where owner_id = ana), 'and its log';
end;
$$;

rollback;

select 'savings_goals: all checks passed' as result;
