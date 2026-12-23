-- My Pockets: virtual envelopes for money someone already has. They are bookkeeping, not bank accounts.
--
-- A pocket's balance is never stored. It is
--     money moved in - money moved out + income linked to it - expenses linked to it.
-- Spending from a pocket is the transaction itself with a pocket_id, so nothing is recorded twice.

-- ------------------------------------------------------------ money_pockets

create table public.money_pockets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  color text not null check (color in ('black', 'graphite', 'gray', 'silver', 'white')),
  icon text not null check (icon ~ '^[a-z0-9-]{1,30}$'),
  target_amount bigint check (target_amount between 1 and 100000000000),
  allow_overspend boolean not null default false,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id)
);

comment on column public.money_pockets.target_amount is 'Integer centavos. Optional.';
comment on column public.money_pockets.allow_overspend is 'Lets linked expenses take the pocket below zero.';

create index money_pockets_owner_idx on public.money_pockets (owner_id, created_at desc);

alter table public.money_pockets enable row level security;
revoke all on public.money_pockets from anon, authenticated;
grant select, delete on public.money_pockets to authenticated;
grant insert (id, name, description, color, icon, target_amount, allow_overspend)
  on public.money_pockets to authenticated;
grant update (name, description, color, icon, target_amount, allow_overspend, archived_at)
  on public.money_pockets to authenticated;

create policy "Users can view their own pockets"
on public.money_pockets for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can create their own pockets"
on public.money_pockets for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can update their own pockets"
on public.money_pockets for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

-- The foreign keys below refuse to delete a pocket that has any history.
create policy "Users can delete their own pockets"
on public.money_pockets for delete to authenticated
using ((select auth.uid()) = owner_id);

create trigger money_pockets_set_updated_at
before update on public.money_pockets
for each row execute function public.set_updated_at();

create trigger money_pockets_log_change
after update or delete on public.money_pockets
for each row execute function public.log_financial_change();

-- ----------------------------------------------------------- pocket_entries
-- Append-only. One row per movement, so a transfer can't be half done:
--   nothing -> pocket  money set aside
--   pocket -> nothing  money taken back out
--   pocket -> pocket   a transfer

create table public.pocket_entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  from_pocket_id uuid,
  to_pocket_id uuid,
  amount bigint not null check (amount between 1 and 100000000000),
  entry_date date not null,
  note text not null default '' check (char_length(note) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  -- Also refuses a row with neither.
  constraint pocket_entries_two_ends check (from_pocket_id is distinct from to_pocket_id),
  foreign key (from_pocket_id, owner_id) references public.money_pockets (id, owner_id),
  foreign key (to_pocket_id, owner_id) references public.money_pockets (id, owner_id)
);

comment on column public.pocket_entries.amount is 'Integer centavos, always positive.';

create index pocket_entries_from_idx on public.pocket_entries (from_pocket_id, owner_id);
create index pocket_entries_to_idx on public.pocket_entries (to_pocket_id, owner_id);
create index pocket_entries_owner_idx on public.pocket_entries (owner_id, entry_date desc);

alter table public.pocket_entries enable row level security;
revoke all on public.pocket_entries from anon, authenticated;
grant select on public.pocket_entries to authenticated;
grant insert (id, from_pocket_id, to_pocket_id, amount, entry_date, note) on public.pocket_entries to authenticated;

create policy "Users can view their own pocket entries"
on public.pocket_entries for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can add their own pocket entries"
on public.pocket_entries for insert to authenticated
with check ((select auth.uid()) = owner_id);

-- --------------------------------------------------- linking transactions

alter table public.financial_transactions
  add column pocket_id uuid,
  add foreign key (pocket_id, owner_id) references public.money_pockets (id, owner_id);

create index financial_transactions_pocket_idx on public.financial_transactions (pocket_id, owner_id);

grant insert (pocket_id), update (pocket_id) on public.financial_transactions to authenticated;

-- ------------------------------------------------------------------- views

