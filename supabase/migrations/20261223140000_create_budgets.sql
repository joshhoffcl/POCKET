-- Spending limits for one expense category over one period.
-- Spending is never stored. It is added up from the transactions, so edits and voids always show.

-- Lets one exclusion constraint compare ids and date ranges together.
create extension if not exists btree_gist with schema extensions;

create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category_id uuid not null,
  -- Fixed, so the foreign key below only accepts expense categories.
  category_type text not null generated always as ('expense') stored,
  amount bigint not null check (amount between 1 and 100000000000),
  period text not null default 'monthly' check (period in ('monthly')),
  starts_on date not null,
  ends_on date not null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category_id, category_type) references public.transaction_categories (id, type),
  constraint budgets_dates_in_order check (ends_on >= starts_on),
  constraint budgets_month_length check (period <> 'monthly' or ends_on < starts_on + interval '1 month'),
  -- Two active budgets over the same days would count the same expense twice.
  constraint budgets_no_overlap exclude using gist (
    owner_id with =, category_id with =, daterange(starts_on, ends_on, '[]') with &&
  ) where (archived_at is null)
);

comment on column public.budgets.amount is 'Integer centavos.';
comment on column public.budgets.ends_on is 'Last day, included.';

create index budgets_owner_idx on public.budgets (owner_id, starts_on desc);
create index budgets_category_idx on public.budgets (category_id, category_type);

alter table public.budgets enable row level security;
revoke all on public.budgets from anon, authenticated;
grant select, delete on public.budgets to authenticated;
grant insert (id, name, category_id, amount, period, starts_on, ends_on) on public.budgets to authenticated;
grant update (name, category_id, amount, starts_on, ends_on, archived_at) on public.budgets to authenticated;

create policy "Users can view their own budgets"
on public.budgets for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can create their own budgets"
on public.budgets for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can update their own budgets"
on public.budgets for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

create policy "Users can delete their own budgets"
on public.budgets for delete to authenticated
using ((select auth.uid()) = owner_id);

create trigger budgets_set_updated_at
before update on public.budgets
for each row execute function public.set_updated_at();

create trigger budgets_log_change
after update or delete on public.budgets
for each row execute function public.log_financial_change();

-- Runs with the caller's rights, so row level security applies to both tables it reads.
create view public.budget_summaries
with (security_invoker = true)
as
select
  b.id,
  b.name,
  b.category_id,
  c.name as category_name,
  c.icon as category_icon,
  b.amount,
  b.period,
  b.starts_on,
  b.ends_on,
  b.archived_at,
  b.created_at,
  s.spent,
  -- Below zero when overspent.
  b.amount - s.spent as remaining,
  s.spent::numeric / b.amount as share_used,
  case
    when b.archived_at is not null then 'archived'
    when public.today_in_manila() < b.starts_on then 'upcoming'
    when public.today_in_manila() > b.ends_on then 'past'
    else 'current'
  end as status
from public.budgets b
join public.transaction_categories c on c.id = b.category_id
cross join lateral (
  select coalesce(sum(t.amount), 0)::bigint as spent
  from public.financial_transactions t
  where t.owner_id = b.owner_id
    and t.category_id = b.category_id
    and t.occurred_on between b.starts_on and b.ends_on
    and t.voided_at is null
) s;

revoke all on public.budget_summaries from anon, authenticated;
grant select on public.budget_summaries to authenticated;
