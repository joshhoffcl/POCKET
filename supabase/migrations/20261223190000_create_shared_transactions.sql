-- Income and expenses of a whole space, how an expense is split, and who has paid whom back.
--
-- A split is stored on the transaction as the people and their weights. The database works out each share
-- from that, so shares always add up to the expense and nobody can write one directly.
-- A settlement is a note that someone paid the payer back. It moves no money, and counts toward no total.

create table public.shared_transactions (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.shared_spaces (id),
  type text not null check (type in ('income', 'expense')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  amount bigint not null check (amount between 1 and 100000000000),
  category_id uuid not null,
  occurred_on date not null,
  paid_by uuid,
  description text not null default '' check (char_length(description) <= 500),
  notes text not null default '' check (char_length(notes) <= 500),
  split_method text check (split_method in ('equal', 'exact', 'percentage', 'shares')),
  split_member_ids uuid[],
  split_weights bigint[],
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  voided_at timestamptz,
  voided_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, space_id),
  foreign key (category_id, type) references public.transaction_categories (id, type),
  foreign key (space_id, paid_by) references public.shared_space_members (space_id, user_id) on delete set null (paid_by),
  constraint shared_transactions_only_expenses_split check (split_method is null or type = 'expense')
);

comment on column public.shared_transactions.paid_by is 'Who paid an expense, or received an income.';
comment on column public.shared_transactions.split_weights is
  'One per split_member_ids: 1 each for equal, centavos for exact, hundredths of a percent for percentage, or shares.';

create index shared_transactions_space_idx on public.shared_transactions (space_id, occurred_on desc, created_at desc);
create index shared_transactions_spending_idx
  on public.shared_transactions (space_id, category_id, occurred_on) where type = 'expense' and voided_at is null;
create index shared_transactions_category_idx on public.shared_transactions (category_id, type);
create index shared_transactions_paid_by_idx on public.shared_transactions (space_id, paid_by);
create index shared_transactions_created_by_idx on public.shared_transactions (created_by);
create index shared_transactions_voided_by_idx on public.shared_transactions (voided_by);

create table public.shared_expense_splits (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  transaction_id uuid not null,
  member_id uuid,
  share bigint not null check (share >= 0),
  unique (transaction_id, member_id),
  foreign key (transaction_id, space_id) references public.shared_transactions (id, space_id),
  foreign key (space_id, member_id) references public.shared_space_members (space_id, user_id) on delete set null (member_id)
);

comment on table public.shared_expense_splits is 'Worked out from shared_transactions by a trigger. Read-only to everyone.';

create index shared_expense_splits_member_idx on public.shared_expense_splits (space_id, member_id);

create table public.shared_settlements (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null,
  transaction_id uuid not null,
  from_member uuid,
  to_member uuid,
  amount bigint not null check (amount between 1 and 100000000000),
  settled_on date not null,
  note text not null default '' check (char_length(note) <= 300),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  cancelled_at timestamptz,
  cancelled_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (transaction_id, space_id) references public.shared_transactions (id, space_id),
  foreign key (space_id, from_member) references public.shared_space_members (space_id, user_id) on delete set null (from_member),
  foreign key (space_id, to_member) references public.shared_space_members (space_id, user_id) on delete set null (to_member)
);

create index shared_settlements_transaction_idx on public.shared_settlements (transaction_id, created_at);
create index shared_settlements_from_idx on public.shared_settlements (space_id, from_member);
create index shared_settlements_to_idx on public.shared_settlements (space_id, to_member);
create index shared_settlements_created_by_idx on public.shared_settlements (created_by);
create index shared_settlements_cancelled_by_idx on public.shared_settlements (cancelled_by);

-- ------------------------------------------------------------- row security

