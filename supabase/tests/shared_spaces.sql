-- Proves who can see and change a Shared Space, whatever the app does. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/shared_spaces.sql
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

do $$
declare
  ana uuid := gen_random_uuid(); -- owner
  ben uuid := gen_random_uuid(); -- admin
  cara uuid := gen_random_uuid(); -- member
  dan uuid := gen_random_uuid(); -- viewer
  eve uuid := gen_random_uuid(); -- removed
  fay uuid := gen_random_uuid(); -- never in it, owns another space
  trip uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  person uuid;
  stamp timestamptz;
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data) values
    (ana, 'authenticated', 'authenticated', 'ana@spaces.test', '{"full_name": "Ana Cruz"}'),
    (ben, 'authenticated', 'authenticated', 'ben@spaces.test', '{"full_name": "Ben Reyes"}'),
    (cara, 'authenticated', 'authenticated', 'cara@spaces.test', '{"full_name": "Cara Lim"}'),
    (dan, 'authenticated', 'authenticated', 'dan@spaces.test', '{"full_name": "Dan Uy"}'),
    (eve, 'authenticated', 'authenticated', 'eve@spaces.test', '{"full_name": "Eve Tan"}'),
    (fay, 'authenticated', 'authenticated', 'fay@spaces.test', '{"full_name": "Fay Ong"}');

  -- Creating makes the creator the owner, and nobody can create for someone else
  perform pg_temp.act_as(fay);
  insert into public.shared_spaces (id, name, type) values (other, 'Fay''s house', 'family');
  perform pg_temp.act_as(ana);
  insert into public.shared_spaces (id, name, type, currency) values (trip, 'Hong Kong', 'travel', 'HKD');
  assert (select my_role = 'owner' and member_count = 1 and currency = 'HKD' from public.shared_space_summaries where id = trip),
    'the creator is the owner';
  assert (select count(*) from public.shared_activity_logs where space_id = trip and type = 'space_created' and actor_id = ana) = 1,
    'and it is logged once';
  perform pg_temp.refused(format('insert into public.shared_spaces (name, type, created_by) values (''x'', ''family'', %L)', fay), 'permission denied');
  perform pg_temp.refused('insert into public.shared_spaces (name, type, currency) values (''x'', ''family'', ''JPY'')', 'currency_check');
  perform pg_temp.refused('insert into public.shared_spaces (name, type) values (''  '', ''family'')', 'name_check');
  perform pg_temp.refused('insert into public.shared_spaces (name, type) values (''x'', ''party'')', 'type_check');

  -- Membership and the log can't be written directly, not even by the owner
  perform pg_temp.refused(format('insert into public.shared_space_members (space_id, user_id, role) values (%L, %L, ''admin'')', trip, ben), 'permission denied');
  perform pg_temp.refused('update public.shared_space_members set role = ''admin''', 'permission denied');
  perform pg_temp.refused('delete from public.shared_space_members', 'permission denied');
  perform pg_temp.refused(format('insert into public.shared_activity_logs (space_id, type, description) values (%L, ''space_updated'', ''x'')', trip), 'permission denied');
  perform pg_temp.refused('update public.shared_activity_logs set description = ''x''', 'permission denied');
  perform pg_temp.refused('delete from public.shared_activity_logs', 'permission denied');
  perform pg_temp.refused('delete from public.shared_spaces', 'permission denied');
  perform pg_temp.refused(format('select private.log_activity(%L, ''space_updated'', ''x'')', trip), 'permission denied');

  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role, status, ended_at) values
    (trip, ben, 'admin', 'active', null),
    (trip, cara, 'member', 'active', null),
    (trip, dan, 'viewer', 'active', null),
    (trip, eve, 'admin', 'removed', now());
  perform pg_temp.refused(format('update public.shared_space_members set role = ''owner'' where user_id = %L', ben), 'one_owner_idx');
  perform pg_temp.refused(format('update public.shared_space_members set status = ''left'', ended_at = now() where user_id = %L', ana), 'check');

  -- Every active member sees the space, its people and its activity. Nobody sees an email address
  foreach person in array array[ana, ben, cara, dan] loop
    perform pg_temp.act_as(person);
    assert (select count(*) from public.shared_spaces) = 1, 'a member sees their space only';
    assert (select member_count from public.shared_space_summaries where id = trip) = 4, 'and how many are active';
    assert (select count(*) from public.shared_space_people) = 5, 'and everyone who is or was in it';
    assert (select full_name from public.shared_space_people where user_id = eve) = 'Eve Tan', 'a removed member keeps their name';
    assert (select count(*) from public.shared_activity_logs) = 1, 'and its activity';
    assert (select count(*) from public.profiles) = 1, 'but no profile other than their own';
  end loop;
  perform pg_temp.refused('select email from public.shared_space_people', 'does not exist');

  -- Removed members and strangers see and change nothing
  foreach person in array array[eve, fay] loop
    perform pg_temp.act_as(person);
    assert not exists (select from public.shared_spaces where id = trip), 'an outsider can''t see the space';
    assert not exists (select from public.shared_space_summaries where id = trip), 'or its summary';
    assert not exists (select from public.shared_space_members where space_id = trip), 'or who is in it';
    assert not exists (select from public.shared_space_people where space_id = trip), 'or their names';
    assert not exists (select from public.shared_activity_logs where space_id = trip), 'or its activity';
  end loop;
  perform pg_temp.act_as(eve);
  assert pg_temp.touched('update public.shared_spaces set name = ''Mine''') = 0, 'an unfiltered update by a removed admin reaches nothing';

  -- Settings: owner and admin only
  foreach person in array array[cara, dan] loop
    perform pg_temp.act_as(person);
    assert pg_temp.touched('update public.shared_spaces set name = ''Mine''') = 0, 'members and viewers can''t change settings';
    assert pg_temp.touched('update public.shared_spaces set archived_at = now()') = 0, 'or archive';
  end loop;
  perform pg_temp.act_as(ben);
  assert pg_temp.touched(format('update public.shared_spaces set name = ''HK 2027'' where id = %L', trip)) = 1, 'an admin can change settings';
  assert (
    select changes = '{"name": {"from": "Hong Kong", "to": "HK 2027"}}' and actor_id = ben
    from public.shared_activity_logs where type = 'space_updated'
  ), 'and the log says what changed';
  perform pg_temp.refused('update public.shared_spaces set archived_at = now()', 'owner_only');
  perform pg_temp.refused('update public.shared_spaces set currency = ''PHP''', 'permission denied');
  perform pg_temp.refused('update public.shared_spaces set created_by = auth.uid()', 'permission denied');
  perform pg_temp.refused(format('update public.shared_spaces set id = %L', other), 'permission denied');
  perform pg_temp.refused(format('update public.shared_spaces set cover_path = %L', other || '/cover'), 'cover_path_check');
  update public.shared_spaces set name = 'HK 2027' where id = trip;
  assert (select count(*) from public.shared_activity_logs where type = 'space_updated') = 1, 'saving without a change logs nothing';

  -- Archiving: owner only, changes nothing else, then read-only until restored
  perform pg_temp.act_as(ana);
  update public.shared_spaces set archived_at = '2020-01-01', name = 'Sneaky' where id = trip;
  select archived_at into stamp from public.shared_spaces where id = trip and name = 'HK 2027';
  assert stamp > now() - interval '1 minute', 'archiving happens now and changes nothing else';
  perform pg_temp.refused('update public.shared_spaces set name = ''New name''', 'space_archived');
  perform pg_temp.act_as(ben);
  perform pg_temp.refused('update public.shared_spaces set archived_at = null', 'owner_only');
  assert (select count(*) from public.shared_space_people) = 5, 'members can still read an archived space';
  perform pg_temp.act_as(ana);
  update public.shared_spaces set archived_at = null where id = trip;
  assert (
    select array_agg(type order by created_at) from public.shared_activity_logs
  ) = array['space_created', 'space_updated', 'space_archived', 'space_restored'], 'the log is complete and in order';

  -- Images: a role decides who can write, and the path decides where
  perform pg_temp.act_as(ben);
  insert into storage.objects (bucket_id, name) values ('space-covers', trip || '/cover');
  perform pg_temp.refused(format('insert into storage.objects (bucket_id, name) values (''space-covers'', %L)', trip || '/other'), 'row-level security');
  perform pg_temp.refused(format('insert into storage.objects (bucket_id, name) values (''space-covers'', %L)', other || '/cover'), 'row-level security');
  perform pg_temp.act_as(dan);
  assert exists (select from storage.objects where bucket_id = 'space-covers'), 'a viewer can see the cover';
  assert pg_temp.touched('update storage.objects set metadata = ''{}'' where bucket_id = ''space-covers''') = 0, 'but not replace it';
  perform pg_temp.refused(format('insert into storage.objects (bucket_id, name) values (''space-covers'', %L)', trip || '/cover'), 'row-level security');
  perform set_config('role', 'postgres', true);
  insert into storage.objects (bucket_id, name) values ('avatars', ana || '/avatar'), ('avatars', fay || '/avatar');
  perform pg_temp.act_as(dan);
  assert (select count(*) from storage.objects where bucket_id = 'avatars') = 1, 'members see each other''s photos, and only those';
  assert pg_temp.touched('update storage.objects set metadata = ''{}'' where bucket_id = ''avatars''') = 0, 'without being able to change them';
  perform pg_temp.act_as(eve);
  assert not exists (select from storage.objects where bucket_id in ('space-covers', 'avatars')), 'a removed member sees no images';

  -- Signed out
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.shared_spaces', 'permission denied');
  perform pg_temp.refused('select from public.shared_space_members', 'permission denied');
  perform pg_temp.refused('select from public.shared_activity_logs', 'permission denied');
  perform pg_temp.refused('select from public.shared_space_people', 'permission denied');
  perform pg_temp.refused('select from public.shared_space_summaries', 'permission denied');
  perform pg_temp.refused('select private.my_space_ids()', 'permission denied');

  -- Deleting accounts
  perform set_config('role', 'postgres', true);
  perform pg_temp.refused(format('delete from auth.users where id = %L', ana), 'owner_must_transfer');
  delete from auth.users where id = fay;
  assert (select created_by is null from public.shared_spaces where id = other), 'a space outlives its only member''s account';
  delete from auth.users where id = ben;
  assert (select count(*) from public.shared_activity_logs where space_id = trip and type = 'space_updated' and actor_id is null) = 1,
    'and the log outlives an admin''s';
end;
$$;

rollback;

select 'shared_spaces: all checks passed' as result;