create view public.money_pocket_summaries
with (security_invoker = true)
as
select
  p.id, p.name, p.description, p.color, p.icon, p.target_amount, p.allow_overspend, p.archived_at, p.created_at,
  -- Money put in and not taken back out. Balance is this less what was spent.
  (moved.total + linked.income)::bigint as allocated,
  linked.expenses::bigint as spent,
  (moved.total + linked.income - linked.expenses)::bigint as balance,
  moved.entries + linked.transactions > 0 as has_history
from public.money_pockets p
cross join lateral (
  select
    coalesce(sum(case when e.to_pocket_id = p.id then e.amount else -e.amount end), 0) as total,
    count(*) as entries
  from public.pocket_entries e
  where e.to_pocket_id = p.id or e.from_pocket_id = p.id
) moved
cross join lateral (
  select
    coalesce(sum(t.amount) filter (where t.type = 'income' and t.voided_at is null), 0) as income,
    coalesce(sum(t.amount) filter (where t.type = 'expense' and t.voided_at is null), 0) as expenses,
    count(*) as transactions
  from public.financial_transactions t
  where t.pocket_id = p.id
) linked;

-- Everything that happened to a pocket, signed from that pocket's side. A transfer shows once in each.
create view public.pocket_activity
with (security_invoker = true)
as
select
  e.id, side.pocket_id, side.amount, e.entry_date as day, e.note, e.created_at,
  case when other.id is not null then 'transfer' when side.amount > 0 then 'added' else 'taken_out' end as kind,
  other.id as other_pocket_id, other.name as other_pocket_name,
  null::text as title, null::text as category_name, null::text as category_icon, null::timestamptz as voided_at
from public.pocket_entries e
cross join lateral (
  values (e.to_pocket_id, e.from_pocket_id, e.amount), (e.from_pocket_id, e.to_pocket_id, -e.amount)
) as side (pocket_id, other_id, amount)
left join public.money_pockets other on other.id = side.other_id
where side.pocket_id is not null
union all
select
  t.id, t.pocket_id, case t.type when 'income' then t.amount else -t.amount end, t.occurred_on, t.notes, t.created_at,
  t.type, null, null, t.title, c.name, c.icon, t.voided_at
from public.financial_transactions t
join public.transaction_categories c on c.id = t.category_id
where t.pocket_id is not null;

revoke all on public.money_pocket_summaries, public.pocket_activity from anon, authenticated;
grant select on public.money_pocket_summaries, public.pocket_activity to authenticated;

-- ----------------------------------------------------------- balance rules
-- Everything that moves a pocket's balance locks the pocket first, in id order, and checks the balance
-- after the write. Two people spending the same money, or one form sent twice, then wait for each other.

create function public.prepare_pocket_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pocket record;
  found_pockets int := 0;
begin
  if new.entry_date > public.today_in_manila() then
    raise exception 'future_date';
  end if;
  for pocket in
    select p.archived_at from public.money_pockets p
    where p.id in (new.from_pocket_id, new.to_pocket_id) and p.owner_id = new.owner_id
    order by p.id
    for no key update
  loop
    found_pockets := found_pockets + 1;
    if pocket.archived_at is not null then
      raise exception 'pocket_archived';
    end if;
  end loop;
  -- nullif leaves a transfer to the same pocket for the check constraint to refuse.
  if found_pockets < num_nonnulls(new.from_pocket_id, nullif(new.to_pocket_id, new.from_pocket_id)) then
    raise exception 'pocket_not_found';
  end if;
  return new;
end;
$$;

-- Money that isn't in a pocket can't be moved out of it, whatever its overspending setting.
create function public.check_pocket_entry()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  remaining bigint;
begin
  select s.balance into remaining from public.money_pocket_summaries s where s.id = new.from_pocket_id;
  if remaining < 0 then
    raise exception 'insufficient_pocket_balance' using detail = -remaining;
  end if;
  return null;
end;
$$;

