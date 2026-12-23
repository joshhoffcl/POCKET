-- Proves the shared savings rules: who may add, fix and manage, and that balances always add up. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/shared_goals.sql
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

create function pg_temp.balance(goal uuid) returns bigint language sql as $$
  select balance from public.shared_goal_summaries where id = goal;
$$;

create function pg_temp.share(goal uuid, person uuid) returns bigint language sql as $$
  select amount from public.shared_goal_contributions where goal_id = goal and contributor_id = person;
$$;

do $$
declare
  ana uuid := gen_random_uuid(); -- owner
  ben uuid := gen_random_uuid(); -- admin
  cara uuid := gen_random_uuid(); -- member
  dan uuid := gen_random_uuid(); -- viewer
  eve uuid := gen_random_uuid(); -- owns another space
  trip uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  villa uuid := gen_random_uuid();
  food uuid := gen_random_uuid();
  others_goal uuid := gen_random_uuid();
  cara_entry uuid := gen_random_uuid();
  fixed uuid := gen_random_uuid();
  person uuid;
  today date := public.today_in_manila();
  -- %L placeholders: space, goal, type, amount
  add_one text := 'insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (%L, %L, %L, %L, public.today_in_manila())';
  -- %L placeholders: space, goal, entry
  undo text := 'insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date, reverses_id) values (%L, %L, ''deposit'', 1, ''2020-01-01'', %L)';
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data) values
    (ana, 'authenticated', 'authenticated', 'ana@goals.test', '{"full_name": "Ana Cruz"}'),
    (ben, 'authenticated', 'authenticated', 'ben@goals.test', '{"full_name": "Ben Reyes"}'),
    (cara, 'authenticated', 'authenticated', 'cara@goals.test', '{"full_name": "Cara Lim"}'),
    (dan, 'authenticated', 'authenticated', 'dan@goals.test', '{"full_name": "Dan Uy"}'),
    (eve, 'authenticated', 'authenticated', 'eve@goals.test', '{"full_name": "Eve Tan"}');
  perform pg_temp.act_as(eve);
  insert into public.shared_spaces (id, name, type) values (other, 'Other', 'custom');
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (others_goal, other, 'Theirs', 1000, 'other', 'target');
  perform pg_temp.act_as(ana);
  insert into public.shared_spaces (id, name, type) values (trip, 'Trip', 'travel');
  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role) values (trip, ben, 'admin'), (trip, cara, 'member'), (trip, dan, 'viewer');

  -- Only the owner and admins manage goals
  perform pg_temp.act_as(ben);
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (villa, trip, 'Villa', 1000000, 'travel', 'house');
  perform pg_temp.act_as(ana);
  insert into public.shared_savings_goals (id, space_id, name, target_amount, category, icon) values (food, trip, 'Food', 50000, 'travel', 'utensils');
  foreach person in array array[cara, dan] loop
    perform pg_temp.act_as(person);
    perform pg_temp.refused(format('insert into public.shared_savings_goals (space_id, name, target_amount, category, icon) values (%L, ''x'', 1, ''other'', ''target'')', trip), 'row-level security');
    assert pg_temp.touched('update public.shared_savings_goals set target_amount = 1') = 0, 'members and viewers can''t edit goals';
    assert pg_temp.touched('update public.shared_savings_goals set archived_at = now()') = 0, 'or archive them';
    perform pg_temp.refused('delete from public.shared_savings_goals', 'permission denied');
    assert (select count(*) from public.shared_goal_summaries) = 2, 'but they see them';
  end loop;
  perform pg_temp.act_as(ben);
  perform pg_temp.refused(format('insert into public.shared_savings_goals (space_id, name, target_amount, category, icon) values (%L, ''x'', 1, ''other'', ''target'')', other), 'row-level security');
  perform pg_temp.refused(format('update public.shared_savings_goals set space_id = %L', other), 'permission denied');
  assert pg_temp.touched(format('update public.shared_savings_goals set name = ''Mine'' where id = %L', others_goal)) = 0, 'an admin''s power ends at their own space';

  -- Contributions: from the caller, positive, not in the future, never by a viewer
  perform pg_temp.act_as(cara);
  insert into public.shared_savings_goal_entries (id, space_id, goal_id, type, amount, entry_date, note) values (cara_entry, trip, villa, 'deposit', 300000, today, 'First share');
  assert (select contributor_id = cara and created_by = cara from public.shared_savings_goal_entries where id = cara_entry), 'a contribution belongs to whoever made it';
  perform pg_temp.refused(format('insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date, contributor_id) values (%L, %L, ''deposit'', 1, %L, %L)', trip, villa, today, ana), 'permission denied');
  perform pg_temp.refused(format('insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date, created_by) values (%L, %L, ''deposit'', 1, %L, %L)', trip, villa, today, ana), 'permission denied');
  perform pg_temp.refused(format(add_one, trip, villa, 'deposit', 0), 'amount_check');
  perform pg_temp.refused(format(add_one, trip, villa, 'deposit', -500), 'amount_check');
  perform pg_temp.refused(format(add_one, trip, villa, 'gift', 500), 'type_check');
  perform pg_temp.refused(format('insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date) values (%L, %L, ''deposit'', 1, %L)', trip, villa, today + 1), 'future_date');
  perform pg_temp.refused('update public.shared_savings_goal_entries set amount = 1', 'permission denied');
  perform pg_temp.refused('delete from public.shared_savings_goal_entries', 'permission denied');
  perform pg_temp.act_as(dan);
  perform pg_temp.refused(format(add_one, trip, villa, 'deposit', 100), 'not_allowed');
  assert pg_temp.balance(villa) = 300000, 'a viewer can still read the balance';

  -- Entries can't cross spaces, whichever id is swapped
  perform pg_temp.act_as(cara);
  perform pg_temp.refused(format(add_one, trip, others_goal, 'deposit', 100), 'goal_not_found');
  perform pg_temp.refused(format(add_one, other, others_goal, 'deposit', 100), 'not_allowed');
  perform pg_temp.refused(format(add_one, other, villa, 'deposit', 100), 'not_allowed');

  -- Several people, one balance, and each person's part of it
  perform pg_temp.act_as(ana);
  execute format(add_one, trip, villa, 'deposit', 500000);
  execute format(add_one, trip, villa, 'withdrawal', 100000);
  perform pg_temp.act_as(ben);
  execute format(add_one, trip, villa, 'deposit', 50000);
  assert pg_temp.balance(villa) = 750000, 'the balance is everyone''s together';
  assert pg_temp.share(villa, ana) = 400000 and pg_temp.share(villa, ben) = 50000 and pg_temp.share(villa, cara) = 300000, 'and each part is known';
  perform pg_temp.refused(format(add_one, trip, villa, 'withdrawal', 750001), 'insufficient_goal_balance');
  assert (select saved = 750000 and active_goals = 2 from public.shared_space_summaries where id = trip), 'the space adds up its goals';

  -- Fixing entries: your own, or anyone's for an admin
  perform pg_temp.act_as(cara);
  perform pg_temp.refused(format(undo, trip, villa, (select id from public.shared_savings_goal_entries where contributor_id = ben)), 'not_your_entry');
  perform pg_temp.refused(format('select public.correct_shared_goal_entry(%L, %L, ''deposit'', 1, %L)', (select id from public.shared_savings_goal_entries where contributor_id = ben), gen_random_uuid(), today), 'not_your_entry');
  perform pg_temp.refused(format('insert into public.shared_savings_goal_entries (space_id, goal_id, type, amount, entry_date, corrects_id) values (%L, %L, ''deposit'', 5, %L, %L)', trip, villa, today, cara_entry), 'correction_without_reversal');
  perform public.correct_shared_goal_entry(cara_entry, fixed, 'deposit', 250000, today, 'Typo');
  perform public.correct_shared_goal_entry(cara_entry, fixed, 'deposit', 250000, today, 'Typo');
  assert pg_temp.balance(villa) = 700000 and pg_temp.share(villa, cara) = 250000, 'a correction applies once';
  perform pg_temp.act_as(ben);
  perform public.correct_shared_goal_entry(fixed, gen_random_uuid(), 'deposit', 200000, today, 'Agreed with Cara');
  assert pg_temp.share(villa, cara) = 200000, 'an admin''s correction stays the contributor''s';
  assert (select contributor_id = cara and created_by = ben from public.shared_savings_goal_entries where corrects_id = fixed), 'with the admin on record as the one who made it';
  perform pg_temp.refused(format(undo, trip, villa, fixed), 'reverses_id');
  execute format(undo, trip, villa, (select id from public.shared_savings_goal_entries where corrects_id = fixed));
  assert pg_temp.share(villa, cara) = 0 and pg_temp.balance(villa) = 450000, 'a reversal mirrors its original, whatever was sent';
  perform pg_temp.refused(format(undo, trip, villa, (select id from public.shared_savings_goal_entries where reverses_id = fixed)), 'entry_not_reversible');
  assert (select array_agg(status order by created_at, status) from public.shared_goal_history where goal_id = villa and contributor_id = cara) @> array['corrected', 'reversed'], 'the history keeps every version';

  -- Completing: reported once, by a contribution or by a lower target, and never changes an entry
  assert not exists (select from public.shared_activity_logs where type = 'goal_completed'), 'nothing is complete yet';
  execute format(add_one, trip, villa, 'deposit', 600000);
  execute format(add_one, trip, villa, 'deposit', 100);
  assert (select status = 'completed' and progress = 100 and remaining = 0 from public.shared_goal_summaries where id = villa), 'reaching the target completes it';
  execute format(add_one, trip, food, 'deposit', 20000);
  update public.shared_savings_goals set target_amount = 20000 where id = food;
  assert (select count(*) from public.shared_activity_logs where type = 'goal_completed') = 2, 'each goal is reported once';
  assert (select sum(amount) from public.shared_savings_goal_entries where goal_id = food) = 20000, 'a new target leaves the entries alone';
  assert (select changes from public.shared_activity_logs where type = 'goal_updated') = '{"target_amount": {"from": 50000, "to": 20000}}', 'and is on record';
  assert not exists (
    select from public.shared_activity_logs where type like 'contribution%' and (amount is null or actor_id is null)
  ), 'every contribution is logged with who and how much';
  assert (select count(*) from public.shared_activity_logs where type = 'contribution_corrected') = 2, 'a correction is one line, not two';

  -- Leaving keeps the history. Archiving closes a goal, then the space
  perform pg_temp.act_as(ana);
  perform public.end_space_membership(trip, ben);
  assert (select count(*) from public.shared_goal_contributions where contributor_id = ben) = 2, 'a removed member''s contributions stay';
  perform pg_temp.act_as(ben);
  assert not exists (select from public.shared_savings_goals) and not exists (select from public.shared_savings_goal_entries)
    and not exists (select from public.shared_goal_summaries) and not exists (select from public.shared_goal_history)
    and not exists (select from public.shared_goal_contributions), 'but they no longer see any of it';
  perform pg_temp.refused(format(add_one, trip, villa, 'deposit', 100), 'not_allowed');
  perform pg_temp.act_as(ana);
  update public.shared_savings_goals set archived_at = now() where id = food;
  perform pg_temp.refused(format(add_one, trip, food, 'deposit', 100), 'goal_archived');
  assert (select saved from public.shared_space_summaries where id = trip) = 1050100, 'an archived goal leaves the total';
  update public.shared_spaces set archived_at = now() where id = trip;
  perform pg_temp.refused(format(add_one, trip, villa, 'deposit', 100), 'space_archived');
  perform pg_temp.refused(format('update public.shared_savings_goals set name = ''x'' where id = %L', villa), 'space_archived');
  perform pg_temp.refused(format('insert into public.shared_savings_goals (space_id, name, target_amount, category, icon) values (%L, ''x'', 1, ''other'', ''target'')', trip), 'space_archived');
  update public.shared_spaces set archived_at = null where id = trip;

  -- Goal covers
  insert into storage.objects (bucket_id, name) values ('space-covers', trip || '/' || villa);
  perform pg_temp.refused(format('insert into storage.objects (bucket_id, name) values (''space-covers'', %L)', trip || '/' || others_goal), 'row-level security');
  perform pg_temp.refused(format('update public.shared_savings_goals set cover_path = %L', other || '/' || others_goal), 'cover_path_check');
  perform pg_temp.act_as(cara);
  assert exists (select from storage.objects where name = trip || '/' || villa), 'a member sees a goal''s cover';
  perform pg_temp.refused(format('insert into storage.objects (bucket_id, name) values (''space-covers'', %L)', trip || '/' || food), 'row-level security');
  perform pg_temp.act_as(eve);
  assert not exists (select from storage.objects where bucket_id = 'space-covers'), 'another space''s owner doesn''t';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.shared_savings_goals', 'permission denied');
  perform pg_temp.refused('select from public.shared_savings_goal_entries', 'permission denied');
  perform pg_temp.refused('select from public.shared_goal_summaries', 'permission denied');
  perform pg_temp.refused('select from public.shared_goal_history', 'permission denied');
  perform pg_temp.refused('select from public.shared_goal_contributions', 'permission denied');
  perform pg_temp.refused(format('select public.correct_shared_goal_entry(%L, %L, ''deposit'', 1, now()::date)', fixed, fixed), 'permission denied');

  -- A deleted account leaves its contributions behind without a name
  perform set_config('role', 'postgres', true);
  delete from auth.users where id = cara;
  assert (select count(*) from public.shared_savings_goal_entries where contributor_id is null) = 6 and
    (select sum(case type when 'deposit' then amount else -amount end) from public.shared_savings_goal_entries where goal_id = villa) = 1050100,
    'deleting an account changes no balance';
end;
$$;

rollback;

select 'shared_goals: all checks passed' as result;
