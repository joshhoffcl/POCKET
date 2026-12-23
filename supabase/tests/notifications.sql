-- Proves who gets which notification, and that nobody can write or read someone else's. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/notifications.sql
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

-- Someone's unread notifications, oldest first, as "type: text". Reading them marks them as read.
create function pg_temp.inbox(person uuid) returns text[] language plpgsql as $$
declare
  found_texts text[];
begin
  perform pg_temp.act_as(person);
  found_texts := array(select type || ': ' || text from public.notifications where read_at is null order by created_at, text);
  update public.notifications set read_at = now() where read_at is null;
  return found_texts;
end;
$$;

create function pg_temp.expect(person uuid, expected text[], what text) returns void language plpgsql as $$
declare
  got text[] := pg_temp.inbox(person);
begin
  if got is distinct from expected then
    raise exception 'FAILED: %: expected %, got %', what, expected, got;
  end if;
end;
$$;

do $$
declare
  ana uuid := gen_random_uuid(); -- owner
  ben uuid := gen_random_uuid(); -- admin
  cara uuid := gen_random_uuid(); -- member
  dan uuid := gen_random_uuid(); -- viewer
  eve uuid := gen_random_uuid(); -- never confirmed her address
  trip uuid := gen_random_uuid();
  hotel uuid := gen_random_uuid();
  dinner uuid := gen_random_uuid();
  taxi uuid := gen_random_uuid();
  food uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where name = 'Dining');
  today date := public.today_in_manila();
  none text[] := '{}';
  told bigint;
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data, email_confirmed_at) values
    (ana, 'authenticated', 'authenticated', 'ana@nt.test', '{"full_name": "Ana Cruz"}', now()),
    (ben, 'authenticated', 'authenticated', 'ben@nt.test', '{"full_name": "Ben Reyes"}', now()),
    (cara, 'authenticated', 'authenticated', 'cara@nt.test', '{"full_name": "Cara Lim"}', now()),
    (dan, 'authenticated', 'authenticated', 'dan@nt.test', '{"full_name": "Dan Uy"}', now()),
    (eve, 'authenticated', 'authenticated', 'eve@nt.test', '{"full_name": "Eve Tan"}', null);
  perform pg_temp.act_as(ana);
  insert into public.shared_spaces (id, name, type) values (trip, 'Trip', 'travel');
  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role) values (trip, ben, 'admin'), (trip, dan, 'viewer');

  -- Invitations reach the invited account, and only once its address is confirmed
  perform pg_temp.act_as(ana);
  perform public.invite_to_space(trip, 'Cara@nt.test', 'member');
  perform public.invite_to_space(trip, 'eve@nt.test', 'member');
  perform pg_temp.expect(cara, array['invitation_received: Ana Cruz invited you to “Trip”'], 'the invited person hears about it');
  perform pg_temp.expect(eve, none, 'an unconfirmed address doesn''t');
  perform pg_temp.expect(ben, none, 'nobody else does');
  perform pg_temp.act_as(cara);
  perform public.respond_to_space_invitation((select id from public.my_space_invitations), true);
  perform pg_temp.expect(ana, array['invitation_accepted: Cara Lim accepted your invitation'], 'whoever invited them');
  perform pg_temp.expect(dan, array['member_joined: Cara Lim joined as a member'], 'and the others');
  perform pg_temp.expect(cara, none, 'but not the person who joined');
  perform pg_temp.inbox(ben);

  -- Savings
  perform pg_temp.act_as(ben);
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (hotel, trip, 'Hotel', 50000, 'travel', 'plane');
  perform pg_temp.act_as(cara);
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (trip, hotel, 'deposit', 50000, today);
  perform pg_temp.expect(ana, array['contribution_recorded: Cara Lim added to “Hotel”', 'goal_completed: Cara Lim completed the savings goal “Hotel”'], 'a contribution that completes a goal');
  assert (select array_agg(amount) from public.notifications where type = 'contribution_recorded') = array[50000]::bigint[], 'comes with its amount, and only your own copy shows';
  perform pg_temp.expect(cara, none, 'nobody hears about what they did themselves');

  -- Expenses, splits and settlements
  perform pg_temp.act_as(cara);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids) values (dinner, trip, 'expense', 'Dinner', dining, today, 90000, ana, 'equal', array[ana, ben, cara]);
  perform pg_temp.inbox(ben);
  perform pg_temp.expect(ana, array['transaction_created: Cara Lim added the expense “Dinner”'], 'a split expense is one notification, not two');
  perform pg_temp.act_as(cara);
  update public.shared_transactions set notes = 'Card' where id = dinner;
  update public.shared_transactions set split_member_ids = array[ana, cara] where id = dinner;
  perform pg_temp.expect(ben, array['split_updated: Cara Lim changed the split of “Dinner”'], 'a new split, but not a new note');
  perform pg_temp.inbox(ana);
  perform pg_temp.inbox(dan);
  perform pg_temp.act_as(cara);
  insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (trip, dinner, cara, 10000, today);
  perform pg_temp.expect(ana, array['settlement_recorded: Cara Lim settled with you for “Dinner”'], 'settling tells whoever is paid back');
  perform pg_temp.expect(dan, none, 'and nobody else');
  perform pg_temp.act_as(ana);
  insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (trip, dinner, cara, 10000, today);
  perform pg_temp.expect(cara, array['settlement_recorded: Ana Cruz marked your share of “Dinner” as settled'], 'the payer can record it too');
  perform pg_temp.act_as(ben);
  insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (trip, dinner, cara, 10000, today);
  perform pg_temp.expect(cara, array['settlement_recorded: Ben Reyes marked your share of “Dinner” as settled'], 'an admin tells both: the one who owed');
  perform pg_temp.expect(ana, array['settlement_recorded: Ben Reyes marked Cara Lim’s share of “Dinner” as settled'], 'and the one who paid');

  -- Budgets: each level once, for everyone, and again only after spending went down
  perform pg_temp.act_as(ana);
  insert into public.shared_budgets (id, space_id, name, category_id, amount, period, starts_on, ends_on) values (food, trip, 'Food', dining, 200000, 'weekly', today, today + 6);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by) values (taxi, trip, 'expense', 'Snacks', dining, today, 79999, ana);
  perform pg_temp.expect(dan, array['transaction_created: Ana Cruz added the expense “Snacks”'], 'under 85% is quiet');
  perform pg_temp.act_as(ana);
  update public.shared_transactions set amount = 80000 where id = taxi;
  perform pg_temp.expect(ana, array['budget_near_limit: The budget “Food” is close to its limit: 85% used'], 'at 85% everyone is told, whoever spent it included');
  update public.shared_transactions set amount = 110000 where id = taxi;
  perform pg_temp.expect(ana, none, 'exactly at the limit isn''t over it');
  update public.shared_transactions set amount = 110001 where id = taxi;
  update public.shared_transactions set amount = 120000 where id = taxi;
  perform pg_temp.expect(dan, array['budget_near_limit: The budget “Food” is close to its limit: 85% used', 'budget_over_limit: The budget “Food” is over its limit'], 'over the limit is told once');
  perform pg_temp.act_as(ana);
  perform pg_temp.inbox(ana);
  update public.shared_transactions set category_id = (select id from public.transaction_categories where name = 'Groceries') where id = taxi;
  assert (select alert_level from public.shared_budgets where id = food) = 0, 'an expense that moves to another category leaves its budget';
  update public.shared_transactions set category_id = dining where id = taxi;
  perform pg_temp.expect(ana, array['budget_over_limit: The budget “Food” is over its limit'], 'and is told again when it comes back');
  update public.shared_transactions set voided_at = now() where id = taxi;
  assert (select alert_level from public.shared_budgets where id = food) = 0, 'a void takes the level down';
  perform pg_temp.expect(ana, none, 'quietly');
  update public.shared_budgets set amount = 80000 where id = food;
  perform pg_temp.expect(ana, array['budget_over_limit: The budget “Food” is over its limit'], 'a lower limit can be passed as well');

  -- Nobody writes them, reads someone else's, or changes more than the read state
  perform pg_temp.refused(format('insert into public.notifications (user_id, space_id, type, text) values (%L, %L, ''member_joined'', ''x'')', ana, trip), 'permission denied');
  perform pg_temp.refused('update public.notifications set text = ''x''', 'permission denied');
  perform pg_temp.refused(format('update public.notifications set user_id = %L', ben), 'permission denied');
  assert not exists (select from public.notifications where user_id <> ana), 'only your own are visible';
  perform pg_temp.inbox(cara);
  perform pg_temp.act_as(ana);
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (trip, hotel, 'deposit', 100, today);
  update public.notifications set read_at = now();
  perform set_config('role', 'postgres', true);
  assert exists (select from public.notifications where user_id = cara and read_at is null), 'marking yours as read leaves the others'' alone';

  -- Someone removed keeps the news that they were, and nothing else about the space
  perform pg_temp.inbox(dan);
  perform pg_temp.act_as(ben);
  perform public.end_space_membership(trip, cara);
  perform pg_temp.act_as(cara);
  assert (select array_agg(type order by type) from public.notifications) = array['invitation_received', 'removed_from_space'], 'the space''s news is hidden from them';
  assert exists (select from public.notifications where text = 'Ben Reyes removed you from “Trip”'), 'with who and where';
  perform pg_temp.expect(dan, array['member_removed: Ben Reyes removed Cara Lim'], 'the others are told');

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.notifications', 'permission denied');

  perform set_config('role', 'postgres', true);
  -- Live updates: a private channel each, with nothing in the messages
  assert not exists (select from pg_publication_tables where pubname = 'supabase_realtime'), 'no table is published';
  assert exists (select from realtime.messages where topic = 'user:' || dan), 'members are told that something changed';
  assert not exists (select from realtime.messages where topic = 'user:' || eve), 'outsiders are not';
  assert not exists (select from realtime.messages where topic like 'user:%' and (payload - 'id' <> '{}' or not private)), 'without saying what';
  select count(*) into told from realtime.messages where topic = 'user:' || cara;
  perform pg_temp.act_as(ana);
  insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (trip, hotel, 'deposit', 100, today);
  assert (select count(*) > 0 and bool_and(topic = 'user:' || ana) from realtime.messages), 'everyone can listen to their own channel only';
  perform pg_temp.refused(format('insert into realtime.messages (topic, extension, private) values (%L, ''broadcast'', true)', 'user:' || dan), 'row-level security');
  perform set_config('role', 'postgres', true);
  assert (select count(*) from realtime.messages where topic = 'user:' || cara) = told, 'someone removed is not told any more';
end;
$$;

rollback;

select 'notifications: all checks passed' as result;
