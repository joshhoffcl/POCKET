-- Savings goals that a whole space contributes to. The ledger works like the personal one:
-- append-only, balances added up from it, and every mistake cancelled by a second row.

create table public.shared_savings_goals (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.shared_spaces (id),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  target_amount bigint not null check (target_amount between 1 and 100000000000),
  target_date date,
  description text not null default '' check (char_length(description) <= 500),
  category text not null
    check (category in ('emergency', 'travel', 'home', 'education', 'gadgets', 'health', 'family', 'other')),
  icon text not null check (icon ~ '^[a-z0-9-]{1,30}$'),
  cover_path text,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, space_id),
  constraint shared_savings_goals_cover_path_check check (cover_path = space_id::text || '/' || id::text)
);

comment on column public.shared_savings_goals.target_amount is 'Integer hundredths of the space''s currency.';
comment on column public.shared_savings_goals.cover_path is 'Object path in the private space-covers bucket.';

create index shared_savings_goals_space_idx on public.shared_savings_goals (space_id, created_at desc);
create index shared_savings_goals_created_by_idx on public.shared_savings_goals (created_by);

create table public.shared_savings_goal_entries (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  goal_id uuid not null,
  contributor_id uuid default auth.uid(),
  type text not null check (type in ('deposit', 'withdrawal')),
  amount bigint not null check (amount between 1 and 100000000000),
  entry_date date not null,
  note text not null default '' check (char_length(note) <= 300),
  reverses_id uuid unique,
  corrects_id uuid unique,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (id, goal_id),
  -- The database refuses an entry whose goal or contributor belongs to another space.
  foreign key (goal_id, space_id) references public.shared_savings_goals (id, space_id),
  foreign key (space_id, contributor_id) references public.shared_space_members (space_id, user_id)
    on delete set null (contributor_id),
  foreign key (reverses_id, goal_id) references public.shared_savings_goal_entries (id, goal_id),
  foreign key (corrects_id, goal_id) references public.shared_savings_goal_entries (id, goal_id),
  check (reverses_id is null or corrects_id is null)
);

comment on column public.shared_savings_goal_entries.contributor_id is
  'Whose contribution it is. An admin who corrects someone else''s entry is only its created_by.';

create index shared_savings_goal_entries_goal_idx
  on public.shared_savings_goal_entries (goal_id, entry_date desc, created_at desc);
create index shared_savings_goal_entries_contributor_idx
  on public.shared_savings_goal_entries (space_id, contributor_id);
create index shared_savings_goal_entries_created_by_idx on public.shared_savings_goal_entries (created_by);

-- ------------------------------------------------------------- row security

alter table public.shared_savings_goals enable row level security;
alter table public.shared_savings_goal_entries enable row level security;
revoke all on public.shared_savings_goals, public.shared_savings_goal_entries from anon, authenticated;
grant select on public.shared_savings_goals, public.shared_savings_goal_entries to authenticated;
grant insert (id, space_id, name, target_amount, target_date, description, category, icon)
  on public.shared_savings_goals to authenticated;
grant update (name, target_amount, target_date, description, category, icon, cover_path, archived_at)
  on public.shared_savings_goals to authenticated;
-- No contributor_id, created_by, update or delete.
grant insert (id, space_id, goal_id, type, amount, entry_date, note, reverses_id, corrects_id)
  on public.shared_savings_goal_entries to authenticated;

create policy "Members can view shared goals"
on public.shared_savings_goals for select to authenticated
using (space_id in (select private.my_space_ids()));

create policy "Owners and admins can create shared goals"
on public.shared_savings_goals for insert to authenticated
with check (space_id in (select private.my_space_ids('admin')) and created_by = (select auth.uid()));

create policy "Owners and admins can update shared goals"
on public.shared_savings_goals for update to authenticated
using (space_id in (select private.my_space_ids('admin')))
with check (space_id in (select private.my_space_ids('admin')));

