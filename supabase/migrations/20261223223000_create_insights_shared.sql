-- One space's insights, in the space's own currency. The answer is null for anyone who isn't an active member:
-- row level security would leave them with zeros, and zeros would look like a real answer.

-- The same rule as `private.effective_goal_entries`: a cancelled entry and its reversal are both left out.
create view private.effective_shared_goal_entries
with (security_invoker = true)
as
select e.id, e.space_id, e.goal_id, e.contributor_id, e.type, e.amount, e.entry_date, e.created_at
from public.shared_savings_goal_entries e
where e.reverses_id is null
  and not exists (select from public.shared_savings_goal_entries r where r.reverses_id = e.id);

grant select on private.effective_shared_goal_entries to authenticated;

create function public.insights_shared(
  space uuid, from_date date, to_date date, previous_from date, previous_to date
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with records as (
    -- The expense itself, never its splits or settlements, so nothing counts twice.
    select t.type, t.amount, t.category_id, t.occurred_on,
      t.occurred_on between from_date and to_date as is_current,
      t.occurred_on between previous_from and previous_to as is_previous
    from public.shared_transactions t
    where t.space_id = insights_shared.space and t.voided_at is null
      and t.occurred_on <= to_date
      and t.occurred_on >= least(previous_from, (date_trunc('month', to_date::timestamp) - interval '11 months')::date)
  ),
  entries as (
    select e.contributor_id, e.goal_id, e.type, e.amount, e.entry_date,
      e.entry_date between from_date and to_date as is_current,
      e.entry_date between previous_from and previous_to as is_previous
    from private.effective_shared_goal_entries e
    where e.space_id = insights_shared.space
  ),
  months as (
    select step::date as starts_on, (step + interval '1 month')::date as next_month
    from generate_series(
      date_trunc('month', to_date::timestamp) - interval '11 months', to_date::timestamp, interval '1 month'
    ) step
  )
  select jsonb_build_object(
    'current', (
      select jsonb_build_object(
        'income', coalesce(sum(amount) filter (where type = 'income'), 0)::bigint,
        'expenses', coalesce(sum(amount) filter (where type = 'expense'), 0)::bigint
      ) || (
        select jsonb_build_object(
          'contributions', coalesce(sum(amount) filter (where type = 'deposit'), 0)::bigint,
          'withdrawals', coalesce(sum(amount) filter (where type = 'withdrawal'), 0)::bigint
        )
        from entries where is_current
      )
      from records where is_current
    ),
    'previous', (
      select jsonb_build_object(
        'income', coalesce(sum(amount) filter (where type = 'income'), 0)::bigint,
        'expenses', coalesce(sum(amount) filter (where type = 'expense'), 0)::bigint
      ) || (
        select jsonb_build_object(
          'contributions', coalesce(sum(amount) filter (where type = 'deposit'), 0)::bigint,
          'withdrawals', coalesce(sum(amount) filter (where type = 'withdrawal'), 0)::bigint
        )
        from entries where is_previous
      )
      from records where is_previous
    ),
    'months', (
      select jsonb_agg(
        jsonb_build_object(
          'starts_on', m.starts_on, 'income', r.income, 'expenses', r.expenses,
          'contributions', e.contributions, 'withdrawals', e.withdrawals
        ) order by m.starts_on
      )
      from months m
      cross join lateral (
        select coalesce(sum(amount) filter (where type = 'income'), 0)::bigint as income,
          coalesce(sum(amount) filter (where type = 'expense'), 0)::bigint as expenses
        from records where occurred_on >= m.starts_on and occurred_on < m.next_month
      ) r
      cross join lateral (
        select coalesce(sum(amount) filter (where type = 'deposit'), 0)::bigint as contributions,
          coalesce(sum(amount) filter (where type = 'withdrawal'), 0)::bigint as withdrawals
        from entries where entry_date >= m.starts_on and entry_date < m.next_month and entry_date <= to_date
      ) e
    ),
    'categories', (
      select coalesce(jsonb_agg(g order by g.amount desc, g.previous desc, g.name), '[]')
      from (
        select c.id, c.name, c.icon, c.type,
          coalesce(sum(r.amount) filter (where r.is_current), 0)::bigint as amount,
          coalesce(sum(r.amount) filter (where r.is_previous), 0)::bigint as previous,
          count(*) filter (where r.is_current) as count
        from records r
        join public.transaction_categories c on c.id = r.category_id
        where r.is_current or r.is_previous
        group by c.id
      ) g
    ),
    -- Deposits only, for the names the page puts beside them. Null is someone whose account is gone.
    'members', (
      select coalesce(jsonb_agg(g), '[]')
      from (
        select contributor_id as id, sum(amount)::bigint as amount
        from entries where is_current and type = 'deposit'
        group by contributor_id
      ) g
    ),
    'goals', (
      select coalesce(jsonb_agg(g order by g.progress desc, g.balance desc, g.name), '[]')
      from (
        select s.id, s.name, s.status, s.target_amount, s.balance, s.remaining, s.progress
        from public.shared_goal_summaries s
        where s.space_id = insights_shared.space and s.archived_at is null
      ) g
    ),
    'budgets', (
      select coalesce(jsonb_agg(b order by b.starts_on desc, b.name, b.id), '[]')
      from (
        select s.id, s.name, s.category_id, s.category_name, s.category_icon, s.amount, s.spent, s.starts_on, s.ends_on
        from public.shared_budget_summaries s
        where s.space_id = insights_shared.space and s.archived_at is null and s.starts_on <= to_date and s.ends_on >= from_date
      ) b
    ),
    -- As it is today: what an expense's shares still owe whoever paid.
    'debts', (
      select jsonb_build_object(
        'open', coalesce(sum(d.amount), 0)::bigint,
        'i_owe', coalesce(sum(d.amount) filter (where d.from_member = (select auth.uid())), 0)::bigint,
        'owed_to_me', coalesce(sum(d.amount) filter (where d.to_member = (select auth.uid())), 0)::bigint
      )
      from public.shared_debts d where d.space_id = insights_shared.space
    )
  )
  where insights_shared.space in (select private.my_space_ids());
$$;

revoke execute on function public.insights_shared(uuid, date, date, date, date) from public, anon;
grant execute on function public.insights_shared(uuid, date, date, date, date) to authenticated;
