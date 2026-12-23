-- What each person lets the AI features do, how often they ask, and their chats.
-- The app's server calls the AI provider. The database decides whether it may, and keeps nothing it was sent
-- except the question and the checked answer.

-- ------------------------------------------------------------- ai_consents
-- A row means "yes" to one feature, in the wording of that version. No row means no.

create table public.ai_consents (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  feature text not null check (feature in ('assistant', 'shared', 'receipts', 'suggestions')),
  version smallint not null check (version between 1 and 1000),
  agreed_at timestamptz not null default now(),
  primary key (user_id, feature)
);

alter table public.ai_consents enable row level security;
revoke all on public.ai_consents from anon, authenticated;
grant select, delete on public.ai_consents to authenticated;
grant insert (feature, version) on public.ai_consents to authenticated;

create policy "Users can view their own AI choices"
on public.ai_consents for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users can agree to an AI feature"
on public.ai_consents for insert to authenticated
with check (user_id = (select auth.uid()));

create policy "Users can withdraw from an AI feature"
on public.ai_consents for delete to authenticated
using (user_id = (select auth.uid()));

-- ------------------------------------------------------------- ai_requests
-- Counts requests for the limits, and tokens for the cost. Never what was asked or answered.

create table public.ai_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  feature text not null check (feature in ('assistant', 'receipts', 'suggestions')),
  status text not null default 'started' check (status in ('started', 'answered', 'failed')),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  created_at timestamptz not null default clock_timestamp(),
  finished_at timestamptz
);

create index ai_requests_user_idx on public.ai_requests (user_id, created_at desc);

alter table public.ai_requests enable row level security;
revoke all on public.ai_requests from anon, authenticated;
grant select on public.ai_requests to authenticated;

create policy "Users can view their own AI use"
on public.ai_requests for select to authenticated
using (user_id = (select auth.uid()));

-- Every AI request starts here. It fails without a current "yes" to everything the request needs, or after
-- too many requests. The lock makes two requests at the same moment count one after the other.
create function private.begin_ai_request(feature text, needs text[], consent_version smallint)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  person uuid := (select auth.uid());
  request uuid;
begin
  if person is null then
    raise exception 'not_signed_in';
  end if;
  if exists (
    select from unnest(needs || feature) needed
    where not exists (
      select from public.ai_consents c
      where c.user_id = person and c.feature = needed and c.version >= consent_version
    )
  ) then
    raise exception 'ai_not_allowed';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('ai:' || person::text, 0));
  if (
    select count(*) from public.ai_requests r
    where r.user_id = person and r.created_at > clock_timestamp() - interval '1 minute'
  ) >= 8 then
    raise exception 'ai_too_fast';
  end if;
  if (
    select count(*) from public.ai_requests r
    where r.user_id = person and r.created_at > clock_timestamp() - interval '24 hours'
  ) >= 100 then
    raise exception 'ai_daily_limit';
  end if;

  insert into public.ai_requests (user_id, feature) values (person, begin_ai_request.feature) returning id into request;
  return request;
end;
$$;

create function private.finish_ai_request(request uuid, answered boolean, tokens_in integer, tokens_out integer)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_requests
  set status = case when answered then 'answered' else 'failed' end,
    input_tokens = tokens_in, output_tokens = tokens_out, finished_at = now()
  where id = request and user_id = (select auth.uid()) and status = 'started';
$$;

create function public.begin_ai_request(feature text, needs text[], consent_version smallint) returns uuid
language sql set search_path = '' as $$ select private.begin_ai_request(feature, needs, consent_version) $$;

create function public.finish_ai_request(request uuid, answered boolean, tokens_in integer, tokens_out integer) returns void
language sql set search_path = '' as $$ select private.finish_ai_request(request, answered, tokens_in, tokens_out) $$;

-- -------------------------------------------------------- ai_conversations
-- Each chat is about the person's own records or about one space, from start to end.

create table public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  space_id uuid references public.shared_spaces (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index ai_conversations_user_idx on public.ai_conversations (user_id, updated_at desc);
create index ai_conversations_space_idx on public.ai_conversations (space_id);

alter table public.ai_conversations enable row level security;
revoke all on public.ai_conversations from anon, authenticated;
grant select, delete on public.ai_conversations to authenticated;
grant insert (id, space_id, title) on public.ai_conversations to authenticated;

-- Someone who left a space still sees that the chat exists, so they can delete it.
create policy "Users can view their own chats"
on public.ai_conversations for select to authenticated
using (user_id = (select auth.uid()));

create policy "Users can start a chat about their records or a space they are in"
on public.ai_conversations for insert to authenticated
with check (
  user_id = (select auth.uid()) and (space_id is null or space_id in (select private.my_space_ids()))
);

create policy "Users can delete their own chats"
on public.ai_conversations for delete to authenticated
using (user_id = (select auth.uid()));

create table public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  text text not null check (char_length(btrim(text)) between 1 and 2000),
  -- An answer's list, next step, and which figures it is based on. The figures' records are never copied here.
  details jsonb check (details is null or (role = 'assistant' and pg_column_size(details) <= 16384)),
  position bigint generated always as identity,
  created_at timestamptz not null default clock_timestamp()
);

create index ai_messages_conversation_idx on public.ai_messages (conversation_id, position);

alter table public.ai_messages enable row level security;
revoke all on public.ai_messages from anon, authenticated;
grant select on public.ai_messages to authenticated;
grant insert (id, conversation_id, role, text, details) on public.ai_messages to authenticated;

-- What was said about a space disappears with the membership. The inner query only sees the person's own chats.
create policy "Users can read their own chats"
on public.ai_messages for select to authenticated
using (conversation_id in (
  select c.id from public.ai_conversations c
  where c.space_id is null or c.space_id in (select private.my_space_ids())
));

create policy "Users can add to their own chats"
on public.ai_messages for insert to authenticated
with check (conversation_id in (
  select c.id from public.ai_conversations c
  where c.space_id is null or c.space_id in (select private.my_space_ids())
));

create function private.touch_ai_conversation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ai_conversations set updated_at = now() where id = new.conversation_id and updated_at < now();
  return null;
end;
$$;

create trigger ai_messages_touch_conversation
after insert on public.ai_messages
for each row execute function private.touch_ai_conversation();

-- --------------------------------------------------------------- retention

create extension if not exists pg_cron with schema pg_catalog;

create function private.forget_old_ai_data()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.ai_conversations where updated_at < now() - interval '90 days';
  delete from public.ai_requests where created_at < now() - interval '90 days';
$$;

-- 3:15 at night in Manila.
select cron.schedule('forget-old-ai-data', '15 19 * * *', 'select private.forget_old_ai_data()');

-- ------------------------------------------------------------- permissions

revoke execute on function private.begin_ai_request(text, text[], smallint) from public;
revoke execute on function private.finish_ai_request(uuid, boolean, integer, integer) from public;
revoke execute on function private.touch_ai_conversation() from public;
revoke execute on function private.forget_old_ai_data() from public;
revoke execute on function public.begin_ai_request(text, text[], smallint) from public, anon;
revoke execute on function public.finish_ai_request(uuid, boolean, integer, integer) from public, anon;
grant execute on function private.begin_ai_request(text, text[], smallint) to authenticated;
grant execute on function private.finish_ai_request(uuid, boolean, integer, integer) to authenticated;
grant execute on function public.begin_ai_request(text, text[], smallint) to authenticated;
grant execute on function public.finish_ai_request(uuid, boolean, integer, integer) to authenticated;
