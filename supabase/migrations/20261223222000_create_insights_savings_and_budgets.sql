-- The Savings page of Insights. With a goal, everything on it is about that goal alone.
create function public.insights_savings(
  from_date date, to_date date, previous_from date, previous_to date, goal uuid default null
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with entries as (
    select e.id, e.goal_id, e.type, e.amount, e.entry_date, e.created_at,
      case e.type when 'deposit' then e.amount else -e.amount end as net,
      e.entry_date between from_date and to_date as is_current,
      e.entry_date between previous_from and previous_to as is_previous
    from private.effective_goal_entries e
    where insights_savings.goal is null or e.goal_id = insights_savings.goal
  )
  select jsonb_build_object(
    'current', (
      select jsonb_build_object(
        'contributions', coalesce(sum(amount) filter (where type = 'deposit'), 0)::bigint,
        'withdrawals', coalesce(sum(amount) filter (where type = 'withdrawal'), 0)::bigint,
        'contribution_count', count(*) filter (where type = 'deposit')
      )
      from entries where is_current
    ),
    'previous', (
      select jsonb_build_object(
        'contributions', coalesce(sum(amount) filter (where type = 'deposit'), 0)::bigint,
        'withdrawals', coalesce(sum(amount) filter (where type = 'withdrawal'), 0)::bigint,
        'contribution_count', count(*) filter (where type = 'deposit')
      )
      from entries where is_previous
    ),
    -- Twelve calendar months, each with what the goals held when it ended.
    'months', (
      select jsonb_agg(m order by m.starts_on)
      from (
        select step::date as starts_on,
          coalesce(sum(e.amount) filter (where e.type = 'deposit'), 0)::bigint as contributions,
          coalesce(sum(e.amount) filter (where e.type = 'withdrawal'), 0)::bigint as withdrawals,
          (
            coalesce(sum(sum(e.net)) over (order by step), 0)
            + (select coalesce(sum(b.net), 0) from entries b
               where b.entry_date < date_trunc('month', to_date::timestamp) - interval '11 months')
          )::bigint as balance
        from generate_series(
          date_trunc('month', to_date::timestamp) - interval '11 months', to_date::timestamp, interval '1 month'
        ) step
        left join entries e on e.entry_date >= step and e.entry_date < step + interval '1 month' and e.entry_date <= to_date
        group by step
      ) m
    ),
    'goals', (
      select coalesce(jsonb_agg(g order by g.progress desc, g.balance desc, g.name), '[]')
      from (
        select s.id, s.name, s.status, s.target_amount, s.target_date, s.balance, s.remaining, s.progress,
          coalesce(sum(e.amount) filter (where e.is_current and e.type = 'deposit'), 0)::bigint as contributions,
          coalesce(sum(e.amount) filter (where e.is_previous and e.type = 'deposit'), 0)::bigint as previous,
          -- For the pace: the last 90 days up to today, whatever the period.
          coalesce(sum(e.net) filter (where e.entry_date > public.today_in_manila() - 90), 0)::bigint as recent_net,
          min(e.entry_date) as first_on
        from public.savings_goal_summaries s
        left join entries e on e.goal_id = s.id
        where insights_savings.goal is null or s.id = insights_savings.goal
        group by s.id, s.name, s.status, s.target_amount, s.target_date, s.balance, s.remaining, s.progress
      ) g
    ),
    'recent', (
      select coalesce(jsonb_agg(to_jsonb(r) - 'created_at' order by r.day desc, r.created_at desc, r.id), '[]')
      from (
        select e.id, e.type as kind, g.name as title, null as detail, g.icon, g.id as goal_id, e.amount,
          e.entry_date as day, e.created_at
        from entries e
        join public.savings_goals g on g.id = e.goal_id
        where e.is_current
        order by e.entry_date desc, e.created_at desc
        limit 6
      ) r
    )
  );
$$;

-- The Budgets page. Each budget is measured over its own days, so spending is never cut off halfway a budget.
create function public.insights_budgets(from_date date, to_date date, category uuid default null)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with chosen as (
    select b.id, b.name, b.category_id, b.category_name, b.category_icon, b.amount, b.spent, b.starts_on, b.ends_on
    from public.budget_summaries b
    -- An archived budget can overlap an active one, which would count the same expense twice.
    where b.archived_at is null
      and (insights_budgets.category is null or b.category_id = insights_budgets.category)
      and b.starts_on <= to_date
      and (b.ends_on >= from_date or b.starts_on >= date_trunc('month', to_date::timestamp) - interval '11 months')
  )
  select jsonb_build_object(
    'budgets', (
      select coalesce(jsonb_agg(c order by c.starts_on desc, c.name, c.id), '[]') from chosen c where c.ends_on >= from_date
    ),
    -- Twelve calendar months. A budget belongs to the month it starts in.
    'months', (
      select jsonb_agg(m order by m.starts_on)
      from (
        select step::date as starts_on, coalesce(sum(c.amount), 0)::bigint as amount, coalesce(sum(c.spent), 0)::bigint as spent
        from generate_series(
          date_trunc('month', to_date::timestamp) - interval '11 months', to_date::timestamp, interval '1 month'
        ) step
        left join chosen c on c.starts_on >= step and c.starts_on < step + interval '1 month'
        group by step
      ) m
    )
  );
$$;

revoke execute on function public.insights_savings(date, date, date, date, uuid) from public, anon;
revoke execute on function public.insights_budgets(date, date, uuid) from public, anon;
grant execute on function public.insights_savings(date, date, date, date, uuid) to authenticated;
grant execute on function public.insights_budgets(date, date, uuid) to authenticated;
