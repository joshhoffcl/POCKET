-- Savings goals and their contribution ledger.
--
-- Ownership, for every personal finance table:
--   owner_id is whose books the record belongs to. It defaults to the caller and has no write grant,
--   so nobody can set or change it through the API. Child rows repeat it in a composite foreign key,
--   which makes the database itself refuse links between two people's records.
--   Shared Spaces can add a nullable space_id beside owner_id and widen the policies, without a rebuild.
--
-- This project grants new tables and functions to everyone by default, so each one is revoked first.

create function public.today_in_manila()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Manila')::date $$;

revoke execute on function public.today_in_manila() from public, anon;

-- ---------------------------------------------------------------- audit log

create table public.financial_audit_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  actor_id uuid references auth.users (id) on delete set null,
  table_name text not null,
  record_id uuid not null,
  action text not null check (action in ('update', 'delete')),
  changes jsonb not null,
  created_at timestamptz not null default now()
);

comment on table public.financial_audit_logs is 'What changed on editable finance records. Written by triggers only.';
comment on column public.financial_audit_logs.changes is '{"column": {"from": old, "to": new}} for each changed column.';

create index financial_audit_logs_record_idx on public.financial_audit_logs (record_id, created_at desc);
create index financial_audit_logs_owner_idx on public.financial_audit_logs (owner_id, created_at desc);

alter table public.financial_audit_logs enable row level security;
revoke all on public.financial_audit_logs from anon, authenticated;
grant select on public.financial_audit_logs to authenticated;

create policy "Users can view their own audit log"
on public.financial_audit_logs for select to authenticated
using ((select auth.uid()) = owner_id);

-- Security definer because users may not write to the log themselves.
create function public.log_financial_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  before_row jsonb := to_jsonb(old);
  after_row jsonb := case when tg_op = 'UPDATE' then to_jsonb(new) else '{}'::jsonb end;
  changed jsonb;
begin
  -- Deleting an account takes its records and their log with it.
  if tg_op = 'DELETE' and not exists (select from auth.users where id = old.owner_id) then
    return null;
  end if;

  select jsonb_object_agg(key, jsonb_build_object('from', before_row -> key, 'to', after_row -> key))
  into changed
  from jsonb_object_keys(before_row) as key
  where key <> 'updated_at' and (before_row -> key) is distinct from (after_row -> key);

  if changed is not null then
    insert into public.financial_audit_logs (owner_id, actor_id, table_name, record_id, action, changes)
    values (old.owner_id, auth.uid(), tg_table_name, old.id, lower(tg_op), changed);
  end if;
  return null;
end;
$$;

revoke execute on function public.log_financial_change() from public, anon, authenticated;

-- ------------------------------------------------------------ savings_goals

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target_amount bigint not null check (target_amount between 1 and 100000000000),
  target_date date,
  description text not null default '' check (char_length(description) <= 500),
  category text not null
    check (category in ('emergency', 'travel', 'home', 'education', 'gadgets', 'health', 'family', 'other')),
  icon text not null check (icon ~ '^[a-z0-9-]{1,30}$'),
  cover_path text,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  constraint savings_goals_cover_path_check check (cover_path = owner_id::text || '/' || id::text)
);

comment on column public.savings_goals.target_amount is 'Integer centavos.';
comment on column public.savings_goals.cover_path is 'Object path in the private goal-covers bucket.';

create index savings_goals_owner_idx on public.savings_goals (owner_id, created_at desc);

alter table public.savings_goals enable row level security;
revoke all on public.savings_goals from anon, authenticated;
grant select, delete on public.savings_goals to authenticated;
grant insert (id, name, target_amount, target_date, description, category, icon)
  on public.savings_goals to authenticated;
grant update (name, target_amount, target_date, description, category, icon, cover_path, archived_at)
  on public.savings_goals to authenticated;

create policy "Users can view their own goals"
on public.savings_goals for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can create their own goals"
on public.savings_goals for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can update their own goals"
on public.savings_goals for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

-- The entries' foreign key refuses this for any goal that has history.
create policy "Users can delete their own goals"
on public.savings_goals for delete to authenticated
using ((select auth.uid()) = owner_id);

create trigger savings_goals_set_updated_at
before update on public.savings_goals
for each row execute function public.set_updated_at();

