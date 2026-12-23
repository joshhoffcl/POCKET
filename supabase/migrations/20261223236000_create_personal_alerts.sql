-- News about someone's own budgets, goals and receipts, milestones of shared goals, and each person's part of
-- a new split. All of it is worked out from the records at the moment they change.

alter table public.notifications
  drop constraint notifications_type_check,
  add constraint notifications_type_check check (type in (
    'invitation_received', 'invitation_accepted', 'member_joined', 'member_removed', 'removed_from_space',
    'contribution_recorded', 'goal_completed', 'goal_milestone', 'goal_deadline', 'transaction_created', 'split_assigned',
    'split_updated', 'settlement_recorded', 'budget_near_limit', 'budget_over_limit', 'recurring_upcoming',
    'recurring_due', 'recurring_recorded', 'recurring_failed', 'savings_reminder', 'receipt_read', 'summary_money',
    'summary_commitments', 'summary_goals'
  ));

create or replace function private.notification_topic(type text, is_shared boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when type in ('member_joined', 'member_removed', 'invitation_accepted') then 'shared_members'
    when type = 'transaction_created' then 'shared_transactions'
    when type in ('split_assigned', 'split_updated', 'settlement_recorded') then 'shared_splits'
    when type = 'contribution_recorded' then 'shared_goals'
    when type like 'goal\_%' then case when is_shared then 'shared_goals' else 'goals' end
    when type like 'budget\_%' then case when is_shared then 'shared_budgets' else 'budgets' end
    when type like 'recurring\_%' then 'recurring'
    when type = 'receipt_read' then 'receipts'
  end;
$$;

-- The highest of these steps that `part` of `whole` has reached. Null below the first.
create function private.step_reached(part bigint, whole bigint, steps integer[])
returns integer
language sql
immutable
set search_path = ''
as $$
  select max(step) from unnest(steps) step where part::numeric * 100 >= whole::numeric * step;
$$;

-- ----------------------------------------------------------------- budgets

-- At 50, 75, 90 and 100%, once each for the days a budget covers. After 90% nobody hears about 50% any more,
-- also not when an expense was voided and another one added. The caller holds the budget's row lock.
create function private.check_personal_budget(budget public.budgets)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  steps constant integer[] := array[50, 75, 90, 100];
  spent bigint;
  reached integer;
begin
  if budget.archived_at is not null or budget.ends_on < public.today_in_manila() then
    return;
  end if;
  select coalesce(sum(t.amount), 0) into spent
  from public.financial_transactions t
  where t.owner_id = budget.owner_id
    and t.category_id = budget.category_id
    and t.occurred_on between budget.starts_on and budget.ends_on
    and t.voided_at is null;
  reached := private.step_reached(spent, budget.amount, steps);
  if reached is null or exists (
    select from public.notifications n
    where n.user_id = budget.owner_id and n.dedupe_key in (
      select format('budget:%s:%s:%s', budget.id, budget.starts_on, step) from unnest(steps) step where step >= reached
    )
  ) then
    return;
  end if;
  perform private.tell_person(
    budget.owner_id,
    case reached when 100 then 'budget_over_limit' else 'budget_near_limit' end,
    case
      when spent > budget.amount then format('The budget “%s” is over its limit', budget.name)
      when spent = budget.amount then format('The budget “%s” has reached its limit', budget.name)
      else format('The budget “%s” is %s%% used', budget.name, div(spent::numeric * 100, budget.amount))
    end,
    format('budget:%s:%s:%s', budget.id, budget.starts_on, reached), budget.id, spent
  );
end;
$$;

create function private.check_budgets_of_transaction()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  budget public.budgets;
begin
  if new.type <> 'expense' or new.voided_at is not null then
    return null;
  end if;
  -- Locked, so two expenses at the same moment are added up one after the other.
  for budget in
    select b.* from public.budgets b
    where b.owner_id = new.owner_id
      and b.category_id = new.category_id
      and b.archived_at is null
      and new.occurred_on between b.starts_on and b.ends_on
    order by b.id
    for no key update
  loop
    perform private.check_personal_budget(budget);
  end loop;
  return null;
end;
$$;

create function private.check_changed_personal_budget()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.check_personal_budget(new);
  return null;
end;
$$;

create trigger financial_transactions_notify_budgets
after insert or update of type, amount, category_id, occurred_on, voided_at on public.financial_transactions
for each row execute function private.check_budgets_of_transaction();

create trigger budgets_notify
after insert or update of amount, category_id, starts_on, ends_on, archived_at on public.budgets
for each row execute function private.check_changed_personal_budget();

-- ------------------------------------------------------------------- goals

-- A quarter, half, three quarters and all of a target, once each per target. Taking money out and putting it
-- back repeats nothing.
create function private.check_goal_milestone(goal public.savings_goals)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  steps constant integer[] := array[25, 50, 75, 100];
  balance bigint;
  reached integer;
begin
  if goal.archived_at is not null then
    return;
  end if;
  select coalesce(sum(case e.type when 'deposit' then e.amount else -e.amount end), 0) into balance
  from public.savings_goal_entries e
  where e.goal_id = goal.id;
  reached := private.step_reached(balance, goal.target_amount, steps);
  if reached is null or exists (
    select from public.notifications n
    where n.user_id = goal.owner_id and n.dedupe_key in (
      select format('goal:%s:%s:%s', goal.id, goal.target_amount, step) from unnest(steps) step where step >= reached
    )
  ) then
    return;
  end if;
  perform private.tell_person(
    goal.owner_id,
    case reached when 100 then 'goal_completed' else 'goal_milestone' end,
    case reached
      when 100 then format('You reached your goal “%s”', goal.name)
      else format('“%s” has reached %s%% of its target', goal.name, reached)
    end,
    format('goal:%s:%s:%s', goal.id, goal.target_amount, reached), goal.id, balance
  );
end;
$$;

create function private.check_goal_of_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.type = 'deposit' and new.reverses_id is null then
    perform private.check_goal_milestone(g) from public.savings_goals g where g.id = new.goal_id;
  end if;
  return null;
end;
$$;

create function private.check_changed_goal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.target_amount < old.target_amount then
    perform private.check_goal_milestone(new);
  end if;
  return null;
end;
$$;

create trigger savings_goal_entries_notify
after insert on public.savings_goal_entries
for each row execute function private.check_goal_of_entry();

create trigger savings_goals_notify
after update of target_amount on public.savings_goals
for each row execute function private.check_changed_goal();

-- The same for a shared goal, for everyone but the person who added the money. Completing it is in the
-- activity log already, which tells them.
create function private.check_shared_goal_of_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  goal public.shared_savings_goals;
  balance bigint;
  reached integer;
begin
  if new.type <> 'deposit' or new.reverses_id is not null then
    return null;
  end if;
  select * into goal from public.shared_savings_goals where id = new.goal_id;
  balance := private.goal_balance(goal.id);
  reached := private.step_reached(balance, goal.target_amount, array[25, 50, 75, 100]);
  if reached is null or reached = 100 then
    return null;
  end if;
  insert into public.notifications (user_id, space_id, type, actor_id, entity_id, text, amount, dedupe_key)
  select
    m.user_id, goal.space_id, 'goal_milestone', auth.uid(), goal.id,
    format('“%s” has reached %s%% of its target', goal.name, reached), balance,
    format('goal:%s:%s:%s', goal.id, goal.target_amount, reached)
  from public.shared_space_members m
  where m.space_id = goal.space_id and m.status = 'active' and m.user_id is distinct from auth.uid()
    and not exists (
      select from public.notifications n
      where n.user_id = m.user_id and n.dedupe_key in (
        select format('goal:%s:%s:%s', goal.id, goal.target_amount, step) from unnest(array[25, 50, 75]) step where step >= reached
      )
    )
  on conflict (user_id, dedupe_key) do nothing;
  return null;
end;
$$;

create trigger shared_savings_goal_entries_notify
after insert on public.shared_savings_goal_entries
for each row execute function private.check_shared_goal_of_entry();

-- ---------------------------------------------------------------- receipts

-- For someone who went on to another page while a photo was being read.
create function private.notify_receipt_read()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    delete from public.notifications n where n.user_id = old.owner_id and n.dedupe_key = 'receipt:' || old.id;
  elsif old.reading is null and new.reading is not null then
    perform private.tell_person(new.owner_id, 'receipt_read', 'A receipt was read. Check it and save it', 'receipt:' || new.id, new.id);
  end if;
  return null;
end;
$$;

create trigger receipts_notify
after delete or update of reading on public.receipts
for each row execute function private.notify_receipt_read();

-- ------------------------------------------------------------------ splits

-- As before, plus: whoever owes part of a new expense hears their own share instead of the total.
create or replace function private.notify_about_activity()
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

  elsif new.type = 'transaction_created' then
    select * into expense from public.shared_transactions where id = new.entity_id;
    insert into public.notifications (user_id, space_id, type, actor_id, entity_id, text, amount)
    select
      person, new.space_id,
      case when s.share > 0 then 'split_assigned' else 'transaction_created' end,
      new.actor_id, new.entity_id,
      case when s.share > 0 then format('%s split “%s” with you. Your share', actor, expense.title) else sentence end,
      case when s.share > 0 then s.share else new.amount end
    from unnest(others) person
    left join public.shared_expense_splits s
      on s.transaction_id = expense.id and s.member_id = person and person is distinct from expense.paid_by;

  elsif new.type in ('contribution_recorded', 'goal_completed') then
    perform private.notify(person, new.type, sentence, new) from unnest(others) person;
  end if;
  return null;
end;
$$;

revoke execute on function private.step_reached(bigint, bigint, integer[]) from public;
revoke execute on function private.check_personal_budget(public.budgets) from public;
revoke execute on function private.check_budgets_of_transaction() from public;
revoke execute on function private.check_changed_personal_budget() from public;
revoke execute on function private.check_goal_milestone(public.savings_goals) from public;
revoke execute on function private.check_goal_of_entry() from public;
revoke execute on function private.check_changed_goal() from public;
revoke execute on function private.check_shared_goal_of_entry() from public;
revoke execute on function private.notify_receipt_read() from public;
