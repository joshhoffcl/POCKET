-- People can take a copy of what they stored and delete their account.
--
-- What others would lose decides what happens to a Shared Space:
--   someone else is in it -> they keep its records, and the name on them becomes "Former member"
--   nobody else is in it  -> nobody could ever open it again, so it goes too

-- Once whoever paid is gone, `member_id = paid_by` compares two empty values and is never true, so their own share
-- started to count as unpaid. Everything else is as it was.
create or replace view public.shared_split_balances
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
    when s.member_id is not distinct from t.paid_by then s.share
    else (
      select coalesce(sum(x.amount), 0)::bigint from public.shared_settlements x
      where x.transaction_id = s.transaction_id and x.from_member is not distinct from s.member_id and x.cancelled_at is null
    )
  end as settled
) part;

-- Refuses unless the caller typed their password in the last five minutes, and leaves no space without an owner.
create function private.check_account_deletion()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  -- `amr` says how and when this session began. A stolen or forgotten one is older.
  if not exists (
    select from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]')) as proof
    where proof ->> 'method' = 'password'
      and to_timestamp((proof ->> 'timestamp')::bigint) > now() - interval '5 minutes'
  ) then
    raise exception 'password_needed';
  end if;
  if exists (
    select from public.shared_space_members mine
    join public.shared_space_members other
      on other.space_id = mine.space_id and other.user_id <> mine.user_id and other.status = 'active'
    where mine.user_id = auth.uid() and mine.role = 'owner'
  ) then
    raise exception 'owner_must_transfer';
  end if;
end;
$$;

-- Photos have to go through the Storage API, so the app removes these first. A space the caller owns counts as
-- theirs alone, because the check above passed.
create function private.account_files()
returns table (bucket text, path text)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.check_account_deletion();
  return query
  select o.bucket_id, o.name
  from storage.objects o
  where (o.bucket_id in ('avatars', 'goal-covers', 'receipts') and (storage.foldername(o.name))[1] = auth.uid()::text)
    or (o.bucket_id = 'space-covers' and (storage.foldername(o.name))[1] in (
      select m.space_id::text from public.shared_space_members m where m.user_id = auth.uid() and m.role = 'owner'
    ));
end;
$$;

create function private.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  my_name text := private.display_name(me);
  my_email text := (select lower(u.email) from auth.users u where u.id = me);
  only_mine uuid[];
begin
  -- The same rows that joining, leaving and handing over lock, so nobody can join a space while it goes.
  perform from public.shared_spaces s
  where s.id in (select m.space_id from public.shared_space_members m where m.user_id = me)
  order by s.id
  for update;

  if exists (select from private.account_files()) then
    raise exception 'files_left';
  end if;
  only_mine := array(select m.space_id from public.shared_space_members m where m.user_id = me and m.role = 'owner');

  delete from public.notifications where space_id = any (only_mine);
  delete from public.shared_activity_logs where space_id = any (only_mine);
  delete from public.shared_settlements where space_id = any (only_mine);
  delete from public.shared_expense_splits where space_id = any (only_mine);
  delete from public.shared_transactions where space_id = any (only_mine);
  delete from public.shared_budgets where space_id = any (only_mine);
  delete from public.shared_savings_goal_entries where space_id = any (only_mine);
  delete from public.shared_savings_goals where space_id = any (only_mine);
  delete from public.shared_space_invitations where space_id = any (only_mine);
  delete from public.shared_space_members where space_id = any (only_mine);
  delete from public.shared_spaces where id = any (only_mine);

  -- The others keep their records. Tell them, and take the name out of the sentences that spell it.
  perform
    private.cancel_invitations_from(m.space_id, me),
    private.log_activity(m.space_id, 'member_left', 'left this space', me)
  from public.shared_space_members m
  where m.user_id = me and m.status = 'active';

  update public.shared_activity_logs
  set description = left(
    overlay(description placing 'a former member' from position(my_name in description) for char_length(my_name)), 300)
  where subject_id = me and position(my_name in description) > 0;

  update public.notifications
  set text = left(overlay(text placing 'A former member' from position(my_name in text) for char_length(my_name)), 300)
  where actor_id = me and position(my_name in text) > 0;

  -- For news about a person, this is the person. No foreign key clears it.
  update public.shared_activity_logs set entity_id = null where entity_id = me;
  update public.notifications set entity_id = null where entity_id = me;

  delete from public.shared_space_invitations where email = my_email;

  -- Everything else that is theirs goes with the account.
  delete from auth.users where id = me;
end;
$$;

create function public.account_files()
returns table (bucket text, path text)
language sql
stable
security invoker
set search_path = ''
as $$ select * from private.account_files() $$;

