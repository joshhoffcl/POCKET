-- Spending limits of a space, for one expense category over one period.
-- As with personal budgets, spending is never stored. It is added up from the space's expenses, so edits and
-- voids always show. An expense counts once, in full, however it is split, and settling it changes nothing.

create table public.shared_budgets (
  id uuid primary key default gen_random_uuid(),
  space_id uuid not null references public.shared_spaces (id),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category_id uuid not null,
  -- Fixed, so the foreign key below only accepts expense categories.
  category_type text not null generated always as ('expense') stored,
  amount bigint not null check (amount between 1 and 100000000000),
  period text not null default 'monthly' check (period in ('weekly', 'monthly', 'custom')),
  starts_on date not null,
  ends_on date not null,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, space_id),
  foreign key (category_id, category_type) references public.transaction_categories (id, type),
  constraint shared_budgets_dates_in_order check (ends_on >= starts_on),
  constraint shared_budgets_period_length check (
    case period
      when 'weekly' then ends_on < starts_on + 7
      when 'monthly' then ends_on < starts_on + interval '1 month'
      else true
    end
  ),
  -- Two active budgets over the same days would count the same expense twice.
  constraint shared_budgets_no_overlap exclude using gist (
    space_id with =, category_id with =, daterange(starts_on, ends_on, '[]') with &&
  ) where (archived_at is null)
);

comment on column public.shared_budgets.amount is 'In hundredths of the space''s currency.';
comment on column public.shared_budgets.ends_on is 'Last day, included.';

create index shared_budgets_space_idx on public.shared_budgets (space_id, starts_on desc);
create index shared_budgets_category_idx on public.shared_budgets (category_id, category_type);
create index shared_budgets_created_by_idx on public.shared_budgets (created_by);

alter table public.shared_budgets enable row level security;
revoke all on public.shared_budgets from anon, authenticated;
-- No delete: archiving keeps the budget and what was spent against it.
grant select on public.shared_budgets to authenticated;
grant insert (id, space_id, name, category_id, amount, period, starts_on, ends_on) on public.shared_budgets to authenticated;
grant update (name, category_id, amount, period, starts_on, ends_on, archived_at) on public.shared_budgets to authenticated;

create policy "Members can view shared budgets"
on public.shared_budgets for select to authenticated
using (space_id in (select private.my_space_ids()));

create policy "Owners and admins can create shared budgets"
on public.shared_budgets for insert to authenticated
with check (space_id in (select private.my_space_ids('admin')) and created_by = (select auth.uid()));

create policy "Owners and admins can update shared budgets"
on public.shared_budgets for update to authenticated
using (space_id in (select private.my_space_ids('admin')))
with check (space_id in (select private.my_space_ids('admin')));

create function private.log_shared_budget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  changes jsonb;
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(
      new.space_id, 'budget_created', format('created the budget “%s”', new.name), new.id, amount => new.amount
    );
    return null;
  end if;

  if old.archived_at is distinct from new.archived_at then
    if new.archived_at is null then
      perform private.log_activity(new.space_id, 'budget_restored', format('restored the budget “%s”', new.name), new.id);
    else
      perform private.log_activity(new.space_id, 'budget_archived', format('archived the budget “%s”', new.name), new.id);
    end if;
  end if;

  changes := private.changed_columns(
    to_jsonb(old) || jsonb_build_object('category', (select name from public.transaction_categories where id = old.category_id)),
    to_jsonb(new) || jsonb_build_object('category', (select name from public.transaction_categories where id = new.category_id)),
    array['name', 'category', 'amount', 'period', 'starts_on', 'ends_on']
  );
  if changes is not null then
    perform private.log_activity(
      new.space_id, 'budget_updated', format('updated the budget “%s”', new.name), new.id, changes => changes
    );
  end if;
  return null;
end;
$$;

revoke execute on function private.log_shared_budget() from public;

create trigger shared_budgets_refuse_if_space_archived
before insert or update of name, category_id, amount, period, starts_on, ends_on, archived_at on public.shared_budgets
for each row execute function private.refuse_if_space_archived();

create trigger shared_budgets_set_updated_at
before update on public.shared_budgets
for each row execute function public.set_updated_at();

create trigger shared_budgets_log
after insert or update of name, category_id, amount, period, starts_on, ends_on, archived_at on public.shared_budgets
for each row execute function private.log_shared_budget();

-- Runs with the caller's rights, so row level security applies to both tables it reads.
create view public.shared_budget_summaries
with (security_invoker = true)
as
select
  b.id,
  b.space_id,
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
  s.spender_ids,
  -- Below zero when overspent.
  b.amount - s.spent as remaining,
  s.spent::numeric / b.amount as share_used,
  case
    when b.archived_at is not null then 'archived'
    when public.today_in_manila() < b.starts_on then 'upcoming'
    when public.today_in_manila() > b.ends_on then 'past'
    else 'current'
  end as status
from public.shared_budgets b
join public.transaction_categories c on c.id = b.category_id
cross join lateral (
  select
    coalesce(sum(t.amount), 0)::bigint as spent,
    -- Whoever paid something the budget measures.
    coalesce(array_agg(distinct t.paid_by) filter (where t.paid_by is not null), '{}') as spender_ids
  from public.shared_transactions t
  where t.space_id = b.space_id
    and t.category_id = b.category_id
    and t.occurred_on between b.starts_on and b.ends_on
    and t.type = 'expense'
    and t.voided_at is null
) s;

revoke all on public.shared_budget_summaries from anon, authenticated;
grant select on public.shared_budget_summaries to authenticated;