create policy "Members can view shared goal entries"
on public.shared_savings_goal_entries for select to authenticated
using (space_id in (select private.my_space_ids()));

-- Whose entry may be reversed or corrected is checked by the trigger below, which can see the original.
create policy "Members, admins and owners can add shared goal entries"
on public.shared_savings_goal_entries for insert to authenticated
with check (space_id in (select private.my_space_ids('member')) and created_by = (select auth.uid()));

-- ---------------------------------------------------------------- triggers

create function private.goal_balance(goal uuid)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(case type when 'deposit' then amount else -amount end), 0)::bigint
  from public.shared_savings_goal_entries where goal_id = goal;
$$;

create function private.log_shared_goal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes jsonb;
  balance bigint;
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(
      new.space_id, 'goal_created', format('created the savings goal “%s”', new.name), new.id, amount => new.target_amount
    );
    return null;
  end if;

  if old.archived_at is distinct from new.archived_at then
    if new.archived_at is null then
      perform private.log_activity(new.space_id, 'goal_restored', format('restored the savings goal “%s”', new.name), new.id);
    else
      perform private.log_activity(new.space_id, 'goal_archived', format('archived the savings goal “%s”', new.name), new.id);
    end if;
  end if;

  changes := private.changed_columns(
    to_jsonb(old), to_jsonb(new),
    array['name', 'target_amount', 'target_date', 'description', 'category', 'icon', 'cover_path']
  );
  if changes is not null then
    perform private.log_activity(
      new.space_id, 'goal_updated', format('updated the savings goal “%s”', new.name), new.id, changes => changes
    );
  end if;
  -- Lowering the target can complete a goal as well.
  if new.target_amount < old.target_amount then
    balance := private.goal_balance(new.id);
    if balance >= new.target_amount and balance < old.target_amount then
      perform private.log_activity(
        new.space_id, 'goal_completed', format('completed the savings goal “%s”', new.name), new.id, amount => balance
      );
    end if;
  end if;
  return null;
end;
$$;

-- Security definer because locking the goal takes update rights on it, which members don't have.
create function private.prepare_shared_goal_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  goal public.shared_savings_goals;
  original public.shared_savings_goal_entries;
