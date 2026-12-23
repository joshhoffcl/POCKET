-- What happened in a person's Shared Spaces, for that person, with a read state.
-- Only triggers write notifications. Most come from the activity log, which already records every step in words.

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  space_id uuid not null references public.shared_spaces (id),
  type text not null check (type in (
    'invitation_received', 'invitation_accepted', 'member_joined', 'member_removed', 'removed_from_space',
    'contribution_recorded', 'goal_completed', 'transaction_created', 'split_updated', 'settlement_recorded',
    'budget_near_limit', 'budget_over_limit'
  )),
  actor_id uuid references auth.users (id) on delete set null,
  -- The goal, transaction, budget, invitation or member it is about.
  entity_id uuid,
  text text not null,
  amount bigint,
  read_at timestamptz,
  created_at timestamptz not null default clock_timestamp()
);

create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;
create index notifications_space_idx on public.notifications (space_id);
create index notifications_actor_idx on public.notifications (actor_id);

alter table public.notifications enable row level security;
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

-- Leaving a space hides what was said about it. Only the two types meant for people outside stay.
create policy "Users can view their own notifications"
on public.notifications for select to authenticated
using (
  user_id = (select auth.uid())
  and (type in ('invitation_received', 'removed_from_space') or space_id in (select private.my_space_ids()))
);

create policy "Users can mark their own notifications as read"
on public.notifications for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create function private.notify(person uuid, type text, text text, log public.shared_activity_logs)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, space_id, type, actor_id, entity_id, text, amount)
  values (person, log.space_id, type, log.actor_id, log.entity_id, text, log.amount);
$$;

-- Turns a line of the activity log into notifications for everyone it concerns, except whoever did it.
create function private.notify_about_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor text := private.display_name(new.actor_id);
  sentence text := actor || ' ' || new.description;
  others uuid[];
  expense public.shared_transactions;
begin
  if new.type = 'member_invited' then
    -- Only a confirmed address, because anyone can sign up with an address that isn't theirs.
    perform private.notify(u.id, 'invitation_received', format('%s invited you to “%s”', actor, s.name), new)
    from public.shared_space_invitations i
    join public.shared_spaces s on s.id = i.space_id
    join auth.users u on lower(u.email) = i.email and u.email_confirmed_at is not null
    where i.id = new.entity_id;
    return null;
  end if;

  others := array(
    select user_id from public.shared_space_members
    where space_id = new.space_id and status = 'active' and user_id is distinct from new.actor_id
  );

  if new.type = 'member_joined' then
    perform private.notify(
      person,
      case when person = new.subject_id then 'invitation_accepted' else 'member_joined' end,
      case when person = new.subject_id then actor || ' accepted your invitation' else sentence end,
      new
    ) from unnest(others) person;

  elsif new.type = 'member_removed' then
    perform private.notify(
      new.subject_id, 'removed_from_space',
      format('%s removed you from “%s”', actor, (select name from public.shared_spaces where id = new.space_id)), new
    );
    perform private.notify(person, 'member_removed', sentence, new) from unnest(others) person;

  elsif new.type = 'transaction_updated' and new.changes ? 'split' then
    select * into expense from public.shared_transactions where id = new.entity_id;
    perform private.notify(person, 'split_updated', format('%s changed the split of “%s”', actor, expense.title), new)
    from unnest(others) person;

  elsif new.type = 'settlement_recorded' then
    -- The two people it is between. Both, when an admin records it for them.
    select * into expense from public.shared_transactions where id = new.entity_id;
    perform private.notify(
      person, 'settlement_recorded',
      case
        when person is distinct from new.subject_id then sentence
        when person = expense.paid_by then format('%s settled with you for “%s”', actor, expense.title)
        else format('%s marked your share of “%s” as settled', actor, expense.title)
      end,
      new
    ) from unnest(others) person where person in (new.subject_id, expense.paid_by);

  elsif new.type in ('contribution_recorded', 'goal_completed', 'transaction_created') then
    perform private.notify(person, new.type, sentence, new) from unnest(others) person;
  end if;
  return null;
end;
$$;

create trigger shared_activity_logs_notify
after insert on public.shared_activity_logs
for each row execute function private.notify_about_activity();

-- ------------------------------------------------------------------ budgets

alter table public.shared_budgets
  add column alert_level smallint not null default 0 check (alert_level in (0, 1, 2));
comment on column public.shared_budgets.alert_level is
  'What people were last told: 0 nothing, 1 close to the limit, 2 over it. Goes down again when spending does.';

-- Tells the whole space, once, when spending passes 85% of a budget and again when it passes the limit.
-- The same thresholds as `budgetStatus` in the app. The caller holds the budget's row lock.
create function private.check_budget_level(budget public.shared_budgets)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  spent bigint;
  level smallint;
begin
  if budget.archived_at is not null or budget.ends_on < public.today_in_manila() then
    return;
  end if;
  select coalesce(sum(t.amount), 0) into spent
  from public.shared_transactions t
  where t.space_id = budget.space_id
    and t.category_id = budget.category_id
    and t.occurred_on between budget.starts_on and budget.ends_on
    and t.type = 'expense'
    and t.voided_at is null;
  level := case when spent > budget.amount then 2 when spent >= budget.amount * 0.85 then 1 else 0 end;

  if level <> budget.alert_level then
    update public.shared_budgets set alert_level = level where id = budget.id;
  end if;
  if level > budget.alert_level then
    insert into public.notifications (user_id, space_id, type, actor_id, entity_id, text, amount)
    select
      m.user_id, budget.space_id,
      case level when 2 then 'budget_over_limit' else 'budget_near_limit' end,
      auth.uid(), budget.id,
      case level
        when 2 then format('The budget “%s” is over its limit', budget.name)
        else format('The budget “%s” is close to its limit: %s%% used', budget.name, div(spent::numeric * 100, budget.amount))
      end,
      spent
    from public.shared_space_members m
    where m.space_id = budget.space_id and m.status = 'active';
  end if;
end;
$$;

create function private.check_budgets_of_expense()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  budget public.shared_budgets;
begin
  -- Locked, so two expenses at the same moment are added up one after the other. By id, so they can't deadlock.
  for budget in
    select b.* from public.shared_budgets b
    where b.space_id = new.space_id
      and b.archived_at is null
      and (
        (b.category_id = new.category_id and new.occurred_on between b.starts_on and b.ends_on)
        or (b.category_id = old.category_id and old.occurred_on between b.starts_on and b.ends_on)
      )
    order by b.id
    for no key update
  loop
    perform private.check_budget_level(budget);
  end loop;
  return null;
end;
$$;

create function private.check_changed_budget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_budget_level(new);
  return null;
end;
$$;

revoke execute on function private.notify(uuid, text, text, public.shared_activity_logs) from public;
revoke execute on function private.notify_about_activity() from public;
revoke execute on function private.check_budget_level(public.shared_budgets) from public;
revoke execute on function private.check_budgets_of_expense() from public;
revoke execute on function private.check_changed_budget() from public;

create trigger shared_transactions_notify_budgets
after insert or update of type, amount, category_id, occurred_on, voided_at on public.shared_transactions
for each row execute function private.check_budgets_of_expense();

create trigger shared_budgets_notify
after insert or update of amount, category_id, starts_on, ends_on, archived_at on public.shared_budgets
for each row execute function private.check_changed_budget();

-- ----------------------------------------------------------------- realtime

-- Open pages reload what they show when one of these changes. Row level security decides who hears about it.
alter publication supabase_realtime add table public.shared_activity_logs, public.notifications;
