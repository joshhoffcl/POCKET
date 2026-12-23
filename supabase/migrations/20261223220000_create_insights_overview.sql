-- Financial insights. Everything is added up here from the ledgers each time, so there is no stored total
-- that could go stale. Each page asks for one JSON document: its figures then come from the same moment,
-- and the API's limit on rows can't cut a long history short.
--
-- All of it runs with the caller's own rights, so row level security decides which records count.

-- A cancelled entry and the entry that cancels it are both left out. The reversal is dated the day someone
-- pressed the button, so counting the pair would show a withdrawal that never happened. What is left still
-- adds up to the goal's balance.
create view private.effective_goal_entries
with (security_invoker = true)
as
select e.id, e.goal_id, e.type, e.amount, e.entry_date, e.created_at
from public.savings_goal_entries e
where e.reverses_id is null
  and not exists (select from public.savings_goal_entries r where r.reverses_id = e.id);

grant select on private.effective_goal_entries to authenticated;

create function private.period_totals(from_date date, to_date date)
returns table (income bigint, expenses bigint, contributions bigint, withdrawals bigint, contribution_count int)
language sql
stable
set search_path = ''
as $$
  select t.income, t.expenses, e.contributions, e.withdrawals, e.contribution_count
  from public.transaction_totals(from_date, to_date) t
  cross join (
    select
      coalesce(sum(amount) filter (where type = 'deposit'), 0)::bigint as contributions,
      coalesce(sum(amount) filter (where type = 'withdrawal'), 0)::bigint as withdrawals,
      (count(*) filter (where type = 'deposit'))::int as contribution_count
    from private.effective_goal_entries
    where entry_date between from_date and to_date
  ) e;
$$;

-- One row for every day, month or year of the period, the empty ones too. Only days inside the period count.
create function private.cash_flow_series(from_date date, to_date date, bucket text)
returns table (starts_on date, income bigint, expenses bigint)
language sql
stable
set search_path = ''
as $$
  select
    step::date,
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0)::bigint,
    coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)::bigint
  from generate_series(
    date_trunc(bucket, from_date::timestamp), to_date::timestamp, ('1 ' || bucket)::interval
  ) step
  left join (
    select date_trunc(bucket, occurred_on::timestamp) as starts_at, type, sum(amount) as amount
    from public.financial_transactions
    where voided_at is null and occurred_on between from_date and to_date
    group by 1, 2
  ) t on t.starts_at = step
  group by step
  order by step;
$$;

create function public.insights_overview(
  from_date date, to_date date, previous_from date, previous_to date, bucket text
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'current', (select to_jsonb(p) from private.period_totals(from_date, to_date) p),
    'previous', (select to_jsonb(p) from private.period_totals(previous_from, previous_to) p),
    'series', (select jsonb_agg(s) from private.cash_flow_series(from_date, to_date, bucket) s),
    'goals', (
      select jsonb_build_object(
        'active', count(*) filter (where status = 'active'), 'completed', count(*) filter (where status = 'completed')
      )
      from public.savings_goal_summaries
    ),
    -- An archived budget can overlap an active one, which would count the same expense twice.
    'budgets', (
      select jsonb_build_object(
        'count', count(*), 'amount', coalesce(sum(amount), 0)::bigint, 'spent', coalesce(sum(spent), 0)::bigint
      )
      from public.budget_summaries
      where archived_at is null and starts_on <= to_date and ends_on >= from_date
    ),
    'recent', (
      select coalesce(jsonb_agg(to_jsonb(r) - 'created_at' order by r.day desc, r.created_at desc, r.id), '[]')
      from (
        (
          select t.id, t.type as kind, t.title, c.name as detail, c.icon, null::uuid as goal_id, t.amount,
            t.occurred_on as day, t.created_at
          from public.financial_transactions t
          join public.transaction_categories c on c.id = t.category_id
          where t.voided_at is null and t.occurred_on between from_date and to_date
          order by t.occurred_on desc, t.created_at desc
          limit 6
        )
        union all
        (
          select e.id, e.type, g.name, null, g.icon, g.id, e.amount, e.entry_date, e.created_at
          from private.effective_goal_entries e
          join public.savings_goals g on g.id = e.goal_id
          where e.entry_date between from_date and to_date
          order by e.entry_date desc, e.created_at desc
          limit 6
        )
        order by 8 desc, 9 desc
        limit 6
      ) r
    )
  );
$$;

revoke execute on function private.period_totals(date, date) from public;
revoke execute on function private.cash_flow_series(date, date, text) from public;
revoke execute on function public.insights_overview(date, date, date, date, text) from public, anon;
grant execute on function private.period_totals(date, date) to authenticated;
grant execute on function private.cash_flow_series(date, date, text) to authenticated;
grant execute on function public.insights_overview(date, date, date, date, text) to authenticated;