alter table public.shared_transactions enable row level security;
alter table public.shared_expense_splits enable row level security;
alter table public.shared_settlements enable row level security;
revoke all on public.shared_transactions, public.shared_expense_splits, public.shared_settlements from anon, authenticated;
grant select on public.shared_transactions, public.shared_expense_splits, public.shared_settlements to authenticated;
grant insert (
  id, space_id, type, title, amount, category_id, occurred_on, paid_by, description, notes,
  split_method, split_member_ids, split_weights
) on public.shared_transactions to authenticated;
grant update (
  type, title, amount, category_id, occurred_on, paid_by, description, notes,
  split_method, split_member_ids, split_weights, voided_at
) on public.shared_transactions to authenticated;
-- No to_member: that is always whoever paid the expense.
grant insert (id, space_id, transaction_id, from_member, amount, settled_on, note) on public.shared_settlements to authenticated;
grant update (cancelled_at) on public.shared_settlements to authenticated;

create policy "Members can view shared transactions"
on public.shared_transactions for select to authenticated
using (space_id in (select private.my_space_ids()));

create policy "Members, admins and owners can record shared transactions"
on public.shared_transactions for insert to authenticated
with check (space_id in (select private.my_space_ids('member')) and created_by = (select auth.uid()));

create policy "People can update what they recorded, owners and admins anything"
on public.shared_transactions for update to authenticated
using (
  space_id in (select private.my_space_ids('admin'))
  or (created_by = (select auth.uid()) and space_id in (select private.my_space_ids('member')))
)
with check (
  space_id in (select private.my_space_ids('admin'))
  or (created_by = (select auth.uid()) and space_id in (select private.my_space_ids('member')))
);

create policy "Members can view expense splits"
on public.shared_expense_splits for select to authenticated
using (space_id in (select private.my_space_ids()));

create policy "Members can view settlements"
on public.shared_settlements for select to authenticated
using (space_id in (select private.my_space_ids()));

-- Which of them may settle a given share is checked by the trigger below, which can see the expense.
create policy "Members, admins and owners can record settlements"
on public.shared_settlements for insert to authenticated
with check (space_id in (select private.my_space_ids('member')) and created_by = (select auth.uid()));

create policy "The two people settling, owners and admins can cancel a settlement"
on public.shared_settlements for update to authenticated
using (
  space_id in (select private.my_space_ids('admin'))
  or ((select auth.uid()) in (from_member, to_member) and space_id in (select private.my_space_ids('member')))
)
with check (
  space_id in (select private.my_space_ids('admin'))
  or ((select auth.uid()) in (from_member, to_member) and space_id in (select private.my_space_ids('member')))
);

-- ------------------------------------------------------------- transactions

-- Divides an amount by weight, to the centavo. Everyone gets their share rounded down, then the centavos left
-- over go one each to the largest remainders, first come first. The app's preview uses the same rule.
create function private.split_shares(amount bigint, weights bigint[])
returns table (place int, share bigint)
language sql
immutable
set search_path = ''
as $$
  with parts as (
    select
      w.place::int as place,
      div(amount::numeric * w.weight, sum(w.weight) over ()) as whole,
      mod(amount::numeric * w.weight, sum(w.weight) over ()) as rest
    from unnest(weights) with ordinality as w (weight, place)
  )
  select
    parts.place,
    (whole + case when row_number() over (order by rest desc, parts.place) <= amount - sum(whole) over () then 1 else 0 end)::bigint
  from parts;
$$;

-- What the activity log compares. Names instead of ids, because the log must still make sense later.
create function private.transaction_facts(t public.shared_transactions)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'title', t.title, 'type', t.type, 'amount', t.amount, 'occurred_on', t.occurred_on,
    'category', (select name from public.transaction_categories where id = t.category_id),
    'paid_by', private.display_name(t.paid_by),
    'description', t.description, 'notes', t.notes,
    'split', case when t.split_method is not null then jsonb_build_object(
      'method', t.split_method,
      'shares', (
        select jsonb_agg(jsonb_build_object('name', private.display_name(t.split_member_ids[s.place]), 'share', s.share) order by s.place)
        from private.split_shares(t.amount, t.split_weights) s
      )
    ) end
  );
$$;

create function private.prepare_shared_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- Who can be named: people in the space now, and on an edit whoever was named already.
  known uuid[];
