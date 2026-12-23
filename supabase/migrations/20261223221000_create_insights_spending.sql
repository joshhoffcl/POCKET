-- The Income and expenses page of Insights. With a category, everything on it is about that category alone.
create function public.insights_spending(
  from_date date, to_date date, previous_from date, previous_to date, category uuid default null
)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with records as (
    select t.title, t.type, t.amount, t.category_id, t.occurred_on,
      t.occurred_on between from_date and to_date as is_current,
      t.occurred_on between previous_from and previous_to as is_previous,
      date_trunc('month', t.occurred_on::timestamp)::date as month
    from public.financial_transactions t
    where t.voided_at is null
      and (insights_spending.category is null or t.category_id = insights_spending.category)
      and t.occurred_on <= to_date
      -- Twelve calendar months for the history, or further back when the periods reach further.
      and t.occurred_on >= least(previous_from, (date_trunc('month', to_date::timestamp) - interval '11 months')::date)
  )
  select jsonb_build_object(
    'current', (
      select jsonb_build_object(
        'income', coalesce(sum(amount) filter (where type = 'income'), 0)::bigint,
        'expenses', coalesce(sum(amount) filter (where type = 'expense'), 0)::bigint,
        'count', count(*)
      )
      from records where is_current
    ),
    'previous', (
      select jsonb_build_object(
        'income', coalesce(sum(amount) filter (where type = 'income'), 0)::bigint,
        'expenses', coalesce(sum(amount) filter (where type = 'expense'), 0)::bigint,
        'count', count(*)
      )
      from records where is_previous
    ),
    'months', (
      select jsonb_agg(m order by m.starts_on)
      from (
        select step::date as starts_on,
          coalesce(sum(r.amount) filter (where r.type = 'income'), 0)::bigint as income,
          coalesce(sum(r.amount) filter (where r.type = 'expense'), 0)::bigint as expenses
        from generate_series(
          date_trunc('month', to_date::timestamp) - interval '11 months', to_date::timestamp, interval '1 month'
        ) step
        left join records r on r.month = step::date
        group by step
      ) m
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
    'days', (
      select jsonb_build_object('count', count(*), 'top', (jsonb_agg(d order by d.amount desc, d.day desc)) -> 0)
      from (
        select occurred_on as day, sum(amount)::bigint as amount
        from records
        where is_current and type = 'expense'
        group by occurred_on
      ) d
    ),
    -- The same name and category in at least three of the six calendar months that end with the period.
    'recurring', (
      select coalesce(jsonb_agg(g order by g.months desc, g.monthly desc, g.title), '[]')
      from (
        select (array_agg(btrim(r.title) order by r.occurred_on desc))[1] as title, c.name as category, c.icon,
          count(distinct r.month) as months,
          round(sum(r.amount) / count(distinct r.month))::bigint as monthly,
          max(r.occurred_on) as last_on
        from records r
        join public.transaction_categories c on c.id = r.category_id
        where r.type = 'expense' and r.month >= date_trunc('month', to_date::timestamp) - interval '5 months'
        group by lower(btrim(r.title)), c.id
        having count(distinct r.month) >= 3
        order by 4 desc, 5 desc, 1
        limit 8
      ) g
    )
  );
$$;

revoke execute on function public.insights_spending(date, date, date, date, uuid) from public, anon;
grant execute on function public.insights_spending(date, date, date, date, uuid) to authenticated;
