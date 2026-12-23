-- Income and expenses that come back. A plan is not a transaction: nothing here counts in any total.
-- When a day comes, the plan leaves a note for its owner to check, and only recording that makes a transaction.
-- Someone can also choose, per plan, to have it recorded in POCKET by itself. No money ever moves anywhere.

-- ------------------------------------------------------------------- dates
-- Days are always counted from the first one, so the 31st comes back after a shorter month.

create function private.occurrence(starts_on date, every integer, unit text, step integer)
returns date
language sql
immutable
set search_path = ''
as $$
  select case unit
    when 'month' then (starts_on + make_interval(months => step * every))::date
    when 'week' then starts_on + step * every * 7
    else starts_on + step * every
  end;
$$;

-- How many steps it takes to reach `day` or the first planned day after it.
create function private.steps_until(starts_on date, every integer, unit text, day date)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  step integer;
begin
  if day <= starts_on then
    return 0;
  end if;
  -- Rounded down, so it is right or one short.
  step := case unit
    when 'month' then
      (extract(year from day) - extract(year from starts_on))::integer * 12
      + (extract(month from day) - extract(month from starts_on))::integer
    when 'week' then (day - starts_on) / 7
    else day - starts_on
  end / every;
  return case when private.occurrence(starts_on, every, unit, step) < day then step + 1 else step end;
end;
$$;

-- ------------------------------------------------------------------- plans

create table public.recurring_transactions (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  type text not null check (type in ('income', 'expense')),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  amount bigint not null check (amount between 1 and 100000000000),
  category_id uuid not null,
  payment_method text
    check (payment_method in ('cash', 'e-wallet', 'bank-transfer', 'debit-card', 'credit-card', 'other')),
  pocket_id uuid,
  notes text not null default '' check (char_length(notes) <= 500),
  -- Every 3 months is a quarter, every 12 a year.
  every smallint not null check (every between 1 and 365),
  unit text not null check (unit in ('day', 'week', 'month')),
  starts_on date not null check (starts_on between '2000-01-01' and '2100-12-31'),
  ends_on date check (ends_on <= '2100-12-31'),
  is_automatic boolean not null default false,
  remind_days smallint not null default 1 check (remind_days between 0 and 7),
  paused_at timestamptz,
  -- Set by the database. Null once the last day has passed.
  next_on date,
  next_step integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (category_id, type) references public.transaction_categories (id, type),
  foreign key (pocket_id, owner_id) references public.money_pockets (id, owner_id) on delete set null (pocket_id),
  constraint recurring_transactions_dates_in_order check (ends_on >= starts_on)
);

comment on column public.recurring_transactions.is_automatic is
  'The owner chose to have it recorded in POCKET on the day without checking it first.';

create index recurring_transactions_owner_idx on public.recurring_transactions (owner_id, next_on);
create index recurring_transactions_due_idx on public.recurring_transactions (next_on) where paused_at is null;
create index recurring_transactions_category_idx on public.recurring_transactions (category_id, type);
create index recurring_transactions_pocket_idx on public.recurring_transactions (pocket_id, owner_id);

alter table public.recurring_transactions enable row level security;
revoke all on public.recurring_transactions from anon, authenticated;
grant select, delete on public.recurring_transactions to authenticated;
grant insert (id, type, title, amount, category_id, payment_method, pocket_id, notes, every, unit, starts_on, ends_on, is_automatic, remind_days)
  on public.recurring_transactions to authenticated;
grant update (type, title, amount, category_id, payment_method, pocket_id, notes, every, unit, starts_on, ends_on, is_automatic, remind_days, paused_at)
  on public.recurring_transactions to authenticated;

create policy "Users can view their own recurring transactions"
on public.recurring_transactions for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can plan their own recurring transactions"
on public.recurring_transactions for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can change their own recurring transactions"
on public.recurring_transactions for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

create policy "Users can delete their own recurring transactions"
on public.recurring_transactions for delete to authenticated
using ((select auth.uid()) = owner_id);

-- --------------------------------------------------------------- due days