begin
  if tg_op = 'UPDATE' then
    if old.voided_at is not null then
      raise exception 'transaction_voided';
    elsif new.voided_at is not null then
      -- Voiding changes nothing else, and happens now whatever time was sent.
      new := old;
      new.voided_at := now();
      new.voided_by := auth.uid();
    end if;
  end if;

  if new.split_method is null then
    new.split_member_ids := null;
    new.split_weights := null;
  else
    if new.split_method = 'equal' then
      new.split_weights := array_fill(1::bigint, array[coalesce(cardinality(new.split_member_ids), 0)]);
    end if;
    if coalesce(array_ndims(new.split_member_ids), 0) <> 1
      or cardinality(new.split_member_ids) is distinct from cardinality(new.split_weights)
      or (select count(distinct id) from unnest(new.split_member_ids) id) <> cardinality(new.split_member_ids)
      or exists (select from unnest(new.split_weights) weight where weight is null or weight < 1)
    then
      raise exception 'split_invalid';
    elsif (new.split_method = 'exact' and (select sum(w) from unnest(new.split_weights) w) <> new.amount)
      or (new.split_method = 'percentage' and (select sum(w) from unnest(new.split_weights) w) <> 10000)
    then
      raise exception 'split_total';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if (new.type, new.amount, new.paid_by, new.split_method, new.split_member_ids, new.split_weights, new.voided_at)
      is distinct from (old.type, old.amount, old.paid_by, old.split_method, old.split_member_ids, old.split_weights, old.voided_at)
      and exists (select from public.shared_settlements where transaction_id = new.id and cancelled_at is null)
    then
      raise exception 'transaction_settled';
    elsif new.voided_at is not null then
      return new;
    end if;
    known := old.split_member_ids || old.paid_by;
  end if;

  known := known || array(select user_id from public.shared_space_members where space_id = new.space_id and status = 'active');
  if ((tg_op = 'INSERT' or new.paid_by is distinct from old.paid_by) and not coalesce(new.paid_by = any (known), false))
    or exists (select from unnest(new.split_member_ids) id where not coalesce(id = any (known), false))
  then
    raise exception 'member_not_found';
  end if;
  if new.occurred_on > public.today_in_manila() then
    raise exception 'future_date';
  end if;
  return new;
end;
$$;

create function private.finish_shared_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes jsonb;
begin
  if tg_op = 'INSERT'
    or (new.amount, new.split_member_ids, new.split_weights) is distinct from (old.amount, old.split_member_ids, old.split_weights)
  then
    delete from public.shared_expense_splits where transaction_id = new.id;
    insert into public.shared_expense_splits (space_id, transaction_id, member_id, share)
    select new.space_id, new.id, m.user_id, s.share
    from private.split_shares(new.amount, new.split_weights) s
    left join public.shared_space_members m on m.space_id = new.space_id and m.user_id = new.split_member_ids[s.place];
  end if;

  if tg_op = 'INSERT' then
    perform private.log_activity(
      new.space_id, 'transaction_created', format('added the %s “%s”', new.type, new.title), new.id, new.paid_by, new.amount
    );
    if new.split_method is not null then
      perform private.log_activity(
        new.space_id, 'split_recorded',
        format('split “%s” between %s', new.title,
          case cardinality(new.split_member_ids) when 1 then '1 person' else cardinality(new.split_member_ids) || ' people' end),
        new.id, amount => new.amount
      );
    end if;
  elsif new.voided_at is not null then
    perform private.log_activity(
      new.space_id, 'transaction_voided', format('voided the %s “%s”', new.type, new.title), new.id, amount => new.amount
    );
  else
    changes := private.changed_columns(
      private.transaction_facts(old), private.transaction_facts(new),
      array['title', 'type', 'amount', 'category', 'occurred_on', 'paid_by', 'description', 'notes', 'split']
    );
    if changes is not null then
      perform private.log_activity(
        new.space_id, 'transaction_updated', format('updated the %s “%s”', new.type, new.title), new.id, changes => changes
      );
    end if;
  end if;
  return null;
end;
$$;

-- ------------------------------------------------------------- settlements

