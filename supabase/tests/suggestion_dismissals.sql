-- Proves that what someone put away is their own business. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/suggestion_dismissals.sql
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
  ana uuid := gen_random_uuid();
  ben uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (ana, ana || '@pocket-e2e.dev', '{"full_name": "Ana Reyes"}'),
    (ben, ben || '@pocket-e2e.dev', '{"full_name": "Ben Cruz"}');

  perform pg_temp.act_as(ana);
  insert into public.suggestion_dismissals (key) values ('emergency'), ('goal:' || ana), ('budget-fit:' || ana || ':2026-11');
  perform pg_temp.refused('insert into public.suggestion_dismissals (key) values (''emergency'')', 'suggestion_dismissals_pkey');
  perform pg_temp.refused('insert into public.suggestion_dismissals (key) values (''My salary is 5'')', 'suggestion_dismissals_key_check');
  perform pg_temp.refused(
    format('insert into public.suggestion_dismissals (key, user_id) values (''emergency'', %L)', ben), 'permission denied'
  );
  perform pg_temp.refused('update public.suggestion_dismissals set key = ''goals-together''', 'permission denied');

  perform pg_temp.act_as(ben);
  assert (select count(*) from public.suggestion_dismissals) = 0, 'Ben sees what Ana put away';
  assert pg_temp.touched('delete from public.suggestion_dismissals') = 0, 'Ben brought Ana''s back';

  perform pg_temp.act_as(ana);
  assert pg_temp.touched('delete from public.suggestion_dismissals where key = ''emergency''') = 1, 'Ana can''t bring one back';

  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select count(*) from public.suggestion_dismissals', 'permission denied');
  perform set_config('role', 'postgres', true);
end;
$$;

select 'suggestion_dismissals: all checks passed' as result;
rollback;