create trigger savings_goals_log_change
after update or delete on public.savings_goals
for each row execute function public.log_financial_change();

-- ----------------------------------------------------- savings_goal_entries

-- Append-only. There is no update or delete grant, so a mistake is cancelled by a second row.
create table public.savings_goal_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null,
  type text not null check (type in ('deposit', 'withdrawal')),
  amount bigint not null check (amount between 1 and 100000000000),
  entry_date date not null,
  note text not null default '' check (char_length(note) <= 300),
  reverses_id uuid unique,
  corrects_id uuid unique,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, goal_id),
  foreign key (goal_id, owner_id) references public.savings_goals (id, owner_id),
  foreign key (reverses_id, goal_id) references public.savings_goal_entries (id, goal_id),
  foreign key (corrects_id, goal_id) references public.savings_goal_entries (id, goal_id),
  check (reverses_id is null or corrects_id is null)
);

comment on column public.savings_goal_entries.amount is 'Integer centavos, always positive. type carries the direction.';
comment on column public.savings_goal_entries.reverses_id is 'Set on the row that cancels an earlier entry.';
comment on column public.savings_goal_entries.corrects_id is 'Set on the row that replaces a cancelled entry.';

create index savings_goal_entries_goal_idx on public.savings_goal_entries (goal_id, entry_date desc, created_at desc);
create index savings_goal_entries_owner_idx on public.savings_goal_entries (owner_id, entry_date desc, created_at desc);

alter table public.savings_goal_entries enable row level security;
revoke all on public.savings_goal_entries from anon, authenticated;
grant select on public.savings_goal_entries to authenticated;
grant insert (id, goal_id, type, amount, entry_date, note, reverses_id, corrects_id)
  on public.savings_goal_entries to authenticated;

create policy "Users can view their own goal entries"
on public.savings_goal_entries for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can add entries to their own goals"
on public.savings_goal_entries for insert to authenticated
with check ((select auth.uid()) = owner_id);

create function public.prepare_goal_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  goal public.savings_goals;
  original public.savings_goal_entries;
begin
  -- Entries for one goal wait here for each other, so no two can spend the same balance.
  -- "no key update" still allows the foreign key checks of a waiting insert, which avoids deadlocks.
  select * into goal from public.savings_goals where id = new.goal_id for no key update;
  if not found then
    raise exception 'goal_not_found';
  elsif goal.archived_at is not null then
    raise exception 'goal_archived';
  end if;

  if new.reverses_id is not null then
    select * into original from public.savings_goal_entries where id = new.reverses_id;
    if not found or original.reverses_id is not null then
      raise exception 'entry_not_reversible';
    end if;
    -- A reversal always mirrors its original, whatever the caller sent.
    new.type := case original.type when 'deposit' then 'withdrawal' else 'deposit' end;
    new.amount := original.amount;
    new.entry_date := public.today_in_manila();
  elsif new.entry_date > public.today_in_manila() then
    raise exception 'future_date';
  end if;
  return new;
end;
$$;

-- Runs once the whole statement is in, so a reversal and its replacement are judged together.
create function public.check_goal_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  balance bigint;
begin
  if new.corrects_id is not null
    and not exists (select from public.savings_goal_entries where reverses_id = new.corrects_id) then
    raise exception 'correction_without_reversal';
  end if;

  select sum(case type when 'deposit' then amount else -amount end) into balance
  from public.savings_goal_entries
  where goal_id = new.goal_id;
  if balance < 0 then
    raise exception 'insufficient_goal_balance' using detail = -balance;
  end if;
  return null;
end;
$$;

revoke execute on function public.prepare_goal_entry() from public, anon, authenticated;
revoke execute on function public.check_goal_entry() from public, anon, authenticated;

create trigger savings_goal_entries_prepare
before insert on public.savings_goal_entries
for each row execute function public.prepare_goal_entry();

create trigger savings_goal_entries_check
after insert on public.savings_goal_entries
for each row execute function public.check_goal_entry();

-- ------------------------------------------------------- atomic operations
-- These run with the caller's own rights, so the policies and triggers above still apply.
-- The caller supplies the new row's id. Sending the same form twice then collides instead of saving twice.

