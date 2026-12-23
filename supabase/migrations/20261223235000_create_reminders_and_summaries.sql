-- Reminders to save, deadlines that come close, and regular summaries, each only for people who want them.
-- One job an hour does all the scheduled work. It runs in the database, so no browser has to be open.

-- ------------------------------------------------------- savings reminders

create table public.savings_reminders (
  goal_id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  amount bigint check (amount between 1 and 100000000000),
  unit text not null check (unit in ('day', 'week', 'month')),
  starts_on date not null check (starts_on between '2000-01-01' and '2100-12-31'),
  -- Set by the database.
  next_on date not null,
  created_at timestamptz not null default now(),
  foreign key (goal_id, owner_id) references public.savings_goals (id, owner_id) on delete cascade
);

comment on column public.savings_reminders.amount is 'What the owner means to add each time, in centavos. Only shown, never recorded.';

create index savings_reminders_owner_idx on public.savings_reminders (owner_id);
create index savings_reminders_due_idx on public.savings_reminders (next_on);

alter table public.savings_reminders enable row level security;
revoke all on public.savings_reminders from anon, authenticated;
grant select, delete on public.savings_reminders to authenticated;
grant insert (goal_id, amount, unit, starts_on), update (goal_id, amount, unit, starts_on) on public.savings_reminders to authenticated;

create policy "Users can view their own savings reminders"
on public.savings_reminders for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can set their own savings reminders"
on public.savings_reminders for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can change their own savings reminders"
on public.savings_reminders for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

create policy "Users can delete their own savings reminders"
on public.savings_reminders for delete to authenticated
using ((select auth.uid()) = owner_id);

create function private.prepare_savings_reminder()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.next_on := private.occurrence(
    new.starts_on, 1, new.unit, private.steps_until(new.starts_on, 1, new.unit, public.today_in_manila())
  );
  return new;
end;
$$;

create trigger savings_reminders_prepare
before insert or update of unit, starts_on on public.savings_reminders
for each row execute function private.prepare_savings_reminder();

create function private.run_savings_reminders(on_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- One reminder, however many days were missed. None for a goal that is reached or archived.
  perform private.tell_person(
    r.owner_id, 'savings_reminder', format('Time to add to “%s”', g.name), format('save:%s:%s', r.goal_id, r.next_on),
    r.goal_id, r.amount
  )
  from public.savings_reminders r
  join public.savings_goal_summaries g on g.id = r.goal_id
  where r.next_on <= on_day and g.status = 'active';

  update public.savings_reminders r
  set next_on = private.occurrence(r.starts_on, 1, r.unit, private.steps_until(r.starts_on, 1, r.unit, on_day + 1))
  where r.next_on <= on_day;

  -- 30 days, 7 days and 1 day before a deadline. A goal made on that day or later isn't told about it.
  perform private.tell_person(
    g.owner_id, 'goal_deadline',
    format(
      '“%s” is due %s and still needs %s', s.name,
      case s.target_date - on_day when 0 then 'today' when 1 then 'tomorrow' else format('in %s days', s.target_date - on_day) end,
      private.peso(s.remaining)
    ),
    format('deadline:%s:%s:%s', s.id, s.target_date, step.days), s.id
  )
  from public.savings_goal_summaries s
  join public.savings_goals g on g.id = s.id
  cross join lateral (
    select min(d) as days from unnest(array[1, 7, 30]) d where s.target_date - on_day <= d
  ) step
  where s.status = 'active'
    and s.target_date >= on_day
    and (g.created_at at time zone 'Asia/Manila')::date < s.target_date - step.days;
end;
$$;

-- --------------------------------------------------------------- summaries

-- A row is a summary someone switched on.
create table public.summary_schedules (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('money', 'commitments', 'goals')),
  every text not null check (every in ('week', 'month')),
  created_at timestamptz not null default now(),
  primary key (user_id, kind, every)
);

alter table public.summary_schedules enable row level security;
revoke all on public.summary_schedules from anon, authenticated;
grant select, delete on public.summary_schedules to authenticated;
grant insert (kind, every) on public.summary_schedules to authenticated;

create policy "Users can view their own summary choices"
on public.summary_schedules for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can switch on their own summaries"
on public.summary_schedules for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can switch off their own summaries"
on public.summary_schedules for delete to authenticated
using ((select auth.uid()) = user_id);