create function public.delete_my_account()
returns void
language sql
security invoker
set search_path = ''
as $$ select private.delete_my_account() $$;

-- A copy of everything the caller stored. It runs with their own rights, so Row Level Security applies here too.
-- From a space it takes what they recorded or take part in, not what the others did among themselves.
create function public.export_my_data()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'exported_at', now(),
    'about_amounts',
      'Amounts are whole numbers in the smallest unit of the currency: 12345 means 123.45. Personal amounts are in PHP.',
    'profile', (select to_jsonb(r) from public.profiles r where r.id = me.id),
    'pockets', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.money_pockets r where r.owner_id = me.id),
    'pocket_entries', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.pocket_entries r where r.owner_id = me.id),
    'transactions', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_on, r.created_at), '[]')
      from public.financial_transactions r where r.owner_id = me.id),
    'recurring_transactions', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.recurring_transactions r where r.owner_id = me.id),
    'recurring_occurrences', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.due_on), '[]')
      from public.recurring_occurrences r where r.owner_id = me.id),
    'receipts', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.receipts r where r.owner_id = me.id),
    'savings_goals', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.savings_goals r where r.owner_id = me.id),
    'savings_goal_entries', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.savings_goal_entries r where r.owner_id = me.id),
    'savings_reminders', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.savings_reminders r where r.owner_id = me.id),
    'budgets', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.starts_on), '[]')
      from public.budgets r where r.owner_id = me.id),
    'changes_to_records', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.financial_audit_logs r where r.owner_id = me.id),
    'shared_spaces', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'space', to_jsonb(s),
        'membership', to_jsonb(m),
        'transactions', (
          select coalesce(jsonb_agg(to_jsonb(r) order by r.occurred_on, r.created_at), '[]')
          from public.shared_transactions r
          where r.space_id = s.id and (r.created_by = me.id or r.paid_by = me.id or exists (
            select from public.shared_expense_splits p where p.transaction_id = r.id and p.member_id = me.id
          ))),
        'my_shares', (
          select coalesce(jsonb_agg(to_jsonb(r)), '[]')
          from public.shared_expense_splits r where r.space_id = s.id and r.member_id = me.id),
        'settlements', (
          select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
          from public.shared_settlements r
          where r.space_id = s.id and (r.created_by = me.id or r.from_member = me.id or r.to_member = me.id)),
        'goal_entries', (
          select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
          from public.shared_savings_goal_entries r
          where r.space_id = s.id and (r.created_by = me.id or r.contributor_id = me.id)),
        'goals_i_created', (
          select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
          from public.shared_savings_goals r where r.space_id = s.id and r.created_by = me.id),
        'budgets_i_created', (
          select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
          from public.shared_budgets r where r.space_id = s.id and r.created_by = me.id)
      ) order by s.created_at), '[]')
      from public.shared_space_members m
      join public.shared_spaces s on s.id = m.space_id
      where m.user_id = me.id),
    'notifications', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.notifications r where r.user_id = me.id),
    'notification_settings', (select to_jsonb(r) from public.notification_settings r where r.user_id = me.id),
    'summary_schedules', (
      select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.summary_schedules r where r.user_id = me.id),
    'hidden_suggestions', (
      select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.suggestion_dismissals r where r.user_id = me.id),
    'ai_consents', (select coalesce(jsonb_agg(to_jsonb(r)), '[]') from public.ai_consents r where r.user_id = me.id),
    'ai_requests', (
      select coalesce(jsonb_agg(to_jsonb(r) order by r.created_at), '[]')
      from public.ai_requests r where r.user_id = me.id),
    'ai_chats', (
      select coalesce(jsonb_agg(to_jsonb(c) || jsonb_build_object('messages', (
        select coalesce(jsonb_agg(to_jsonb(r) order by r.position), '[]')
        from public.ai_messages r where r.conversation_id = c.id
      )) order by c.created_at), '[]')
      from public.ai_conversations c where c.user_id = me.id),
    'categories', (select jsonb_agg(to_jsonb(r) order by r.type, r.position) from public.transaction_categories r)
  )
  from (select auth.uid() as id) me;
$$;

revoke execute on function
  private.check_account_deletion(), private.account_files(), private.delete_my_account() from public;
revoke execute on function
  public.account_files(), public.delete_my_account(), public.export_my_data() from public, anon;
grant execute on function private.account_files(), private.delete_my_account() to authenticated;
grant execute on function
  public.account_files(), public.delete_my_account(), public.export_my_data() to authenticated;

-- Supabase opens every new table in `public` to everyone, visitors included, and each migration so far closed its
-- own. From here on a new one starts closed. `supabase/tests/exposure.sql` checks functions, which can't start closed.
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