create function public.create_savings_goal(
  goal_id uuid,
  name text,
  target_amount bigint,
  category text,
  icon text,
  target_date date default null,
  description text default '',
  initial_amount bigint default null
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.savings_goals (id, name, target_amount, target_date, description, category, icon)
  values (
    create_savings_goal.goal_id, create_savings_goal.name, create_savings_goal.target_amount,
    create_savings_goal.target_date, create_savings_goal.description,
    create_savings_goal.category, create_savings_goal.icon
  );
  if initial_amount is not null then
    insert into public.savings_goal_entries (goal_id, type, amount, entry_date, note)
    values (create_savings_goal.goal_id, 'deposit', initial_amount, public.today_in_manila(), 'Starting amount');
  end if;
end;
$$;

create function public.correct_goal_entry(
  entry_id uuid,
  replacement_id uuid,
  type text,
  amount bigint,
  entry_date date,
  note text default ''
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if exists (select from public.savings_goal_entries where id = replacement_id) then
    return; -- The same correction, sent again.
  end if;

  insert into public.savings_goal_entries (id, goal_id, type, amount, entry_date, note, reverses_id, corrects_id)
  select gen_random_uuid(), e.goal_id, e.type, e.amount, e.entry_date, '', e.id, null
  from public.savings_goal_entries e where e.id = entry_id
  union all
  select replacement_id, e.goal_id, correct_goal_entry.type, correct_goal_entry.amount,
    correct_goal_entry.entry_date, correct_goal_entry.note, null, e.id
  from public.savings_goal_entries e where e.id = entry_id;

  if not found then
    raise exception 'entry_not_found';
  end if;
end;
$$;

revoke execute on function public.create_savings_goal(uuid, text, bigint, text, text, date, text, bigint) from public, anon;
revoke execute on function public.correct_goal_entry(uuid, uuid, text, bigint, date, text) from public, anon;

-- ------------------------------------------------------------------- views
-- security_invoker makes the tables' policies apply to whoever reads the view.

create view public.savings_goal_summaries
with (security_invoker = true)
as
select
  g.id, g.name, g.target_amount, g.target_date, g.description, g.category, g.icon, g.cover_path,
  g.archived_at, g.created_at,
  ledger.balance,
  greatest(g.target_amount - ledger.balance, 0) as remaining,
  least(ledger.balance * 100 / g.target_amount, 100)::int as progress,
  case
    when g.archived_at is not null then 'archived'
    when ledger.balance >= g.target_amount then 'completed'
    else 'active'
  end as status,
  ledger.entry_count
from public.savings_goals g
cross join lateral (
  select
    coalesce(sum(case e.type when 'deposit' then e.amount else -e.amount end), 0)::bigint as balance,
    count(*)::int as entry_count
  from public.savings_goal_entries e
  where e.goal_id = g.id
) ledger;

-- One line per entry a person made. A reversal shows up as the status of the entry it cancels.
create view public.savings_goal_history
with (security_invoker = true)
as
select
  e.id, e.goal_id, g.name as goal_name, g.archived_at is not null as goal_archived,
  e.type, e.amount, e.entry_date, e.note, e.created_at, e.corrects_id,
  case
    when reversal.id is null then 'recorded'
    when replacement.id is null then 'reversed'
    else 'corrected'
  end as status,
  reversal.created_at as cancelled_at
from public.savings_goal_entries e
join public.savings_goals g on g.id = e.goal_id
left join public.savings_goal_entries reversal on reversal.reverses_id = e.id
left join public.savings_goal_entries replacement on replacement.corrects_id = e.id
where e.reverses_id is null;

revoke all on public.savings_goal_summaries, public.savings_goal_history from anon, authenticated;
grant select on public.savings_goal_summaries, public.savings_goal_history to authenticated;

-- ------------------------------------------------------------ cover images

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('goal-covers', 'goal-covers', false, 1048576, array['image/jpeg']);

-- One image per goal, at <owner id>/<goal id>. Uploads need the goal to exist. Clean-up after a delete doesn't.
create policy "Users can manage their own goal covers"
on storage.objects for all to authenticated
using (bucket_id = 'goal-covers' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (
  bucket_id = 'goal-covers'
  and exists (
    select from public.savings_goals g
    where g.owner_id = (select auth.uid()) and objects.name = g.owner_id::text || '/' || g.id::text
  )
);
