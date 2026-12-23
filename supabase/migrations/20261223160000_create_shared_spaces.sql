-- Shared Spaces: the space, its members and its activity log.
--
-- Shared records live in their own tables. The personal finance tables and their policies are untouched.
-- Who may do what is decided from shared_space_members, never from anything the client sends.
--
-- The private schema is not exposed through the API. Its security definer functions exist because
-- a policy on shared_space_members can't read shared_space_members without recursing.

create schema private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ------------------------------------------------------------ shared_spaces

create table public.shared_spaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  type text not null check (type in ('family', 'couple', 'friends', 'travel', 'project', 'custom')),
  description text not null default '' check (char_length(description) <= 500),
  -- Only currencies with two decimals, so every amount stays an integer count of hundredths.
  currency text not null default 'PHP'
    check (currency in ('PHP', 'USD', 'EUR', 'GBP', 'SGD', 'HKD', 'AUD', 'THB', 'MYR')),
  cover_path text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shared_spaces_cover_path_check check (cover_path = id::text || '/cover')
);

comment on column public.shared_spaces.currency is 'Fixed when the space is created. Nothing is ever converted.';
comment on column public.shared_spaces.archived_at is 'An archived space is read-only. There is no way to delete one.';

create index shared_spaces_created_by_idx on public.shared_spaces (created_by);

-- ----------------------------------------------------- shared_space_members
-- A row is never deleted when someone leaves, so their past records keep a name.