begin
  if new.space_id not in (select private.my_space_ids('member')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Entries for one goal wait here for each other, so no two can spend the same balance.
  select * into goal from public.shared_savings_goals
  where id = new.goal_id and space_id = new.space_id for no key update;
  if not found then
    raise exception 'goal_not_found';
  elsif goal.archived_at is not null then
    raise exception 'goal_archived';
  end if;

  if new.reverses_id is not null or new.corrects_id is not null then
    select * into original from public.shared_savings_goal_entries
    where id = coalesce(new.reverses_id, new.corrects_id) and goal_id = new.goal_id;
    if not found or original.reverses_id is not null then
      raise exception 'entry_not_reversible';
    elsif original.contributor_id is distinct from auth.uid()
      and new.space_id not in (select private.my_space_ids('admin')) then
      raise exception 'not_your_entry';
    end if;
    -- It stays the original person's contribution, whoever fixes it.
    new.contributor_id := original.contributor_id;
  end if;

  if new.reverses_id is not null then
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
create function private.finish_shared_goal_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  goal public.shared_savings_goals;
  original public.shared_savings_goal_entries;
  balance bigint := private.goal_balance(new.goal_id);
  before bigint := balance - case new.type when 'deposit' then new.amount else -new.amount end;
  whose text;
begin
  if balance < 0 then
    raise exception 'insufficient_goal_balance' using detail = -balance;
  end if;
  select * into goal from public.shared_savings_goals where id = new.goal_id;

  if new.reverses_id is not null and exists (
    select from public.shared_savings_goal_entries where corrects_id = new.reverses_id
  ) then
    return null; -- Half of a correction. The other half reports it.
  elsif coalesce(new.reverses_id, new.corrects_id) is not null then
    select * into original from public.shared_savings_goal_entries where id = coalesce(new.reverses_id, new.corrects_id);
    whose := case when original.contributor_id = auth.uid() then 'their' else private.display_name(original.contributor_id) || '’s' end;
  end if;

  if new.reverses_id is not null then
    perform private.log_activity(
      new.space_id, 'contribution_reversed', format('reversed %s %s in “%s”', whose, original.type, goal.name),
      goal.id, original.contributor_id, new.amount
    );
  elsif new.corrects_id is not null then
    if not exists (select from public.shared_savings_goal_entries where reverses_id = new.corrects_id) then
      raise exception 'correction_without_reversal';
    end if;
    before := before + case original.type when 'deposit' then original.amount else -original.amount end;
    perform private.log_activity(
      new.space_id, 'contribution_corrected', format('corrected %s %s in “%s”', whose, original.type, goal.name),
      goal.id, original.contributor_id, new.amount,
      private.changed_columns(to_jsonb(original), to_jsonb(new), array['type', 'amount', 'entry_date', 'note'])
    );
  else
    perform private.log_activity(
      new.space_id, 'contribution_recorded',
      format(case new.type when 'deposit' then 'added to “%s”' else 'withdrew from “%s”' end, goal.name),
      goal.id, amount => new.amount
    );
  end if;

  if balance >= goal.target_amount and before < goal.target_amount then
    perform private.log_activity(
      new.space_id, 'goal_completed', format('completed the savings goal “%s”', goal.name), goal.id, amount => balance
    );
  end if;
  return null;
end;
$$;

revoke execute on function private.goal_balance(uuid) from public;
revoke execute on function private.log_shared_goal() from public;
revoke execute on function private.prepare_shared_goal_entry() from public;
revoke execute on function private.finish_shared_goal_entry() from public;

create trigger shared_savings_goals_refuse_if_space_archived
before insert or update of name, target_amount, target_date, description, category, icon, cover_path, archived_at
on public.shared_savings_goals
for each row execute function private.refuse_if_space_archived();

create trigger shared_savings_goals_set_updated_at
before update on public.shared_savings_goals
for each row execute function public.set_updated_at();

create trigger shared_savings_goals_log
after insert or update on public.shared_savings_goals
for each row execute function private.log_shared_goal();

create trigger shared_savings_goal_entries_prepare
before insert on public.shared_savings_goal_entries
for each row execute function private.prepare_shared_goal_entry();

create trigger shared_savings_goal_entries_refuse_if_space_archived
before insert on public.shared_savings_goal_entries
for each row execute function private.refuse_if_space_archived();

create trigger shared_savings_goal_entries_finish
after insert on public.shared_savings_goal_entries
for each row execute function private.finish_shared_goal_entry();

-- Reverses an entry and records its replacement in one step, with the caller's own rights.
-- The caller supplies the new row's id, so sending the same form twice collides instead of saving twice.
create function public.correct_shared_goal_entry(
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
  if exists (select from public.shared_savings_goal_entries where id = replacement_id) then
    return;
  end if;
  insert into public.shared_savings_goal_entries
    (id, space_id, goal_id, type, amount, entry_date, note, reverses_id, corrects_id)
  select gen_random_uuid(), e.space_id, e.goal_id, e.type, e.amount, e.entry_date, '', e.id, null
  from public.shared_savings_goal_entries e where e.id = entry_id
  union all
  select replacement_id, e.space_id, e.goal_id, correct_shared_goal_entry.type, correct_shared_goal_entry.amount,
    correct_shared_goal_entry.entry_date, correct_shared_goal_entry.note, null, e.id
  from public.shared_savings_goal_entries e where e.id = entry_id;
  if not found then
    raise exception 'entry_not_found';
  end if;
end;
$$;

revoke execute on function public.correct_shared_goal_entry(uuid, uuid, text, bigint, date, text) from public, anon;

-- ------------------------------------------------------------------- views

create view public.shared_goal_summaries
with (security_invoker = true)
as
select
  g.id, g.space_id, g.name, g.target_amount, g.target_date, g.description, g.category, g.icon, g.cover_path,
  g.archived_at, g.created_at, g.created_by,
  ledger.balance,
  greatest(g.target_amount - ledger.balance, 0) as remaining,
  least(ledger.balance * 100 / g.target_amount, 100)::int as progress,
  case
    when g.archived_at is not null then 'archived'
    when ledger.balance >= g.target_amount then 'completed'
    else 'active'
  end as status,
  ledger.entry_count
from public.shared_savings_goals g
cross join lateral (
  select
    coalesce(sum(case e.type when 'deposit' then e.amount else -e.amount end), 0)::bigint as balance,
    count(*)::int as entry_count
  from public.shared_savings_goal_entries e
  where e.goal_id = g.id
) ledger;

-- What each person has in a goal: deposits less withdrawals. Reversed entries cancel out.
create view public.shared_goal_contributions
with (security_invoker = true)
as
select
  goal_id, space_id, contributor_id,
  sum(case type when 'deposit' then amount else -amount end)::bigint as amount
from public.shared_savings_goal_entries
group by goal_id, space_id, contributor_id;

-- One line per entry a person made. A reversal shows up as the status of the entry it cancels.
create view public.shared_goal_history
with (security_invoker = true)
as
select
  e.id, e.space_id, e.goal_id, g.name as goal_name, g.archived_at is not null as goal_archived,
  e.contributor_id, e.type, e.amount, e.entry_date, e.note, e.created_at, e.created_by, e.corrects_id,
  case
    when reversal.id is null then 'recorded'
    when replacement.id is null then 'reversed'
    else 'corrected'
  end as status,
  reversal.created_at as cancelled_at
from public.shared_savings_goal_entries e
join public.shared_savings_goals g on g.id = e.goal_id
left join public.shared_savings_goal_entries reversal on reversal.reverses_id = e.id
left join public.shared_savings_goal_entries replacement on replacement.corrects_id = e.id
where e.reverses_id is null;

-- New at the end: what the space has saved in goals that aren't archived.
create or replace view public.shared_space_summaries
with (security_invoker = true)
as
select
  s.id, s.name, s.type, s.description, s.currency, s.cover_path, s.archived_at, s.created_at,
  me.role as my_role,
  (
    select count(*) from public.shared_space_members m where m.space_id = s.id and m.status = 'active'
  )::int as member_count,
  goals.saved,
  goals.active_goals
from public.shared_spaces s
join public.shared_space_members me on me.space_id = s.id and me.user_id = (select auth.uid())
cross join lateral (
  select
    coalesce(sum(g.balance), 0)::bigint as saved,
    count(*) filter (where g.status = 'active')::int as active_goals
  from public.shared_goal_summaries g
  where g.space_id = s.id and g.status <> 'archived'
) goals;

revoke all on public.shared_goal_summaries, public.shared_goal_contributions, public.shared_goal_history
  from anon, authenticated;
grant select on public.shared_goal_summaries, public.shared_goal_contributions, public.shared_goal_history
  to authenticated;

-- ------------------------------------------------------------------ images

-- A goal's image is at <space id>/<goal id>. Members can already view everything under <space id>.
create policy "Owners and admins can manage goal covers"
on storage.objects for all to authenticated
using (
  bucket_id = 'space-covers'
  and name in (
    select g.space_id::text || '/' || g.id::text from public.shared_savings_goals g
    where g.space_id in (select private.my_space_ids('admin'))
  )
)
with check (
  bucket_id = 'space-covers'
  and name in (
    select g.space_id::text || '/' || g.id::text from public.shared_savings_goals g
    where g.space_id in (select private.my_space_ids('admin'))
  )
);