-- Money and goals look back at the last whole week or month. Commitments look ahead at the one that just began.
create function private.write_summary(person uuid, kind text, every text, on_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  length interval := case every when 'week' then interval '1 week' else interval '1 month' end;
  first_day date := date_trunc(every, on_day::timestamp) - case when kind = 'commitments' then interval '0' else length end;
  last_day date := first_day + length - interval '1 day';
  days text := case every
    when 'week' then to_char(first_day, 'Mon FMDD') || ' – ' || to_char(last_day, 'Mon FMDD')
    else to_char(first_day, 'FMMonth')
  end;
  spent bigint;
  received bigint;
  planned integer;
  sentence text;
begin
  if kind = 'money' then
    select coalesce(sum(amount) filter (where type = 'expense'), 0), coalesce(sum(amount) filter (where type = 'income'), 0)
    into spent, received
    from public.financial_transactions
    where owner_id = person and voided_at is null and occurred_on between first_day and last_day;
    sentence := format('Your summary for %s: %s spent, %s received', days, private.peso(spent), private.peso(received));

  elsif kind = 'commitments' then
    select count(*), coalesce(sum(r.amount), 0) into planned, spent
    from public.recurring_transactions r
    cross join lateral generate_series(
      private.steps_until(r.starts_on, r.every, r.unit, first_day),
      private.steps_until(r.starts_on, r.every, r.unit, least(last_day, r.ends_on) + 1) - 1
    )
    where r.owner_id = person and r.type = 'expense' and r.paused_at is null;
    sentence := case planned
      when 0 then format('No recurring expenses are planned for %s', days)
      when 1 then format('1 recurring expense is planned for %s: %s', days, private.peso(spent))
      else format('%s recurring expenses are planned for %s, %s in total', planned, days, private.peso(spent))
    end;

  else
    select coalesce(sum(case e.type when 'deposit' then e.amount else -e.amount end), 0) into received
    from public.savings_goal_entries e
    where e.owner_id = person and e.entry_date between first_day and last_day;
    select count(*) into planned from public.savings_goal_summaries s
    join public.savings_goals g on g.id = s.id
    where g.owner_id = person and s.status = 'active';
    sentence := format(
      'Your goals in %s: %s %s, and %s', days, private.peso(abs(received)), case when received < 0 then 'taken out' else 'added' end,
      case planned when 0 then 'none left to reach' when 1 then '1 goal to go' else format('%s goals to go', planned) end
    );
  end if;

  perform private.tell_person(
    person, 'summary_' || kind, sentence, format('summary:%s:%s:%s', kind, every, first_day), from_date => first_day, to_date => last_day
  );
end;
$$;

create function private.run_summaries(on_day date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  choice public.summary_schedules;
begin
  for choice in
    select s.* from public.summary_schedules s
    -- Someone who switches one on in the middle of a week gets the first one after that week.
    where (s.created_at at time zone 'Asia/Manila')::date < date_trunc(s.every, on_day::timestamp)
      and not exists (
        select from public.notifications n
        where n.user_id = s.user_id
          and n.dedupe_key = format(
            'summary:%s:%s:%s', s.kind, s.every,
            (date_trunc(s.every, on_day::timestamp)
              - case when s.kind = 'commitments' then interval '0' else ('1 ' || s.every)::interval end)::date
          )
      )
  loop
    begin
      perform private.write_summary(choice.user_id, choice.kind, choice.every, on_day);
    exception when others then
      raise warning 'summary % for % failed (%)', choice.kind, choice.user_id, sqlstate;
    end;
  end loop;
end;
$$;

-- ----------------------------------------------------------------- the job

create function private.run_automation(on_day date default public.today_in_manila())
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- A run that takes longer than an hour is never overtaken by the next one.
  if not pg_try_advisory_xact_lock(hashtext('pocket.run_automation')) then
    return;
  end if;
  -- Each part stands alone. What fails is tried again an hour later. No names or amounts in the server's log.
  begin
    perform private.run_recurring(on_day);
  exception when others then
    raise warning 'recurring transactions failed (%)', sqlstate;
  end;
  begin
    perform private.run_savings_reminders(on_day);
  exception when others then
    raise warning 'savings reminders failed (%)', sqlstate;
  end;
  begin
    perform private.run_summaries(on_day);
  exception when others then
    raise warning 'summaries failed (%)', sqlstate;
  end;
end;
$$;

revoke execute on function private.prepare_savings_reminder() from public;
revoke execute on function private.run_savings_reminders(date) from public;
revoke execute on function private.write_summary(uuid, text, text, date) from public;
revoke execute on function private.run_summaries(date) from public;
revoke execute on function private.run_automation(date) from public;

-- Five past every hour. The first run after midnight in Manila does the new day's work.
select cron.schedule('run-automation', '5 * * * *', 'select private.run_automation()');
