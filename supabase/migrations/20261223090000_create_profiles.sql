-- One profile per account. Passwords, sessions and verification state stay in auth.users.
create table public.profiles (
  -- The primary key is the only index needed: every lookup is by the signed-in user's id.
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '' check (char_length(full_name) <= 100),
  email text,
  avatar_url text check (avatar_url = id::text || '/avatar'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.profiles.email is 'Copy of auth.users.email, kept in step by a trigger. Users cannot write it.';
comment on column public.profiles.avatar_url is 'Object path in the private avatars bucket. Turn it into a signed URL to display it.';

alter table public.profiles enable row level security;

-- Column grants narrow what the policies allow: users can never write id, email or the timestamps.
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

create policy "Users can view their own profile"
on public.profiles for select to authenticated
using ((select auth.uid()) = id);

create policy "Users can update their own profile"
on public.profiles for update to authenticated
using ((select auth.uid()) = id)
with check ((select auth.uid()) = id);

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- Creates the profile when an account is created, and follows later email changes.
-- Security definer because the auth service has no rights on public.profiles.
create function public.sync_profile_from_auth()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (
    new.id,
    -- Metadata is written by the client, so trim it to fit. An error here would block the sign-up.
    left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', '')), 100),
    new.email
  )
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.sync_profile_from_auth();

create trigger on_auth_user_email_changed
after update of email on auth.users
for each row when (old.email is distinct from new.email)
execute function public.sync_profile_from_auth();

-- Trigger functions fire without this grant, so nobody needs to be able to call them.
revoke execute on function public.set_updated_at() from public, anon, authenticated;
revoke execute on function public.sync_profile_from_auth() from public, anon, authenticated;

-- Private bucket: one photo per user, at <user id>/avatar.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', false, 1048576, array['image/jpeg']);

create policy "Users can manage their own avatar"
on storage.objects for all to authenticated
using (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar')
with check (bucket_id = 'avatars' and name = (select auth.uid())::text || '/avatar');