create function private.prepare_shared_settlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  expense public.shared_transactions;
  owed bigint;
begin
  if new.space_id not in (select private.my_space_ids('member')) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- Settlements and edits of one expense wait here for each other, so no share can be settled twice.
  select * into expense from public.shared_transactions
  where id = new.transaction_id and space_id = new.space_id for no key update;
  if not found then
    raise exception 'transaction_not_found';
  elsif expense.voided_at is not null then
    raise exception 'transaction_voided';
  end if;

  select share into owed from public.shared_expense_splits
  where transaction_id = expense.id and member_id = new.from_member;
  if not found or new.from_member is not distinct from expense.paid_by then
    raise exception 'nothing_owed';
  elsif auth.uid() is distinct from new.from_member and auth.uid() is distinct from expense.paid_by
    and new.space_id not in (select private.my_space_ids('admin')) then
    raise exception 'not_your_settlement';
  end if;

  owed := owed - (
    select coalesce(sum(amount), 0) from public.shared_settlements
    where transaction_id = expense.id and from_member = new.from_member and cancelled_at is null
  );
  if owed <= 0 then
    raise exception 'already_settled';
  elsif new.amount > owed then
    raise exception 'settlement_too_large' using detail = new.amount - owed;
  elsif new.settled_on > public.today_in_manila() then
    raise exception 'future_date';
  end if;
  new.to_member := expense.paid_by;
  return new;
end;
$$;

-- Cancelling is the only change a settlement allows, once.
create function private.cancel_shared_settlement()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.cancelled_at is not null then
    raise exception 'settlement_cancelled';
  elsif new.cancelled_at is not null then
    new.cancelled_at := now();
    new.cancelled_by := auth.uid();
  end if;
  return new;
end;
$$;

create function private.log_shared_settlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  title text := (select t.title from public.shared_transactions t where t.id = new.transaction_id);
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(
      new.space_id, 'settlement_recorded',
      case when new.from_member = auth.uid()
        then format('settled with %s for “%s”', private.display_name(new.to_member), title)
        else format('marked %s’s share of “%s” as settled', private.display_name(new.from_member), title)
      end,
      new.transaction_id, case when new.from_member = auth.uid() then new.to_member else new.from_member end, new.amount
    );
  elsif new.cancelled_at is not null then
    perform private.log_activity(
      new.space_id, 'settlement_cancelled',
      format('cancelled %s’s settlement for “%s”', private.display_name(new.from_member), title),
      new.transaction_id, case when new.from_member = auth.uid() then new.to_member else new.from_member end, new.amount
    );
  end if;
  return null;
end;
$$;

revoke execute on function private.split_shares(bigint, bigint[]) from public;
revoke execute on function private.transaction_facts(public.shared_transactions) from public;
revoke execute on function private.prepare_shared_transaction() from public;
revoke execute on function private.finish_shared_transaction() from public;
revoke execute on function private.prepare_shared_settlement() from public;
revoke execute on function private.cancel_shared_settlement() from public;
revoke execute on function private.log_shared_settlement() from public;

-- pg_trigger_depth() = 0 leaves out the update a foreign key makes when an account is deleted.
create trigger shared_transactions_prepare
before insert or update of type, title, amount, category_id, occurred_on, paid_by, description, notes,
  split_method, split_member_ids, split_weights, voided_at
on public.shared_transactions
for each row when (pg_trigger_depth() = 0) execute function private.prepare_shared_transaction();

create trigger shared_transactions_refuse_if_space_archived
before insert or update of type, title, amount, category_id, occurred_on, paid_by, description, notes,
  split_method, split_member_ids, split_weights, voided_at
on public.shared_transactions
for each row when (pg_trigger_depth() = 0) execute function private.refuse_if_space_archived();

create trigger shared_transactions_set_updated_at
before update on public.shared_transactions
for each row execute function public.set_updated_at();

create trigger shared_transactions_finish
after insert or update of type, title, amount, category_id, occurred_on, paid_by, description, notes,
  split_method, split_member_ids, split_weights, voided_at
