-- Live updates over one private channel per person, instead of publishing the tables. Realtime tells every
-- subscriber without access to a published table that something in it changed, though not what. A private
-- channel tells strangers nothing. The messages are empty: the app loads the news from the server itself.

alter publication supabase_realtime drop table public.shared_activity_logs, public.notifications;

create policy "Users can listen to their own channel"
on realtime.messages for select to authenticated
using (extension = 'broadcast' and topic = 'user:' || (select auth.uid()));

create function private.tell_members()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}', 'changed', 'user:' || user_id, true)
  from public.shared_space_members
  where space_id = new.space_id and status = 'active';
  return null;
end;
$$;

-- Once per person, however many of their notifications changed.
create function private.tell_notified()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform realtime.send('{}', 'changed', 'user:' || user_id, true)
  from (select distinct user_id from changed_rows) people;
  return null;
end;
$$;

revoke execute on function private.tell_members() from public;
revoke execute on function private.tell_notified() from public;

create trigger shared_activity_logs_tell_members
after insert on public.shared_activity_logs
for each row execute function private.tell_members();

create trigger notifications_tell_new
after insert on public.notifications referencing new table as changed_rows
for each statement execute function private.tell_notified();

-- Reading on one device updates the count on the others.
create trigger notifications_tell_read
after update on public.notifications referencing new table as changed_rows
for each statement execute function private.tell_notified();
