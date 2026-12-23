-- Proves who can invite, join, change roles, remove people and hand a space over. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/space_members.sql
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

-- The caller's role in a space, or 'none'.
create function pg_temp.my_role(space uuid) returns text language sql as $$
  select coalesce((select my_role from public.shared_space_summaries where id = space), 'none');
$$;

-- The newest invitation for an address, whoever is asking.
create function pg_temp.id_for(address text) returns uuid language sql security definer as $$
  select id from public.shared_space_invitations where email = address
  order by status = 'pending' desc, responded_at desc nulls last limit 1;
$$;

do $$
declare
  ana uuid := gen_random_uuid(); -- owner
  ben uuid := gen_random_uuid(); -- admin
  cara uuid := gen_random_uuid(); -- member
  dan uuid := gen_random_uuid(); -- viewer
  eve uuid := gen_random_uuid(); -- a stranger
  ned uuid := gen_random_uuid(); -- invited, but the address isn't confirmed
  trip uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  person uuid;
  token text;
  second text;
  seen record;
begin
  insert into auth.users (id, aud, role, email, email_confirmed_at, raw_user_meta_data) values
    (ana, 'authenticated', 'authenticated', 'ana@members.test', now(), '{"full_name": "Ana Cruz"}'),
    (ben, 'authenticated', 'authenticated', 'ben@members.test', now(), '{"full_name": "Ben Reyes"}'),
    (cara, 'authenticated', 'authenticated', 'cara@members.test', now(), '{"full_name": "Cara Lim"}'),
    (dan, 'authenticated', 'authenticated', 'dan@members.test', now(), '{"full_name": "Dan Uy"}'),
    (eve, 'authenticated', 'authenticated', 'eve@members.test', now(), '{"full_name": "Eve Tan"}'),
    (ned, 'authenticated', 'authenticated', 'ned@members.test', null, '{"full_name": "Ned Go"}');

  perform pg_temp.act_as(eve);
  insert into public.shared_spaces (id, name, type) values (other, 'Eve''s space', 'custom');
  perform pg_temp.act_as(ana);
  insert into public.shared_spaces (id, name, type) values (trip, 'Trip', 'travel');

  -- Inviting: the token is long, returned once and stored only as a hash
  token := public.invite_to_space(trip, '  Ben@Members.TEST ', 'admin');
  assert token ~ '^[0-9a-f]{64}$', 'a token carries 256 random bits';
  assert (select email = 'ben@members.test' and expires_at between now() + interval '6 days' and now() + interval '8 days' from public.shared_space_invitations),
    'the address is normalised and the invitation expires';
  perform pg_temp.refused('select token_hash from public.shared_space_invitations', 'permission denied');
  perform set_config('role', 'postgres', true);
  assert (select token_hash = encode(sha256(convert_to(token, 'UTF8')), 'hex') and token_hash <> token from public.shared_space_invitations where space_id = trip), 'only the hash is stored';
  perform pg_temp.act_as(ana);
  assert not exists (select from public.shared_activity_logs where description ilike '%ben%'), 'the activity log doesn''t give the address away';
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''ben@members.test'', ''member'')', trip), 'already_invited');
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''ana@members.test'', ''member'')', trip), 'already_member');
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''x@members.test'', ''owner'')', trip), 'owner_protected');
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''x@members.test'', ''boss'')', trip), 'role_check');
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''nonsense'', ''member'')', trip), 'email_check');
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''x@members.test'', ''member'')', other), 'not_allowed');
  perform pg_temp.refused('insert into public.shared_space_invitations (space_id, email, role, token_hash) values (gen_random_uuid(), ''x@x'', ''admin'', ''x'')', 'permission denied');
  perform pg_temp.refused('update public.shared_space_invitations set role = ''admin''', 'permission denied');

  -- Someone else's invitation: the link says only that, and the id is no use
  perform pg_temp.act_as(eve);
  select * into seen from public.preview_space_invitation(token);
  assert seen.state = 'other_account' and seen.id is null and seen.space_name is null and seen.invited_by_name is null, 'another account learns nothing';
  perform pg_temp.refused(format('select public.respond_to_space_invitation(%L, true)', pg_temp.id_for('ben@members.test')), 'invitation_not_found');
  assert not exists (select from public.my_space_invitations), 'and it isn''t in their list';
  assert not exists (select from public.shared_space_invitations where space_id = trip), 'or readable';
  assert not exists (select from public.preview_space_invitation('nonsense')), 'an unknown token leads nowhere';

  -- The invited person sees it and joins, once
  perform pg_temp.act_as(ben);
  select * into seen from public.preview_space_invitation(token);
  assert seen.state = 'pending' and seen.space_name = 'Trip' and seen.invited_by_name = 'Ana Cruz' and seen.role = 'admin', 'the invited person sees what it is';
  assert (select count(*) from public.my_space_invitations) = 1, 'and has it in their list';
  assert pg_temp.my_role(trip) = 'none', 'but isn''t in the space yet';
  assert public.respond_to_space_invitation(seen.id, true) = trip, 'accepting leads to the space';
  assert pg_temp.my_role(trip) = 'admin', 'with the role from the invitation';
  perform pg_temp.refused(format('select public.respond_to_space_invitation(%L, true)', seen.id), 'invitation_used');
  assert (select state from public.preview_space_invitation(token)) = 'accepted', 'the link is spent';
  assert not exists (select from public.my_space_invitations), 'and leaves the list';

  -- An unconfirmed address proves nothing
  token := public.invite_to_space(trip, 'ned@members.test', 'viewer');
  perform pg_temp.act_as(ned);
  assert (select state from public.preview_space_invitation(token)) = 'other_account', 'an unconfirmed address doesn''t match';
  perform pg_temp.refused(format('select public.respond_to_space_invitation(%L, true)', pg_temp.id_for('ned@members.test')), 'invitation_not_found');

  -- An admin invites and manages members and viewers, not admins
  perform pg_temp.act_as(ben);
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''x@members.test'', ''admin'')', trip), 'not_allowed');
  perform public.cancel_space_invitation(pg_temp.id_for('ned@members.test'));
  perform pg_temp.refused(format('select public.cancel_space_invitation(%L)', pg_temp.id_for('ned@members.test')), 'invitation_used');
  perform pg_temp.refused(format('select public.renew_space_invitation(%L)', pg_temp.id_for('ned@members.test')), 'invitation_used');
  perform pg_temp.refused(format('select public.renew_space_invitation(%L)', gen_random_uuid()), 'not_allowed');
  token := public.invite_to_space(trip, 'cara@members.test', 'member');

  -- A new link replaces the old one
  second := public.renew_space_invitation(pg_temp.id_for('cara@members.test'));
  perform pg_temp.act_as(cara);
  assert not exists (select from public.preview_space_invitation(token)), 'the old link is dead';
  assert (select state from public.preview_space_invitation(second)) = 'pending', 'the new one works';

  -- Expiry needs no clean-up job
  perform set_config('role', 'postgres', true);
  update public.shared_space_invitations set expires_at = now() where email = 'cara@members.test';
  perform pg_temp.act_as(cara);
  assert (select state from public.preview_space_invitation(second)) = 'expired', 'an old link says it expired';
  perform pg_temp.refused(format('select public.respond_to_space_invitation(%L, true)', pg_temp.id_for('cara@members.test')), 'invitation_expired');
  assert not exists (select from public.my_space_invitations), 'and is not offered';
  perform pg_temp.act_as(ana);
  perform public.invite_to_space(trip, 'cara@members.test', 'member');
  perform pg_temp.act_as(cara);
  perform public.respond_to_space_invitation((select id from public.my_space_invitations), true);

  -- Declining
  perform pg_temp.act_as(ben);
  perform public.invite_to_space(trip, 'dan@members.test', 'viewer');
  perform pg_temp.act_as(dan);
  perform public.respond_to_space_invitation(pg_temp.id_for('dan@members.test'), false);
  assert pg_temp.my_role(trip) = 'none', 'declining joins nothing';
  perform pg_temp.refused(format('select public.respond_to_space_invitation(%L, true)', pg_temp.id_for('dan@members.test')), 'invitation_used');
  perform pg_temp.act_as(ben);
  perform public.invite_to_space(trip, 'dan@members.test', 'viewer');
  perform pg_temp.act_as(dan);
  perform public.respond_to_space_invitation((select id from public.my_space_invitations), true);

  -- Members and viewers can manage nobody, themselves included
  foreach person in array array[cara, dan] loop
    perform pg_temp.act_as(person);
    perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''admin'')', trip, person), 'not_allowed');
    perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''member'')', trip, person), 'not_allowed');
    perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''owner'')', trip, person), 'owner_protected');
    perform pg_temp.refused(format('select public.transfer_space_ownership(%L, %L)', trip, person), 'not_allowed');
    perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, case person when cara then dan else cara end), 'not_allowed');
    perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, ana), 'owner_protected');
    perform pg_temp.refused(format('select public.invite_to_space(%L, ''x@members.test'', ''viewer'')', trip), 'not_allowed');
    assert not exists (select from public.shared_space_invitations), 'or see who was invited';
  end loop;

  -- Strangers can't reach in, and an owner's power stops at their own space
  perform pg_temp.act_as(eve);
  perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''viewer'')', trip, cara), 'not_allowed');
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, cara), 'not_allowed');
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, eve), 'not_allowed');
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', other, cara), 'member_not_found');
  perform pg_temp.refused(format('select public.transfer_space_ownership(%L, %L)', trip, eve), 'not_allowed');
  perform pg_temp.refused(format('select public.transfer_space_ownership(%L, %L)', other, cara), 'member_not_found');

  -- Admins: no power over the owner, other admins or themselves
  perform pg_temp.act_as(ana);
  perform public.set_space_member_role(trip, cara, 'admin');
  perform pg_temp.act_as(ben);
  perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''member'')', trip, ana), 'owner_protected');
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, ana), 'owner_protected');
  perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''member'')', trip, cara), 'not_allowed');
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, cara), 'not_allowed');
  perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''admin'')', trip, dan), 'not_allowed');
  perform pg_temp.refused(format('select public.transfer_space_ownership(%L, %L)', trip, ben), 'not_allowed');
  perform public.set_space_member_role(trip, dan, 'member');
  perform public.set_space_member_role(trip, dan, 'member');
  assert (select count(*) from public.shared_activity_logs where type = 'role_changed' and subject_id = dan) = 1, 'a change to the same role isn''t logged';
  assert (select description from public.shared_activity_logs where type = 'role_changed' and subject_id = dan) = 'changed Dan Uy’s role from viewer to member', 'a real one is, in words';

  -- An admin who loses the role takes their open invitations with them
  perform public.invite_to_space(trip, 'friend@members.test', 'member');
  perform pg_temp.act_as(ana);
  perform public.set_space_member_role(trip, ben, 'member');
  assert (select status from public.shared_space_invitations where email = 'friend@members.test') = 'cancelled', 'a demoted admin''s invitations are cancelled';

  -- Removing: access goes at once, the name stays, and coming back works
  perform public.end_space_membership(trip, dan);
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, dan), 'member_not_found');
  assert (select full_name = 'Dan Uy' and status = 'removed' and ended_at is not null from public.shared_space_people where user_id = dan), 'a removed member keeps their name';
  perform pg_temp.act_as(dan);
  assert pg_temp.my_role(trip) = 'none' and not exists (select from public.shared_space_people where space_id = trip), 'and loses access';
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, dan), 'not_allowed');
  perform pg_temp.act_as(ana);
  perform public.invite_to_space(trip, 'dan@members.test', 'viewer');
  perform pg_temp.act_as(dan);
  perform public.respond_to_space_invitation((select id from public.my_space_invitations), true);
  assert pg_temp.my_role(trip) = 'viewer' and (select count(*) from public.shared_space_people where user_id = dan) = 1, 'a new invitation brings them back to the same row';

  -- Leaving, and the owner's way out
  perform public.end_space_membership(trip, dan);
  perform pg_temp.act_as(ana);
  assert (select status from public.shared_space_people where user_id = dan) = 'left', 'leaving is recorded as leaving';
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, ana), 'owner_must_transfer');
  perform pg_temp.refused(format('select public.transfer_space_ownership(%L, %L)', trip, dan), 'member_not_found');
  perform pg_temp.refused(format('select public.transfer_space_ownership(%L, %L)', trip, ana), 'member_not_found');
  perform public.transfer_space_ownership(trip, cara);
  assert pg_temp.my_role(trip) = 'admin', 'the old owner stays as an admin';
  perform pg_temp.refused(format('update public.shared_spaces set archived_at = now() where id = %L', trip), 'owner_only');
  perform pg_temp.refused(format('select public.end_space_membership(%L, %L)', trip, cara), 'owner_protected');
  perform public.end_space_membership(trip, ana);
  perform pg_temp.act_as(cara);
  assert pg_temp.my_role(trip) = 'owner', 'and the new one has taken over';

  -- An archived space takes nobody in, but people can still leave it
  perform public.invite_to_space(trip, 'eve@members.test', 'member');
  update public.shared_spaces set archived_at = now() where id = trip;
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''x@members.test'', ''member'')', trip), 'space_archived');
  perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''viewer'')', trip, ben), 'space_archived');
  perform pg_temp.act_as(eve);
  assert not exists (select from public.my_space_invitations), 'its invitations aren''t offered';
  perform pg_temp.refused(format('select public.respond_to_space_invitation(%L, true)', pg_temp.id_for('eve@members.test')), 'space_archived');
  perform pg_temp.act_as(ben);
  perform public.end_space_membership(trip, ben);

  -- Signed out
  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.shared_space_invitations', 'permission denied');
  perform pg_temp.refused('select from public.my_space_invitations', 'permission denied');
  perform pg_temp.refused('select from public.preview_space_invitation(''x'')', 'permission denied');
  perform pg_temp.refused(format('select public.respond_to_space_invitation(%L, true)', trip), 'permission denied');
  perform pg_temp.refused(format('select public.invite_to_space(%L, ''x@x.x'', ''member'')', trip), 'permission denied');
  perform pg_temp.refused(format('select public.set_space_member_role(%L, %L, ''admin'')', trip, eve), 'permission denied');
end;
$$;

rollback;

select 'space_members: all checks passed' as result;