create table public.shared_space_members (
  space_id uuid not null references public.shared_spaces (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  status text not null default 'active' check (status in ('active', 'removed', 'left')),
  joined_at timestamptz not null default now(),
  ended_at timestamptz,
  primary key (space_id, user_id),
  check ((status = 'active') = (ended_at is null)),
  check (role <> 'owner' or status = 'active')
);

create unique index shared_space_members_one_owner_idx on public.shared_space_members (space_id) where role = 'owner';
create index shared_space_members_user_idx on public.shared_space_members (user_id) where status = 'active';

-- The caller's active spaces, or only those where they hold at least the given role.
-- An unknown role matches nothing.
create function private.my_space_ids(least_role text default 'viewer')
returns setof uuid
language sql
stable
security definer
set search_path = ''
as $$
  select m.space_id
  from public.shared_space_members m
  where m.user_id = (select auth.uid())
    and m.status = 'active'
    and array_position(array['viewer', 'member', 'admin', 'owner'], m.role)
      >= array_position(array['viewer', 'member', 'admin', 'owner'], least_role);
$$;

revoke execute on function private.my_space_ids(text) from public;
grant execute on function private.my_space_ids(text) to authenticated;

-- ----------------------------------------------------- shared_activity_logs

create table public.shared_activity_logs (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.shared_spaces (id),
  actor_id uuid references auth.users (id) on delete set null,
  type text not null check (type in (
    'space_created', 'space_updated', 'space_archived', 'space_restored',
    'member_invited', 'invitation_cancelled', 'member_joined', 'role_changed', 'ownership_transferred',
    'member_removed', 'member_left',
    'goal_created', 'goal_updated', 'goal_archived', 'goal_restored', 'goal_completed',
    'contribution_recorded', 'contribution_corrected', 'contribution_reversed',
    'transaction_created', 'transaction_updated', 'transaction_voided',
    'split_recorded', 'settlement_recorded', 'settlement_cancelled',
    'budget_created', 'budget_updated', 'budget_archived', 'budget_restored'
  )),
  description text not null check (char_length(description) <= 300),
  entity_id uuid,
  subject_id uuid references auth.users (id) on delete set null,
  amount bigint,
  changes jsonb,
  -- Not now(): one action can log twice, and the order has to hold.
  created_at timestamptz not null default clock_timestamp()
);

comment on table public.shared_activity_logs is 'Written by triggers and functions only. Every active member can read it, so no email addresses.';
comment on column public.shared_activity_logs.description is 'What the actor did, to be read after their name.';
comment on column public.shared_activity_logs.subject_id is 'The other person involved, if any.';
comment on column public.shared_activity_logs.changes is '{"column": {"from": old, "to": new}} for each edited column.';

create index shared_activity_logs_space_idx on public.shared_activity_logs (space_id, created_at desc);
create index shared_activity_logs_actor_idx on public.shared_activity_logs (actor_id);
create index shared_activity_logs_subject_idx on public.shared_activity_logs (subject_id);

create function private.log_activity(
  space_id uuid,
  type text,
  description text,
  entity_id uuid default null,
  subject_id uuid default null,
  amount bigint default null,
  changes jsonb default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.shared_activity_logs (space_id, actor_id, type, description, entity_id, subject_id, amount, changes)
  values (space_id, auth.uid(), type, description, entity_id, subject_id, amount, changes);
$$;

-- The listed columns that differ, or null when none do.
create function private.changed_columns(before_row jsonb, after_row jsonb, columns text[])
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_object_agg(name, jsonb_build_object('from', before_row -> name, 'to', after_row -> name))
  from unnest(columns) as name
  where (before_row -> name) is distinct from (after_row -> name);
$$;

-- Nobody calls these through the API.
revoke execute on function private.log_activity(uuid, text, text, uuid, uuid, bigint, jsonb) from public;
revoke execute on function private.changed_columns(jsonb, jsonb, text[]) from public;

-- ------------------------------------------------------------- row security

alter table public.shared_spaces enable row level security;
alter table public.shared_space_members enable row level security;
alter table public.shared_activity_logs enable row level security;

revoke all on public.shared_spaces, public.shared_space_members, public.shared_activity_logs from anon, authenticated;
grant select on public.shared_spaces, public.shared_space_members, public.shared_activity_logs to authenticated;
grant insert (id, name, type, description, currency) on public.shared_spaces to authenticated;
grant update (name, type, description, cover_path, archived_at) on public.shared_spaces to authenticated;

create policy "Members can view their spaces"
on public.shared_spaces for select to authenticated
using (id in (select private.my_space_ids()));

create policy "Users can create spaces"
on public.shared_spaces for insert to authenticated
with check ((select auth.uid()) = created_by);

create policy "Owners and admins can update their spaces"
on public.shared_spaces for update to authenticated
using (id in (select private.my_space_ids('admin')))
with check (id in (select private.my_space_ids('admin')));

create policy "Members can view who is in their spaces"
on public.shared_space_members for select to authenticated
using (space_id in (select private.my_space_ids()));

create policy "Members can view their spaces' activity"
on public.shared_activity_logs for select to authenticated
using (space_id in (select private.my_space_ids()));

-- ---------------------------------------------------------------- triggers

create function private.start_space()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.shared_space_members (space_id, user_id, role) values (new.id, new.created_by, 'owner');
  perform private.log_activity(new.id, 'space_created', 'created this space', new.id);
  return null;
end;
$$;

create function private.guard_space_update()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.archived_at is distinct from new.archived_at then
    if new.id not in (select private.my_space_ids('owner')) then
      raise exception 'owner_only';
    end if;
    -- Archiving and restoring change nothing else, and happen now whatever time was sent.
    old.archived_at := case when new.archived_at is null then null else now() end;
    new := old;
  elsif old.archived_at is not null then
    raise exception 'space_archived';
  end if;
  return new;
end;
$$;

create function private.log_space_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes jsonb := private.changed_columns(
    to_jsonb(old), to_jsonb(new), array['name', 'type', 'description', 'cover_path']
  );
begin
  if old.archived_at is distinct from new.archived_at then
    if new.archived_at is null then
      perform private.log_activity(new.id, 'space_restored', 'restored this space', new.id);
    else
      perform private.log_activity(new.id, 'space_archived', 'archived this space', new.id);
    end if;
  elsif changes is not null then
    perform private.log_activity(new.id, 'space_updated', 'updated the space’s settings', new.id, changes => changes);
  end if;
  return null;
end;
$$;

-- For the tables inside a space: an archived one accepts no changes.
create function private.refuse_if_space_archived()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select from public.shared_spaces where id = new.space_id and archived_at is not null) then
    raise exception 'space_archived';
  end if;
  return new;
end;
$$;

-- Only reached when an account is deleted. A space with people in it can't lose its owner that way.
create function private.keep_an_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'owner' and exists (
    select from public.shared_space_members
    where space_id = old.space_id and user_id <> old.user_id and status = 'active'
  ) then
    raise exception 'owner_must_transfer';
  end if;
  return old;
end;
$$;

revoke execute on function private.start_space() from public;
revoke execute on function private.guard_space_update() from public;
revoke execute on function private.log_space_update() from public;
revoke execute on function private.refuse_if_space_archived() from public;
revoke execute on function private.keep_an_owner() from public;

create trigger shared_spaces_start
after insert on public.shared_spaces
for each row execute function private.start_space();

-- Only for the columns people can edit. Deleting an account clears created_by, and that must go through.
create trigger shared_spaces_guard_update
before update of name, type, description, cover_path, archived_at on public.shared_spaces
for each row execute function private.guard_space_update();

create trigger shared_spaces_set_updated_at
before update on public.shared_spaces
for each row execute function public.set_updated_at();

create trigger shared_spaces_log_update
after update on public.shared_spaces
for each row execute function private.log_space_update();

create trigger shared_space_members_keep_an_owner
before delete on public.shared_space_members
for each row execute function private.keep_an_owner();

-- ------------------------------------------------------------------- views

-- Names and photos of everyone who is or was in the caller's spaces. Profiles stay private:
-- this is the only part of them other people can see, and it leaves out the email address.
create function private.space_people()
returns table (
  space_id uuid, user_id uuid, full_name text, avatar_path text,
  role text, status text, joined_at timestamptz, ended_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.space_id, m.user_id, p.full_name, p.avatar_url, m.role, m.status, m.joined_at, m.ended_at
  from public.shared_space_members m
  join public.profiles p on p.id = m.user_id
  where m.space_id in (select private.my_space_ids());
$$;

revoke execute on function private.space_people() from public;
grant execute on function private.space_people() to authenticated;

create view public.shared_space_people
with (security_invoker = true)
as
select space_id, user_id, full_name, avatar_path, role, status, joined_at, ended_at
from private.space_people();

create view public.shared_space_summaries
with (security_invoker = true)
as
select
  s.id, s.name, s.type, s.description, s.currency, s.cover_path, s.archived_at, s.created_at,
  me.role as my_role,
  (
    select count(*) from public.shared_space_members m where m.space_id = s.id and m.status = 'active'
  )::int as member_count
from public.shared_spaces s
join public.shared_space_members me on me.space_id = s.id and me.user_id = (select auth.uid());

revoke all on public.shared_space_people, public.shared_space_summaries from anon, authenticated;
grant select on public.shared_space_people, public.shared_space_summaries to authenticated;

-- ------------------------------------------------------------------ images

create policy "Members can view the photos of people in their spaces"
on storage.objects for select to authenticated
using (
  bucket_id = 'avatars'
  and name in (select user_id::text || '/avatar' from private.space_people())
);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('space-covers', 'space-covers', false, 1048576, array['image/jpeg']);

-- The space's own image is at <space id>/cover.
create policy "Members can view their spaces' images"
on storage.objects for select to authenticated
using (
  bucket_id = 'space-covers'
  and (storage.foldername(name))[1] in (select id::text from private.my_space_ids() as id)
);

create policy "Owners and admins can manage the space cover"
on storage.objects for all to authenticated
using (
  bucket_id = 'space-covers' and name in (select id::text || '/cover' from private.my_space_ids('admin') as id)
)
with check (
  bucket_id = 'space-covers' and name in (select id::text || '/cover' from private.my_space_ids('admin') as id)
);