create table public.recurring_occurrences (
  id uuid primary key default gen_random_uuid(),
  recurring_id uuid not null,
  owner_id uuid not null references auth.users (id) on delete cascade,
  due_on date not null,
  status text not null default 'waiting' check (status in ('waiting', 'recorded', 'skipped')),
  transaction_id uuid unique,
  is_automatic boolean not null default false,
  -- Why it couldn't be recorded by itself. The owner can still record it.
  problem text check (problem in ('insufficient_pocket_balance', 'pocket_archived', 'other')),
  created_at timestamptz not null default now(),
  -- However often the job runs, a day comes due once.
  unique (recurring_id, due_on),
  foreign key (recurring_id, owner_id) references public.recurring_transactions (id, owner_id) on delete cascade,
  foreign key (transaction_id, owner_id) references public.financial_transactions (id, owner_id),
  constraint recurring_occurrences_recorded_check check ((status = 'recorded') = (transaction_id is not null))
);

create index recurring_occurrences_owner_idx on public.recurring_occurrences (owner_id, due_on) where status = 'waiting';

alter table public.recurring_occurrences enable row level security;
revoke all on public.recurring_occurrences from anon, authenticated;
grant select on public.recurring_occurrences to authenticated;
grant update (status, transaction_id) on public.recurring_occurrences to authenticated;

create policy "Users can view their own due days"
on public.recurring_occurrences for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can settle their own waiting due days"
on public.recurring_occurrences for update to authenticated
using ((select auth.uid()) = owner_id and status = 'waiting')
with check ((select auth.uid()) = owner_id);

-- Works out the next day whenever a plan is made, changed or resumed. Never a day that has passed: starting a
-- plan in the past, or resuming one after months, doesn't fill in what was missed.
create function private.prepare_recurring()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.recurring_transactions where owner_id = new.owner_id) >= 100 then
    raise exception 'too_many_recurring';
  end if;
  if new.pocket_id is not null and new.pocket_id is distinct from old.pocket_id and exists (
    select from public.money_pockets p where p.id = new.pocket_id and p.owner_id = new.owner_id and p.archived_at is not null
  ) then
    raise exception 'pocket_archived';
  end if;
  if tg_op = 'INSERT'
    or (new.starts_on, new.ends_on, new.every, new.unit) is distinct from (old.starts_on, old.ends_on, old.every, old.unit)
    or (old.paused_at is not null and new.paused_at is null)
  then
    new.next_step := private.steps_until(new.starts_on, new.every, new.unit, public.today_in_manila());
    -- Today may have come due already.
    if exists (
      select from public.recurring_occurrences o
      where o.recurring_id = new.id
        and o.due_on = private.occurrence(new.starts_on, new.every, new.unit, new.next_step)
    ) then
      new.next_step := new.next_step + 1;
    end if;
    new.next_on := private.occurrence(new.starts_on, new.every, new.unit, new.next_step);
  end if;
  if new.next_on > new.ends_on then
    new.next_on := null;
  end if;
  return new;
end;
$$;

create trigger recurring_transactions_prepare
before insert or update on public.recurring_transactions
for each row execute function private.prepare_recurring();

create trigger recurring_transactions_set_updated_at
before update on public.recurring_transactions
for each row execute function public.set_updated_at();

-- What the owner changes, not every step the schedule takes.
create trigger recurring_transactions_log_change
after delete or update of type, title, amount, category_id, payment_method, pocket_id, every, unit, starts_on, ends_on, is_automatic, paused_at
on public.recurring_transactions
for each row execute function public.log_financial_change();

-- --------------------------------------------------------------- recording
-- The owner checks a due day and records it. The transaction takes the due day's id, so recording it twice
-- can't count it twice. Runs with the caller's rights and through every rule of the table.

