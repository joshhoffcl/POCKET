-- Proves what deleting an account takes with it, what it leaves for others, and what the export holds. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/account.sql
begin;

-- `minutes` is how long ago the session began, and `method` how.
create function pg_temp.act_as(user_id uuid, minutes int default 0, method text default 'password') returns void
language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object(
    'sub', user_id, 'role', 'authenticated',
    'amr', json_build_array(json_build_object('method', method, 'timestamp', extract(epoch from now() - make_interval(mins => minutes))::bigint))
  )::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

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

-- What a space adds up to for the people in it.
create function pg_temp.totals(space uuid) returns text language sql as $$
  select concat_ws(' | ',
    (select concat_ws(' ', saved, spent, member_count) from public.shared_space_summaries where id = space),
    (select string_agg(concat_ws(' ', title, amount, outstanding, status), ', ' order by title) from public.shared_transaction_summaries where space_id = space),
    (select sum(amount) from public.shared_debts where space_id = space),
    (select sum(amount) from public.shared_goal_contributions where space_id = space));
$$;

do $$
declare
  ana uuid := gen_random_uuid(); -- deletes her account
  ben uuid := gen_random_uuid(); -- owns the trip
  cara uuid := gen_random_uuid(); -- on the trip, and once in Ana's own space
  dan uuid := gen_random_uuid(); -- shares nothing with anyone
  trip uuid := gen_random_uuid();
  solo uuid := gen_random_uuid();
  house uuid := gen_random_uuid();
  dinner uuid := gen_random_uuid();
  taxi uuid := gen_random_uuid();
  secret uuid := gen_random_uuid();
  hotel uuid := gen_random_uuid();
  snack uuid := gen_random_uuid();
  bike uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where type = 'expense' order by position limit 1);
  today date := public.today_in_manila();
  before text;
  copy jsonb;
  left_over text;
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data) values
    (ana, 'authenticated', 'authenticated', 'ana@account.test', '{"full_name": "Ana Cruz"}'),
    (ben, 'authenticated', 'authenticated', 'ben@account.test', '{"full_name": "Ben Reyes"}'),
    (cara, 'authenticated', 'authenticated', 'cara@account.test', '{"full_name": "Cara Lim"}'),
    (dan, 'authenticated', 'authenticated', 'dan@account.test', '{"full_name": "Dan Uy"}');

  perform pg_temp.act_as(dan);
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Dan''s lunch', 12345, dining, today);

  perform pg_temp.act_as(ben);
  insert into public.shared_spaces (id, name, type) values (trip, 'Trip', 'travel');
  insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values ('expense', 'Ben''s lunch', 777, dining, today);

  perform pg_temp.act_as(ana);
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on) values (snack, 'expense', 'Ana''s snack', 4550, dining, today);
  update public.financial_transactions set amount = 4600 where id = snack;
  insert into public.savings_goals (id, name, target_amount, category, icon) values (bike, 'Bike', 500000, 'other', 'plane');
  insert into public.savings_goal_entries (goal_id, type, amount, entry_date) values (bike, 'deposit', 100001, today);
  insert into public.budgets (name, category_id, amount, starts_on, ends_on) values ('Food', dining, 100000, today, today);
  insert into public.shared_spaces (id, name, type) values (solo, 'Solo', 'custom'), (house, 'House', 'family');

  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role) values (trip, ana, 'admin'), (trip, cara, 'member'), (solo, cara, 'member'), (house, ben, 'admin');

  -- 1,000 between three: Ana paid, Ben and Cara owe her. Ben paid a taxi, Ana owes him.
  perform pg_temp.act_as(ana);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids)
  values (dinner, trip, 'expense', 'Dinner', dining, today, 100000, ana, 'equal', array[ana, ben, cara]);
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (hotel, trip, 'Hotel', 900000, 'travel', 'plane');
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (trip, hotel, 'deposit', 250050, today);
  insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by) values (solo, 'expense', 'Solo spending', dining, today, 900, ana);
  perform public.invite_to_space(trip, 'late@account.test', 'viewer');
  perform pg_temp.act_as(ben);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids)
  values (taxi, trip, 'expense', 'Taxi', dining, today, 30001, ben, 'equal', array[ana, ben]);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by) values (secret, trip, 'expense', 'Ben alone', dining, today, 5000, ben);
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (trip, hotel, 'deposit', 100000, today);
  insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (trip, dinner, ben, 10000, today);
  assert (select description from public.shared_activity_logs where space_id = trip and type = 'settlement_recorded') = 'settled with Ana Cruz for “Dinner”', 'the log spells her name';
  perform pg_temp.act_as(cara);
  perform public.end_space_membership(solo, cara);
  assert exists (select from public.notifications where user_id = cara and text like 'Ana Cruz%'), 'and so do the notifications of others';

  -- The export: everything of hers, nothing the others did without her
  perform pg_temp.act_as(ana, 600);
  copy := public.export_my_data();
  assert copy #>> '{profile,email}' = 'ana@account.test', 'her profile';
  assert jsonb_array_length(copy -> 'transactions') = 1 and copy #>> '{transactions,0,amount}' = '4600', 'her transaction, in centavos';
  assert copy #>> '{savings_goal_entries,0,amount}' = '100001' and jsonb_array_length(copy -> 'savings_goals') = 1 and jsonb_array_length(copy -> 'budgets') = 1, 'her goal, contribution and budget';
  assert jsonb_array_length(copy -> 'changes_to_records') > 0, 'what she changed';
  assert jsonb_array_length(copy -> 'shared_spaces') = 3, 'her three spaces';
  assert copy::text like '%Dinner%' and copy::text like '%Taxi%' and copy::text like '%Solo spending%', 'expenses she recorded, paid or shares in';
  assert copy ->> 'shared_spaces' not like '%Ben alone%' and copy::text not like '%Ben''s lunch%' and copy::text not like '%Dan''s lunch%', 'not what others did without her';
  assert copy::text not like '%ben@account.test%' and copy::text not like '%token%', 'no addresses of others and no tokens';
  perform pg_temp.act_as(dan);
  copy := public.export_my_data();
  assert jsonb_array_length(copy -> 'transactions') = 1 and copy::text not like '%Ana%' and copy -> 'shared_spaces' = '[]', 'someone else gets only their own';

  -- Deleting needs a password typed just now
  perform pg_temp.act_as(ana, 6);
  perform pg_temp.refused('select public.delete_my_account()', 'password_needed');
  perform pg_temp.refused('select public.account_files()', 'password_needed');
  perform pg_temp.act_as(ana, 0, 'otp');
  perform pg_temp.refused('select public.delete_my_account()', 'password_needed');
  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true);
  perform pg_temp.refused('select public.delete_my_account()', 'password_needed');
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select public.delete_my_account()', 'permission denied');
  perform pg_temp.refused('select public.export_my_data()', 'permission denied');
  perform pg_temp.act_as(ana);
  perform pg_temp.refused('select private.check_account_deletion()', 'permission denied');

  -- And an owner for every space that others are still in
  perform pg_temp.refused('select public.delete_my_account()', 'owner_must_transfer');
  perform public.transfer_space_ownership(house, ben);

  -- Photos first, because the database can't delete files
  begin
    perform set_config('role', 'postgres', true);
    insert into storage.objects (bucket_id, name) values
      ('avatars', ana || '/avatar'), ('receipts', ana || '/x'), ('goal-covers', ana || '/' || bike), ('space-covers', solo || '/cover'),
      ('space-covers', trip || '/cover'), ('avatars', ben || '/avatar'), ('receipts', dan || '/x');
    perform pg_temp.act_as(ana);
    assert (select count(*) from public.account_files()) = 4, 'her photos and the cover of her own space, nobody else''s';
    perform pg_temp.refused('select public.delete_my_account()', 'files_left');
    raise exception 'put the files back';
  exception when others then
    if sqlerrm <> 'put the files back' then raise; end if;
  end;

  perform pg_temp.act_as(ben);
  before := pg_temp.totals(trip);
  perform pg_temp.act_as(ana);
  perform public.delete_my_account();

  -- Nothing of hers is left
  perform set_config('role', 'postgres', true);
  assert not exists (select from auth.users where id = ana) and not exists (select from public.profiles where id = ana), 'the account is gone';
  with ids as materialized (
    select c.relname, a.attname from pg_class c join pg_attribute a on a.attrelid = c.oid
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and a.atttypid = 'uuid'::regtype
  )
  select string_agg(relname || '.' || attname, ', ') into left_over from ids
  where query_to_xml(format('select from public.%I where %I = %L limit 1', relname, attname, ana), false, true, '')::text <> '';
  assert left_over is null, 'her id is still in ' || left_over;
  assert not exists (select from public.shared_spaces where id = solo) and not exists (select from public.shared_transactions where space_id = solo), 'the space only she was in is gone';
  assert not exists (select from public.financial_transactions where id = snack) and not exists (select from public.savings_goals where id = bike), 'and so are her records';
  assert not exists (select from public.shared_activity_logs where description like '%Ana Cruz%') and not exists (select from public.notifications where text like '%Ana Cruz%'), 'her name is out of every sentence';
  assert (select status from public.shared_space_invitations where email = 'late@account.test') = 'cancelled', 'an invitation she sent no longer works';

  -- What the others share still adds up
  perform pg_temp.act_as(ben);
  assert pg_temp.totals(trip) = replace(before, ' 3 | ', ' 2 | '), format('from %s to %s', before, pg_temp.totals(trip));
  assert (select paid_by is null and amount = 100000 from public.shared_transactions where id = dinner), 'her expense stays, without her';
  assert (select description from public.shared_activity_logs where space_id = trip and type = 'settlement_recorded') = 'settled with a former member for “Dinner”', 'the log says who, without the name';
  assert exists (select from public.shared_activity_logs where space_id = trip and type = 'member_left' and actor_id is null), 'and that she left';
  assert (select sum(amount) from public.shared_debts where space_id = trip and from_member is null and to_member is null) is null, 'nobody owes themselves';
  insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (trip, dinner, ben, 23333, today);
  assert (select outstanding from public.shared_split_balances where transaction_id = dinner and member_id = ben) = 0, 'he can still settle what he owed her';
  assert (select my_role from public.shared_space_summaries where id = house) = 'owner', 'the house has its new owner';
  assert (select count(*) from public.financial_transactions) = 1, 'and his own records are untouched';
  perform pg_temp.act_as(dan);
  assert (select sum(amount) from public.financial_transactions) = 12345, 'and Dan''s';

  -- Her session outlives the account for up to an hour. It opens nothing.
  perform pg_temp.act_as(ana);
  assert (select count(*) from public.financial_transactions) + (select count(*) from public.shared_spaces) = 0, 'an old session sees nothing';
  perform pg_temp.refused(format('insert into public.financial_transactions (type, title, amount, category_id, occurred_on) values (''expense'', ''x'', 1, %L, %L)', dining, today), 'violates foreign key');
end;
$$;

select 'account: all checks passed' as result;

rollback;