on public.shared_transactions
for each row when (pg_trigger_depth() = 0) execute function private.finish_shared_transaction();

create trigger shared_settlements_prepare
before insert on public.shared_settlements
for each row execute function private.prepare_shared_settlement();

create trigger shared_settlements_cancel
before update of cancelled_at on public.shared_settlements
for each row execute function private.cancel_shared_settlement();

create trigger shared_settlements_refuse_if_space_archived
before insert or update of cancelled_at on public.shared_settlements
for each row execute function private.refuse_if_space_archived();

create trigger shared_settlements_log
after insert or update of cancelled_at on public.shared_settlements
for each row execute function private.log_shared_settlement();

-- ------------------------------------------------------------------- views

-- Each person's part of an expense, and what is left of it. Whoever paid owes nothing.
create view public.shared_split_balances
with (security_invoker = true)
as
select
  s.id, s.space_id, s.transaction_id, t.title, t.occurred_on, s.member_id, t.paid_by, s.share,
  part.settled,
  case when t.voided_at is null then s.share - part.settled else 0 end as outstanding
from public.shared_expense_splits s
join public.shared_transactions t on t.id = s.transaction_id
cross join lateral (
  select case
    when s.member_id = t.paid_by then s.share
    else (
      select coalesce(sum(x.amount), 0)::bigint from public.shared_settlements x
      where x.transaction_id = s.transaction_id and x.from_member is not distinct from s.member_id and x.cancelled_at is null
    )
  end as settled
) part;

create view public.shared_debts
with (security_invoker = true)
as
select space_id, member_id as from_member, paid_by as to_member, sum(outstanding)::bigint as amount, count(*)::int as expenses
from public.shared_split_balances
where outstanding > 0
group by space_id, member_id, paid_by;

create view public.shared_transaction_summaries
with (security_invoker = true)
as
select
  t.id, t.space_id, t.type, t.title, t.amount, t.category_id, c.name as category_name, c.icon as category_icon,
  t.occurred_on, t.paid_by, t.description, t.notes, t.split_method, t.split_member_ids, t.split_weights,
  t.created_by, t.created_at, t.voided_at, t.voided_by,
  coalesce(split.outstanding, 0)::bigint as outstanding,
  case
    when t.voided_at is not null then 'voided'
    when t.split_method is null then 'unsplit'
    when split.outstanding > 0 then 'unsettled'
    else 'settled'
  end as status
from public.shared_transactions t
join public.transaction_categories c on c.id = t.category_id
left join lateral (
  select sum(b.outstanding) as outstanding from public.shared_split_balances b where b.transaction_id = t.id
) split on true;

-- New at the end: spending, and where the reader stands with the others.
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
  goals.active_goals,
  spending.spent,
  spending.spent_this_month,
  debts.i_owe,
  debts.owed_to_me
from public.shared_spaces s
join public.shared_space_members me on me.space_id = s.id and me.user_id = (select auth.uid())
cross join lateral (
  select
    coalesce(sum(g.balance), 0)::bigint as saved,
    count(*) filter (where g.status = 'active')::int as active_goals
  from public.shared_goal_summaries g
  where g.space_id = s.id and g.status <> 'archived'
) goals
cross join lateral (
  select
    coalesce(sum(t.amount), 0)::bigint as spent,
    coalesce(sum(t.amount) filter (where t.occurred_on >= date_trunc('month', public.today_in_manila())::date), 0)::bigint
      as spent_this_month
  from public.shared_transactions t
  where t.space_id = s.id and t.type = 'expense' and t.voided_at is null
) spending
cross join lateral (
  select
    coalesce(sum(d.amount) filter (where d.from_member = me.user_id), 0)::bigint as i_owe,
    coalesce(sum(d.amount) filter (where d.to_member = me.user_id), 0)::bigint as owed_to_me
  from public.shared_debts d
  where d.space_id = s.id
) debts;

revoke all on public.shared_split_balances, public.shared_debts, public.shared_transaction_summaries from anon, authenticated;
grant select on public.shared_split_balances, public.shared_debts, public.shared_transaction_summaries to authenticated;
