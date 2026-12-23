-- Notifications about someone's own records, what each person wants to hear about, and a key that keeps the
-- same news from arriving twice. Still written by the database only.

alter table public.notifications
  alter column space_id drop not null,
  -- The same key is never told to the same person again.
  add column dedupe_key text,
  -- The days a summary is about.
  add column from_date date,
  add column to_date date,
  add constraint notifications_once unique (user_id, dedupe_key),
  drop constraint notifications_type_check,
  add constraint notifications_type_check check (type in (
    'invitation_received', 'invitation_accepted', 'member_joined', 'member_removed', 'removed_from_space',
    'contribution_recorded', 'goal_completed', 'goal_milestone', 'goal_deadline', 'transaction_created', 'split_updated',
    'settlement_recorded', 'budget_near_limit', 'budget_over_limit', 'recurring_upcoming', 'recurring_due',
    'recurring_recorded', 'recurring_failed', 'savings_reminder', 'receipt_read', 'summary_money',
    'summary_commitments', 'summary_goals'
  )),
  -- Only these can be about someone's own records. Everything else belongs to a space.
  add constraint notifications_space_check check (space_id is not null or type in (
    'goal_completed', 'goal_milestone', 'goal_deadline', 'budget_near_limit', 'budget_over_limit',
    'recurring_upcoming', 'recurring_due', 'recurring_recorded', 'recurring_failed', 'savings_reminder',
    'receipt_read', 'summary_money', 'summary_commitments', 'summary_goals'
  ));

alter policy "Users can view their own notifications"
on public.notifications
using (
  user_id = (select auth.uid())
  and (
    space_id is null
    or type in ('invitation_received', 'removed_from_space')
    or space_id in (select private.my_space_ids())
  )
);

-- ----------------------------------------------------------------- choices

create table public.notification_settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  muted text[] not null default '{}' check (
    array_position(muted, null) is null and muted <@ array[
      'goals', 'budgets', 'recurring', 'receipts',
      'shared_members', 'shared_transactions', 'shared_splits', 'shared_goals', 'shared_budgets'
    ]
  )
);

comment on column public.notification_settings.muted is 'Topics someone doesn''t want to hear about. Everyone without a row hears about all of them.';

alter table public.notification_settings enable row level security;
revoke all on public.notification_settings from anon, authenticated;
grant select on public.notification_settings to authenticated;
grant insert (muted), update (muted) on public.notification_settings to authenticated;

create policy "Users can view their own notification choices"
on public.notification_settings for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can make their notification choices"
on public.notification_settings for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can change their notification choices"
on public.notification_settings for update to authenticated
using ((select auth.uid()) = user_id)
with check ((select auth.uid()) = user_id);

-- The topic someone can turn off. Null for what always arrives: invitations and removals, and the reminders
-- and summaries that people switch on one by one.
create function private.notification_topic(type text, is_shared boolean)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when type in ('member_joined', 'member_removed', 'invitation_accepted') then 'shared_members'
    when type = 'transaction_created' then 'shared_transactions'
    when type in ('split_updated', 'settlement_recorded') then 'shared_splits'
    when type = 'contribution_recorded' then 'shared_goals'
    when type like 'goal\_%' then case when is_shared then 'shared_goals' else 'goals' end
    when type like 'budget\_%' then case when is_shared then 'shared_budgets' else 'budgets' end
    when type like 'recurring\_%' then 'recurring'
    when type = 'receipt_read' then 'receipts'
  end;
$$;

-- One place for everything that writes a notification.
create function private.respect_notification_choices()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select from public.notification_settings s
    where s.user_id = new.user_id
      and private.notification_topic(new.type, new.space_id is not null) = any (s.muted)
  ) then
    return null;
  end if;
  return new;
end;
$$;

create trigger notifications_respect_choices
before insert on public.notifications
for each row execute function private.respect_notification_choices();

-- ------------------------------------------------------- personal messages

-- Tells one person something about their own records, once per key.
create function private.tell_person(
  person uuid,
  type text,
  text text,
  key text,
  entity uuid default null,
  amount bigint default null,
  from_date date default null,
  to_date date default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, text, dedupe_key, entity_id, amount, from_date, to_date)
  values (person, type, text, key, entity, amount, from_date, to_date)
  on conflict (user_id, dedupe_key) do nothing;
$$;

-- ₱1,234.50 out of 123450 centavos.
create function private.peso(centavos bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select '₱' || to_char(centavos / 100.0, 'FM999,999,999,990.00');
$$;

revoke execute on function private.notification_topic(text, boolean) from public;
revoke execute on function private.respect_notification_choices() from public;
revoke execute on function private.tell_person(uuid, text, text, text, uuid, bigint, date, date) from public;
revoke execute on function private.peso(bigint) from public;
