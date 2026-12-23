-- Income and expenses. Moving money into savings is not an expense: that lives in savings_goal_entries.

-- --------------------------------------------------- transaction_categories
-- Built in, the same for everyone and read-only through the API.
-- Personal categories can come later as a nullable owner_id and one more policy.

create table public.transaction_categories (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('income', 'expense')),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  icon text not null check (icon ~ '^[a-z0-9-]{1,30}$'),
  position smallint not null,
  unique (type, name),
  unique (id, type)
);

alter table public.transaction_categories enable row level security;
revoke all on public.transaction_categories from anon, authenticated;
grant select on public.transaction_categories to authenticated;

create policy "Signed-in users can view the built-in categories"
on public.transaction_categories for select to authenticated
using (true);

insert into public.transaction_categories (type, name, icon, position) values
  ('expense', 'Groceries', 'shopping-basket', 1),
  ('expense', 'Dining', 'utensils', 2),
  ('expense', 'Transport', 'bus', 3),
  ('expense', 'Bills and utilities', 'zap', 4),
  ('expense', 'Rent and home', 'house', 5),
  ('expense', 'Health', 'heart-pulse', 6),
  ('expense', 'Education', 'graduation-cap', 7),
  ('expense', 'Shopping', 'shopping-bag', 8),
  ('expense', 'Entertainment', 'clapperboard', 9),
  ('expense', 'Family', 'users', 10),
  ('expense', 'Travel', 'plane', 11),
  ('expense', 'Other expense', 'receipt', 12),
  ('income', 'Salary', 'banknote', 1),
  ('income', 'Allowance', 'hand-coins', 2),
  ('income', 'Business', 'store', 3),
  ('income', 'Freelance', 'briefcase', 4),
  ('income', 'Gifts', 'gift', 5),
  ('income', 'Interest', 'percent', 6),
  ('income', 'Refund', 'undo-2', 7),
  ('income', 'Other income', 'circle-plus', 8);

-- --------------------------------------------------- financial_transactions

create table public.financial_transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  amount bigint not null check (amount between 1 and 100000000000),
  category_id uuid not null,
  occurred_on date not null,
  payment_method text
    check (payment_method in ('cash', 'e-wallet', 'bank-transfer', 'debit-card', 'credit-card', 'other')),
  notes text not null default '' check (char_length(notes) <= 500),
  voided_at timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  -- An expense can't use an income category, or the other way round.
  foreign key (category_id, type) references public.transaction_categories (id, type)
);

comment on column public.financial_transactions.amount is 'Integer centavos, always positive. type carries the direction.';
comment on column public.financial_transactions.voided_at is 'Set instead of deleting. Voided rows stay visible and count toward nothing.';

create index financial_transactions_owner_idx
  on public.financial_transactions (owner_id, occurred_on desc, created_at desc);
create index financial_transactions_spending_idx
  on public.financial_transactions (owner_id, category_id, occurred_on) where voided_at is null;
create index financial_transactions_category_idx on public.financial_transactions (category_id, type);

alter table public.financial_transactions enable row level security;
revoke all on public.financial_transactions from anon, authenticated;
grant select on public.financial_transactions to authenticated;
grant insert (id, type, title, amount, category_id, occurred_on, payment_method, notes)
  on public.financial_transactions to authenticated;
grant update (type, title, amount, category_id, occurred_on, payment_method, notes, voided_at)
  on public.financial_transactions to authenticated;

create policy "Users can view their own transactions"
on public.financial_transactions for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can record their own transactions"
on public.financial_transactions for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can update their own transactions"
on public.financial_transactions for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

create function public.prepare_transaction()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.voided_at is not null then
      raise exception 'transaction_voided';
    elsif new.voided_at is not null then
      -- Voiding changes nothing else, and happens now whatever time was sent.
      new := old;
      new.voided_at := now();
      return new;
    end if;
  end if;
  if new.occurred_on > public.today_in_manila() then
    raise exception 'future_date';
  end if;
  return new;
end;
$$;

revoke execute on function public.prepare_transaction() from public, anon, authenticated;

create trigger financial_transactions_prepare
before insert or update on public.financial_transactions
for each row execute function public.prepare_transaction();

create trigger financial_transactions_set_updated_at
before update on public.financial_transactions
for each row execute function public.set_updated_at();

create trigger financial_transactions_log_change
after update on public.financial_transactions
for each row execute function public.log_financial_change();

-- ------------------------------------------------------------------ totals
-- The one place income and expenses are added up. Voided rows never count.
-- Runs with the caller's rights, so it only ever sees the caller's rows.

create function public.transaction_totals(
  from_date date default null,
  to_date date default null,
  category uuid default null,
  search_pattern text default null
)
returns table (income bigint, expenses bigint)
language sql
stable
set search_path = ''
as $$
  select
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0)::bigint,
    coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)::bigint
  from public.financial_transactions t
  where t.voided_at is null
    and (from_date is null or t.occurred_on >= from_date)
    and (to_date is null or t.occurred_on <= to_date)
    and (category is null or t.category_id = category)
    and (search_pattern is null or t.title ilike search_pattern or t.notes ilike search_pattern);
$$;

revoke execute on function public.transaction_totals(date, date, uuid, text) from public, anon;
