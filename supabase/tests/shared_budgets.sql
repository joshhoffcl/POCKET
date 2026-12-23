-- Proves the rules for shared budgets. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/shared_budgets.sql
begin;

create function pg_temp.act_as(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end;
$$;

-- Runs a statement that must fail, and checks the reason.
create function pg_temp.refused(statement text, reason text) returns void language plpgsql as $$
begin
  begin
    execute statement;
  exception when others then
    if sqlerrm not like '%' || reason || '%' then
      raise exception 'FAILED: % was refused for the wrong reason: %', statement, sqlerrm;
    end if;
    return;
  end;
  raise exception 'FAILED: allowed %', statement;
end;
$$;

-- How many rows a statement changes.
create function pg_temp.touched(statement text) returns int language plpgsql as $$
declare
  changed int;
begin
  execute statement;
  get diagnostics changed = row_count;
  return changed;
end;
$$;

do $$
declare
  ana uuid := gen_random_uuid(); -- owner
  ben uuid := gen_random_uuid(); -- admin
  cara uuid := gen_random_uuid(); -- member
  dan uuid := gen_random_uuid(); -- viewer
  eve uuid := gen_random_uuid(); -- owns another space
  home uuid := gen_random_uuid();
  other uuid := gen_random_uuid();
  food uuid := gen_random_uuid();
  dinner uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where name = 'Dining');
  groceries uuid := (select id from public.transaction_categories where name = 'Groceries');
  gifts uuid := (select id from public.transaction_categories where name = 'Gifts');
  today date := public.today_in_manila();
  -- %L placeholders: space, category, amount, period, first day, last day
  budget text := 'insert into public.shared_budgets (space_id, name, category_id, amount, period, starts_on, ends_on) values (%L, ''Test'', %L, %L, %L, %L, %L)';
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data) values
    (ana, 'authenticated', 'authenticated', 'ana@bg.test', '{"full_name": "Ana Cruz"}'),
    (ben, 'authenticated', 'authenticated', 'ben@bg.test', '{"full_name": "Ben Reyes"}'),
    (cara, 'authenticated', 'authenticated', 'cara@bg.test', '{"full_name": "Cara Lim"}'),
    (dan, 'authenticated', 'authenticated', 'dan@bg.test', '{"full_name": "Dan Uy"}'),
    (eve, 'authenticated', 'authenticated', 'eve@bg.test', '{"full_name": "Eve Tan"}');
  perform pg_temp.act_as(eve);
  insert into public.shared_spaces (id, name, type) values (other, 'Other', 'custom');
  insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by) values (other, 'expense', 'Theirs', dining, today, 700000, eve);
  perform pg_temp.act_as(ana);
  insert into public.shared_spaces (id, name, type) values (home, 'Home', 'family');
  perform set_config('role', 'postgres', true);
  insert into public.shared_space_members (space_id, user_id, role) values (home, ben, 'admin'), (home, cara, 'member'), (home, dan, 'viewer'),
    -- In two spaces, so what she reads can mix them up.
    (other, cara, 'member');

  -- Owners and admins set limits. Members and viewers only see them
  perform pg_temp.act_as(ben);
  insert into public.shared_budgets (id, space_id, name, category_id, amount, period, starts_on, ends_on) values (food, home, 'Eating out', dining, 100000, 'weekly', today - 3, today + 3);
  assert (select created_by = ben from public.shared_budgets where id = food), 'who created it is on record';
  perform pg_temp.act_as(cara);
  perform pg_temp.refused(format(budget, home, groceries, 5, 'monthly', today, today), 'row-level security');
  assert pg_temp.touched('update public.shared_budgets set amount = 1') = 0, 'a member can''t change a limit';
  assert (select count(*) from public.shared_budget_summaries) = 1, 'but sees it';
  perform pg_temp.act_as(dan);
  perform pg_temp.refused(format(budget, home, groceries, 5, 'monthly', today, today), 'row-level security');
  assert pg_temp.touched('update public.shared_budgets set archived_at = now()') = 0, 'a viewer can''t archive';
  assert (select count(*) from public.shared_budget_summaries) = 1, 'but sees it too';
  perform pg_temp.act_as(eve);
  assert not exists (select from public.shared_budgets) and not exists (select from public.shared_budget_summaries), 'someone outside sees nothing';
  perform pg_temp.refused(format(budget, home, groceries, 5, 'monthly', today, today), 'row-level security');

  -- What a budget can be
  perform pg_temp.act_as(ana);
  perform pg_temp.refused(format(budget, home, dining, 5, 'custom', today + 3, today + 40), 'shared_budgets_no_overlap');
  perform pg_temp.refused(format(budget, home, groceries, 5, 'weekly', today, today + 7), 'period_length');
  perform pg_temp.refused(format(budget, home, groceries, 5, 'monthly', '2027-01-15', '2027-02-15'), 'period_length');
  perform pg_temp.refused(format(budget, home, groceries, 5, 'yearly', today, today), 'period_check');
  perform pg_temp.refused(format(budget, home, groceries, 5, 'custom', today, today - 1), 'dates_in_order');
  perform pg_temp.refused(format(budget, home, groceries, 0, 'custom', today, today), 'amount_check');
  perform pg_temp.refused(format(budget, home, gifts, 5, 'custom', today, today), 'category_id');
  perform pg_temp.refused('delete from public.shared_budgets', 'permission denied');
  perform pg_temp.refused(format('update public.shared_budgets set space_id = %L', other), 'permission denied');
  perform pg_temp.refused('update public.shared_budgets set created_by = null', 'permission denied');
  execute format(budget, home, dining, 5000, 'custom', today + 4, today + 100);
  execute format(budget, home, groceries, 5000, 'monthly', '2027-01-15', '2027-02-14');

  -- Spending: this space, this category, these days, each expense once and in full
  perform pg_temp.act_as(cara);
  insert into public.shared_transactions (id, space_id, type, title, category_id, occurred_on, amount, paid_by, split_method, split_member_ids) values
    (dinner, home, 'expense', 'Dinner', dining, today, 60000, ana, 'equal', array[ana, ben, cara]);
  insert into public.shared_transactions (space_id, type, title, category_id, occurred_on, amount, paid_by) values
    (home, 'expense', 'First day', dining, today - 3, 25000, cara),
    (home, 'expense', 'Day before', dining, today - 4, 1000, cara),
    (home, 'expense', 'Other category', groceries, today, 1000, ben),
    (home, 'income', 'Refund', gifts, today, 1000, ben);
  assert (select spent = 85000 and remaining = 15000 and share_used = 0.85 and status = 'current' from public.shared_budget_summaries where id = food), 'spending is added up from the space''s expenses';
  assert (select spender_ids @> array[ana, cara] and cardinality(spender_ids) = 2 from public.shared_budget_summaries where id = food), 'and says who paid';
  insert into public.shared_settlements (space_id, transaction_id, from_member, amount, settled_on) values (home, dinner, cara, 20000, today);
  assert (select spent from public.shared_budget_summaries where id = food) = 85000, 'settling changes nothing';
  update public.shared_settlements set cancelled_at = now();
  update public.shared_transactions set amount = 90000 where id = dinner;
  assert (select spent = 115000 and remaining = -15000 from public.shared_budget_summaries where id = food), 'an edited expense shows at once, over the limit too';
  update public.shared_transactions set voided_at = now() where id = dinner;
  assert (select spent = 25000 and spender_ids = array[cara] from public.shared_budget_summaries where id = food), 'a voided one counts for nothing';

  -- Changes are logged in words, and archiving keeps the record
  perform pg_temp.act_as(ana);
  update public.shared_budgets set amount = 120000, name = 'Restaurants', period = 'monthly' where id = food;
  assert (select changes = '{"name": {"from": "Eating out", "to": "Restaurants"}, "amount": {"from": 100000, "to": 120000}, "period": {"from": "weekly", "to": "monthly"}}' and actor_id = ana from public.shared_activity_logs where type = 'budget_updated'), 'the log says what changed';
  update public.shared_budgets set archived_at = now() where id = food;
  assert (select status = 'archived' and spent = 25000 from public.shared_budget_summaries where id = food), 'an archived budget keeps its history';
  execute format(budget, home, dining, 5000, 'weekly', today, today + 3);
  perform pg_temp.refused(format('update public.shared_budgets set archived_at = null where id = %L', food), 'shared_budgets_no_overlap');
  assert (select array_agg(type order by type) from public.shared_activity_logs where type like 'budget%') = array['budget_archived', 'budget_created', 'budget_created', 'budget_created', 'budget_created', 'budget_updated'], 'every step is logged once';

  update public.shared_spaces set archived_at = now() where id = home;
  perform pg_temp.refused(format(budget, home, groceries, 5, 'weekly', today, today), 'space_archived');
  perform pg_temp.refused('update public.shared_budgets set amount = 1', 'space_archived');
  update public.shared_spaces set archived_at = null where id = home;

  perform public.end_space_membership(home, ben);
  perform pg_temp.act_as(ben);
  assert not exists (select from public.shared_budgets), 'someone removed sees nothing';
  assert pg_temp.touched('update public.shared_budgets set amount = 1') = 0, 'and changes nothing';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select from public.shared_budgets', 'permission denied');
  perform pg_temp.refused('select from public.shared_budget_summaries', 'permission denied');

  perform set_config('role', 'postgres', true);
  delete from auth.users where id = ben;
  assert (select count(*) = 1 from public.shared_budgets where id = food and created_by is null), 'a budget outlives the account that made it';
end;
$$;

rollback;

select 'shared_budgets: all checks passed' as result;