create function public.record_occurrence(
  occurrence uuid,
  title text,
  amount bigint,
  category_id uuid,
  occurred_on date,
  payment_method text,
  pocket_id uuid,
  notes text
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.financial_transactions
    (id, type, title, amount, category_id, occurred_on, payment_method, pocket_id, notes)
  select
    o.id, r.type, record_occurrence.title, record_occurrence.amount, record_occurrence.category_id,
    record_occurrence.occurred_on, record_occurrence.payment_method, record_occurrence.pocket_id, record_occurrence.notes
  from public.recurring_occurrences o
  join public.recurring_transactions r on r.id = o.recurring_id
  where o.id = record_occurrence.occurrence;
  update public.recurring_occurrences o
  set status = 'recorded', transaction_id = o.id
  where o.id = record_occurrence.occurrence and o.status = 'waiting';
  if not found then
    raise exception 'occurrence_not_found';
  end if;
end;
$$;

-- ----------------------------------------------------------------- the job

-- One planned day has come. Without the owner's choice to record it automatically it only waits for them.
create function private.come_due(plan public.recurring_transactions)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  due uuid;
begin
  insert into public.recurring_occurrences (recurring_id, owner_id, due_on)
  values (plan.id, plan.owner_id, plan.next_on)
  on conflict (recurring_id, due_on) do nothing
  returning id into due;
  if due is null then
    return;
  end if;

  if not plan.is_automatic then
    perform private.tell_person(
      plan.owner_id, 'recurring_due', format('“%s” is due. Check it and record it', plan.title), 'due:' || due, due, plan.amount
    );
    return;
  end if;

  begin
    insert into public.financial_transactions
      (id, owner_id, created_by, type, title, amount, category_id, occurred_on, payment_method, pocket_id, notes)
    values (
      due, plan.owner_id, null, plan.type, plan.title, plan.amount, plan.category_id, plan.next_on,
      plan.payment_method, plan.pocket_id, plan.notes
    );
    update public.recurring_occurrences set status = 'recorded', transaction_id = due, is_automatic = true where id = due;
    perform private.tell_person(
      plan.owner_id, 'recurring_recorded', format('“%s” was recorded automatically', plan.title), 'due:' || due, due, plan.amount
    );
  exception when others then
    -- For example an empty pocket. It waits for the owner instead.
    update public.recurring_occurrences
    set problem = case when sqlerrm in ('insufficient_pocket_balance', 'pocket_archived') then sqlerrm else 'other' end
    where id = due;
    perform private.tell_person(
      plan.owner_id, 'recurring_failed', format('“%s” couldn’t be recorded automatically', plan.title), 'due:' || due, due, plan.amount
    );
  end;
end;
$$;

-- Safe to run at any time and as often as needed. After a break it catches up on the days it missed.
create function private.run_recurring(on_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  plan public.recurring_transactions;
begin
  for plan in
    select * from public.recurring_transactions
    where paused_at is null and next_on <= on_day
    order by id
    for no key update skip locked
  loop
    -- One plan that fails is tried again next time, and doesn't hold up the others.
    begin
      while plan.next_on <= on_day loop
        perform private.come_due(plan);
        plan.next_step := plan.next_step + 1;
        plan.next_on := private.occurrence(plan.starts_on, plan.every, plan.unit, plan.next_step);
        if plan.next_on > plan.ends_on then
          plan.next_on := null;
        end if;
      end loop;
      update public.recurring_transactions set next_on = plan.next_on, next_step = plan.next_step where id = plan.id;
    exception when others then
      raise warning 'recurring transaction % failed (%)', plan.id, sqlstate;
    end;
  end loop;

  perform private.tell_person(
    r.owner_id, 'recurring_upcoming',
    format(
      case when r.is_automatic then '“%s” will be recorded on %s' else '“%s” is due on %s' end,
      r.title, to_char(r.next_on, 'Mon FMDD')
    ),
    format('upcoming:%s:%s', r.id, r.next_on), r.id, r.amount
  )
  from public.recurring_transactions r
  where r.paused_at is null and r.next_on > on_day and r.next_on <= on_day + r.remind_days
    -- Something that comes back sooner than that would be announced all the time.
    and (r.next_step = 0 or private.occurrence(r.starts_on, r.every, r.unit, r.next_step - 1) < r.next_on - r.remind_days);
end;
$$;

revoke execute on function private.occurrence(date, integer, text, integer) from public;
revoke execute on function private.steps_until(date, integer, text, date) from public;
revoke execute on function private.prepare_recurring() from public;
revoke execute on function private.come_due(public.recurring_transactions) from public;
revoke execute on function private.run_recurring(date) from public;
revoke execute on function public.record_occurrence(uuid, text, bigint, uuid, date, text, uuid, text) from public, anon;
grant execute on function public.record_occurrence(uuid, text, bigint, uuid, date, text, uuid, text) to authenticated;