-- As before, plus the pocket: it must be the owner's, and open when a transaction is first linked to it.
create or replace function public.prepare_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pocket public.money_pockets;
begin
  if tg_op = 'UPDATE' and old.voided_at is not null then
    raise exception 'transaction_voided';
  end if;

  perform from public.money_pockets p
  where p.id in (old.pocket_id, new.pocket_id)
  order by p.id
  for no key update;

  if tg_op = 'UPDATE' and new.voided_at is not null then
    -- Voiding changes nothing else, and happens now whatever time was sent.
    new := old;
    new.voided_at := now();
    return new;
  end if;

  if new.occurred_on > public.today_in_manila() then
    raise exception 'future_date';
  end if;
  if new.pocket_id is not null and new.pocket_id is distinct from old.pocket_id then
    select * into pocket from public.money_pockets p where p.id = new.pocket_id and p.owner_id = new.owner_id;
    if not found then
      raise exception 'pocket_not_found';
    elsif pocket.archived_at is not null then
      raise exception 'pocket_archived';
    end if;
  end if;
  return new;
end;
$$;

-- Refuses a change that takes money out of a pocket and leaves it below zero.
-- A change that takes nothing out always passes, so a pocket already below zero can still be tidied up.
create function public.check_transaction_pocket()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  pocket record;
  before_amount bigint;
  after_amount bigint;
begin
  for pocket in
    select s.id, s.balance from public.money_pocket_summaries s
    where s.id in (old.pocket_id, new.pocket_id) and s.balance < 0 and not s.allow_overspend
  loop
    before_amount := case
      when old.pocket_id is distinct from pocket.id or old.voided_at is not null then 0
      when old.type = 'income' then old.amount
      else -old.amount
    end;
    after_amount := case
      when new.pocket_id is distinct from pocket.id or new.voided_at is not null then 0
      when new.type = 'income' then new.amount
      else -new.amount
    end;
    if after_amount < before_amount then
      raise exception 'insufficient_pocket_balance' using detail = -pocket.balance;
    end if;
  end loop;
  return null;
end;
$$;

revoke execute on function public.prepare_pocket_entry() from public, anon, authenticated;
revoke execute on function public.check_pocket_entry() from public, anon, authenticated;
revoke execute on function public.check_transaction_pocket() from public, anon, authenticated;

create trigger pocket_entries_prepare
before insert on public.pocket_entries
for each row execute function public.prepare_pocket_entry();

create trigger pocket_entries_check
after insert on public.pocket_entries
for each row execute function public.check_pocket_entry();

create trigger financial_transactions_check_pocket
after insert or update on public.financial_transactions
for each row execute function public.check_transaction_pocket();

-- ------------------------------------------------------- atomic operations
-- These run with the caller's own rights, so the policies and triggers above still apply.

create function public.create_money_pocket(
  pocket_id uuid,
  name text,
  color text,
  icon text,
  description text default '',
  target_amount bigint default null,
  allow_overspend boolean default false,
  initial_amount bigint default null
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.money_pockets (id, name, description, color, icon, target_amount, allow_overspend)
  values (
    create_money_pocket.pocket_id, create_money_pocket.name, create_money_pocket.description,
    create_money_pocket.color, create_money_pocket.icon, create_money_pocket.target_amount,
    create_money_pocket.allow_overspend
  );
  if initial_amount is not null then
    insert into public.pocket_entries (to_pocket_id, amount, entry_date, note)
    values (create_money_pocket.pocket_id, initial_amount, public.today_in_manila(), 'Starting amount');
  end if;
end;
$$;

-- Where the money is. Archived goals and pockets leave the picture until they are restored.
-- "unassigned" can go below zero when more was set aside than was recorded as income.
create function public.money_position()
returns table (income bigint, expenses bigint, in_goals bigint, in_pockets bigint, unassigned bigint)
language sql
stable
set search_path = ''
as $$
  select t.income, t.expenses, g.total, p.total, t.income - t.expenses - g.total - p.total
  from public.transaction_totals() t
  cross join (
    select coalesce(sum(balance), 0)::bigint as total from public.savings_goal_summaries where archived_at is null
  ) g
  cross join (
    select coalesce(sum(balance), 0)::bigint as total from public.money_pocket_summaries where archived_at is null
  ) p;
$$;

revoke execute on function public.create_money_pocket(uuid, text, text, text, text, bigint, boolean, bigint) from public, anon;
revoke execute on function public.money_position() from public, anon;
