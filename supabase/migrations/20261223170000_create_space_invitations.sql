-- Invitations, roles and leaving a Shared Space.
--
-- Nobody can write to shared_space_members or shared_space_invitations. The functions here are the only way,
-- and each one works out who is calling and what they may do from the database itself.
-- The versions in public only pass the call on. They exist because the private schema isn't in the API.

create table public.shared_space_invitations (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.shared_spaces (id),
  email text not null check (email = lower(btrim(email)) and email like '%_@_%' and char_length(email) <= 254),
  role text not null check (role in ('admin', 'member', 'viewer')),
  token_hash text not null unique,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
  invited_by uuid references auth.users (id) on delete set null,
  expires_at timestamptz not null default now() + interval '7 days',
  responded_at timestamptz,
  created_at timestamptz not null default now()
);

comment on column public.shared_space_invitations.token_hash is 'SHA-256 of the token in the link. The token itself is never stored.';
comment on column public.shared_space_invitations.expires_at is 'A pending invitation stops working at this moment, whatever its status says.';

create unique index shared_space_invitations_one_pending_idx
  on public.shared_space_invitations (space_id, email) where status = 'pending';
create index shared_space_invitations_email_idx on public.shared_space_invitations (email) where status = 'pending';
create index shared_space_invitations_invited_by_idx on public.shared_space_invitations (invited_by);

alter table public.shared_space_invitations enable row level security;
revoke all on public.shared_space_invitations from anon, authenticated;
-- Everything but the hash.
grant select (id, space_id, email, role, status, invited_by, expires_at, responded_at, created_at)
  on public.shared_space_invitations to authenticated;

create policy "Owners and admins can view their spaces' invitations"
on public.shared_space_invitations for select to authenticated
using (space_id in (select private.my_space_ids('admin')));

-- ----------------------------------------------------------------- helpers

create function private.display_name(person uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(nullif((select full_name from public.profiles where id = person), ''), 'Unnamed member');
$$;

create function private.hash_token(token text)
returns text
language sql
immutable
set search_path = ''
as $$ select encode(sha256(convert_to(token, 'UTF8')), 'hex') $$;

-- Stops unless the caller may manage people with this role: the owner manages everyone else,
-- admins manage members and viewers. Also locks the space, so two changes to its people can't interleave.
create function private.require_power_over(space uuid, target_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  is_archived boolean;
begin
  select archived_at is not null into is_archived from public.shared_spaces where id = space for no key update;
  if target_role = 'owner' and space in (select private.my_space_ids()) then
    raise exception 'owner_protected';
  end if;
  if space is null or space not in (select private.my_space_ids(case when target_role = 'admin' then 'owner' else 'admin' end)) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  if is_archived then
    raise exception 'space_archived';
  end if;
end;
$$;

revoke execute on function private.display_name(uuid) from public;
revoke execute on function private.hash_token(text) from public;
revoke execute on function private.require_power_over(uuid, text) from public;

-- ------------------------------------------------------------- invitations

-- Returns the token for the link. It is never stored, so it can't be shown again.
create function private.invite_to_space(space uuid, address text, invited_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  clean_address text := lower(btrim(address));
  token text := encode(extensions.gen_random_bytes(32), 'hex');
  invitation_id uuid;
begin
  perform private.require_power_over(space, invited_role);
  if exists (
    select from public.shared_space_members m join auth.users u on u.id = m.user_id
    where m.space_id = space and m.status = 'active' and lower(u.email) = clean_address
  ) then
    raise exception 'already_member';
  end if;

  update public.shared_space_invitations set status = 'expired'
  where space_id = space and email = clean_address and status = 'pending' and expires_at <= now();

  insert into public.shared_space_invitations (space_id, email, role, token_hash, invited_by)
  values (space, clean_address, invited_role, private.hash_token(token), auth.uid())
  on conflict (space_id, email) where status = 'pending' do nothing
  returning id into invitation_id;
  if invitation_id is null then
    raise exception 'already_invited';
  end if;

  perform private.log_activity(
    space, 'member_invited', format('invited someone as %s %s', case invited_role when 'admin' then 'an' else 'a' end, invited_role),
    invitation_id
  );
  return token;
end;
$$;

-- A new link with a new week to use it. The old link stops working.
create function private.renew_space_invitation(invitation uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  token text := encode(extensions.gen_random_bytes(32), 'hex');
  found_invitation public.shared_space_invitations;
begin
  select * into found_invitation from public.shared_space_invitations where id = invitation;
  perform private.require_power_over(found_invitation.space_id, found_invitation.role);
  update public.shared_space_invitations
  set token_hash = private.hash_token(token), expires_at = now() + interval '7 days'
  where id = invitation and status = 'pending';
  if not found then
    raise exception 'invitation_used';
  end if;
  return token;
end;
$$;

create function private.cancel_space_invitation(invitation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_invitation public.shared_space_invitations;
begin
  select * into found_invitation from public.shared_space_invitations where id = invitation;
  perform private.require_power_over(found_invitation.space_id, found_invitation.role);
  update public.shared_space_invitations set status = 'cancelled', responded_at = now()
  where id = invitation and status = 'pending';
  if not found then
    raise exception 'invitation_used';
  end if;
  perform private.log_activity(found_invitation.space_id, 'invitation_cancelled', 'cancelled an invitation', invitation);
end;
$$;

-- The caller's address, once they have proved it's theirs. Read from the account, not from the token's claims.
create function private.my_confirmed_email()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select lower(email) from auth.users where id = auth.uid() and email_confirmed_at is not null;
$$;

revoke execute on function private.my_confirmed_email() from public;

-- Accepts or declines. Someone else's invitation looks the same as one that doesn't exist.
create function private.respond_to_space_invitation(invitation uuid, accept boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_invitation public.shared_space_invitations;
  space public.shared_spaces;
begin
  select * into found_invitation from public.shared_space_invitations
  where id = invitation and email = private.my_confirmed_email()
  for update;
  if not found then
    raise exception 'invitation_not_found';
  elsif found_invitation.status <> 'pending' then
    raise exception 'invitation_used';
  elsif found_invitation.expires_at <= now() then
    raise exception 'invitation_expired';
  end if;

  if accept then
    select * into space from public.shared_spaces where id = found_invitation.space_id for no key update;
    if space.archived_at is not null then
      raise exception 'space_archived';
    end if;
    -- Someone who left before gets their old row back, so their past records are theirs again.
    insert into public.shared_space_members as m (space_id, user_id, role)
    values (space.id, auth.uid(), found_invitation.role)
    on conflict (space_id, user_id) do update
      set role = excluded.role, status = 'active', joined_at = now(), ended_at = null
      where m.status <> 'active';
    if not found then
      raise exception 'already_member';
    end if;
    perform private.log_activity(
      space.id, 'member_joined',
      format('joined as %s %s', case found_invitation.role when 'admin' then 'an' else 'a' end, found_invitation.role),
      invitation, found_invitation.invited_by
    );
  end if;

  update public.shared_space_invitations
  set status = case when accept then 'accepted' else 'declined' end, responded_at = now()
  where id = invitation;
  return found_invitation.space_id;
end;
$$;

-- What a link leads to. Someone signed in with another address learns only that.
create function private.preview_space_invitation(token text)
returns table (id uuid, state text, space_id uuid, space_name text, space_type text, invited_by_name text, role text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when mine then i.id end,
    case
      when not mine then 'other_account'
      when i.status = 'pending' and i.expires_at <= now() then 'expired'
      when i.status = 'pending' and s.archived_at is not null then 'archived'
      else i.status
    end,
    case when mine then s.id end,
    case when mine then s.name end,
    case when mine then s.type end,
    case when mine then private.display_name(i.invited_by) end,
    case when mine then i.role end,
    case when mine then i.expires_at end
  from public.shared_space_invitations i
  join public.shared_spaces s on s.id = i.space_id
  cross join lateral (select coalesce(i.email = private.my_confirmed_email(), false) as mine) as reader
  where i.token_hash = private.hash_token(token) and auth.uid() is not null;
$$;

-- The caller's open invitations, for people who already have an account.
create function private.my_space_invitations()
returns table (id uuid, space_name text, space_type text, invited_by_name text, role text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, s.name, s.type, private.display_name(i.invited_by), i.role, i.expires_at
  from public.shared_space_invitations i
  join public.shared_spaces s on s.id = i.space_id
  where i.email = private.my_confirmed_email()
    and i.status = 'pending' and i.expires_at > now() and s.archived_at is null;
$$;

-- ------------------------------------------------------------- memberships

-- Someone who can no longer invite people shouldn't have invitations of theirs still open.
create function private.cancel_invitations_from(space uuid, person uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.shared_space_invitations set status = 'cancelled', responded_at = now()
  where space_id = space and invited_by = person and status = 'pending';
$$;

revoke execute on function private.cancel_invitations_from(uuid, uuid) from public;

create function private.set_space_member_role(space uuid, member uuid, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_role text;
begin
  perform private.require_power_over(space, new_role);
  select role into old_role from public.shared_space_members
  where space_id = space and user_id = member and status = 'active';
  if not found then
    raise exception 'member_not_found';
  end if;
  perform private.require_power_over(space, old_role);
  if old_role = new_role then
    return;
  end if;

  update public.shared_space_members set role = new_role where space_id = space and user_id = member;
  if old_role = 'admin' then
    perform private.cancel_invitations_from(space, member);
  end if;
  perform private.log_activity(
    space, 'role_changed', format('changed %s’s role from %s to %s', private.display_name(member), old_role, new_role),
    member, member
  );
end;
$$;

-- Leaving, for the caller's own membership. Removing, for anyone else's.
create function private.end_space_membership(space uuid, member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  old_role text;
  is_leaving boolean := member = auth.uid();
begin
  perform from public.shared_spaces where id = space for no key update;
  if space not in (select private.my_space_ids()) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select role into old_role from public.shared_space_members
  where space_id = space and user_id = member and status = 'active';
  if not found then
    raise exception 'member_not_found';
  end if;
  if not is_leaving then
    perform private.require_power_over(space, old_role);
  elsif old_role = 'owner' then
    raise exception 'owner_must_transfer';
  end if;

  update public.shared_space_members
  set status = case when is_leaving then 'left' else 'removed' end, ended_at = now()
  where space_id = space and user_id = member;
  perform private.cancel_invitations_from(space, member);
  if is_leaving then
    perform private.log_activity(space, 'member_left', 'left this space', member);
  else
    perform private.log_activity(space, 'member_removed', format('removed %s', private.display_name(member)), member, member);
  end if;
end;
$$;

-- The old owner stays on as an admin.
create function private.transfer_space_ownership(space uuid, member uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Only the owner has power over admins.
  perform private.require_power_over(space, 'admin');
  if member = auth.uid() or not exists (
    select from public.shared_space_members where space_id = space and user_id = member and status = 'active'
  ) then
    raise exception 'member_not_found';
  end if;
  update public.shared_space_members set role = 'admin' where space_id = space and user_id = auth.uid();
  update public.shared_space_members set role = 'owner' where space_id = space and user_id = member;
  perform private.log_activity(
    space, 'ownership_transferred', format('made %s the owner', private.display_name(member)), member, member
  );
end;
$$;

-- ----------------------------------------------------------------- the API

create function public.invite_to_space(space uuid, address text, invited_role text) returns text
language sql set search_path = '' as $$ select private.invite_to_space(space, address, invited_role) $$;

create function public.renew_space_invitation(invitation uuid) returns text
language sql set search_path = '' as $$ select private.renew_space_invitation(invitation) $$;

create function public.cancel_space_invitation(invitation uuid) returns void
language sql set search_path = '' as $$ select private.cancel_space_invitation(invitation) $$;

create function public.respond_to_space_invitation(invitation uuid, accept boolean) returns uuid
language sql set search_path = '' as $$ select private.respond_to_space_invitation(invitation, accept) $$;

create function public.preview_space_invitation(token text)
returns table (id uuid, state text, space_id uuid, space_name text, space_type text, invited_by_name text, role text, expires_at timestamptz)
language sql stable set search_path = '' as $$ select * from private.preview_space_invitation(token) $$;

create function public.set_space_member_role(space uuid, member uuid, new_role text) returns void
language sql set search_path = '' as $$ select private.set_space_member_role(space, member, new_role) $$;

create function public.end_space_membership(space uuid, member uuid) returns void
language sql set search_path = '' as $$ select private.end_space_membership(space, member) $$;

create function public.transfer_space_ownership(space uuid, member uuid) returns void
language sql set search_path = '' as $$ select private.transfer_space_ownership(space, member) $$;

create view public.my_space_invitations
with (security_invoker = true)
as
select id, space_name, space_type, invited_by_name, role, expires_at from private.my_space_invitations();

revoke all on public.my_space_invitations from anon, authenticated;
grant select on public.my_space_invitations to authenticated;

do $$
declare
  signature text;
begin
  foreach signature in array array[
    'invite_to_space(uuid, text, text)', 'renew_space_invitation(uuid)', 'cancel_space_invitation(uuid)',
    'respond_to_space_invitation(uuid, boolean)', 'preview_space_invitation(text)',
    'set_space_member_role(uuid, uuid, text)', 'end_space_membership(uuid, uuid)', 'transfer_space_ownership(uuid, uuid)'
  ] loop
    execute format('revoke execute on function private.%s from public', signature);
    execute format('revoke execute on function public.%s from public, anon', signature);
    execute format('grant execute on function private.%s to authenticated', signature);
  end loop;
end;
$$;

revoke execute on function private.my_space_invitations() from public;
grant execute on function private.my_space_invitations() to authenticated;
