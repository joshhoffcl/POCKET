-- Proves that nothing in the database is open to people it shouldn't be, whatever a later migration adds. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/exposure.sql
begin;

-- Fails with the names of whatever breaks a rule.
create function pg_temp.none(rule text, broken text[]) returns void language plpgsql as $$
begin
  if cardinality(broken) > 0 then
    raise exception 'FAILED: %: %', rule, array_to_string(broken, ', ');
  end if;
end;
$$;

create table public.exposure_probe (id int);

do $$
begin
  perform pg_temp.none('a new table starts closed', array(
    select who || ' has ' || what
    from unnest(array['anon', 'authenticated']) who, unnest(array['select', 'insert', 'update', 'delete']) what
    where has_table_privilege(who, 'public.exposure_probe', what)
  ));
  drop table public.exposure_probe;

  perform pg_temp.none('every table has Row Level Security', array(
    select relname from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity
  ));
  perform pg_temp.none('visitors have no right to any table, view or column', array(
    select relname from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('r', 'p', 'v', 'm')
      and has_any_column_privilege('anon', oid, 'select, insert, update, references')
  ));
  perform pg_temp.none('views follow the rules of who is asking', array(
    select relname from pg_class
    where relnamespace = 'public'::regnamespace and relkind in ('v', 'm')
      and not coalesce(reloptions && array['security_invoker=true', 'security_invoker=on'], false)
  ));
  perform pg_temp.none('visitors can run no function', array(
    select p.oid::regprocedure::text from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prorettype <> 'trigger'::regtype
      and has_schema_privilege('anon', p.pronamespace, 'usage') and has_function_privilege('anon', p.oid, 'execute')
  ));
  perform pg_temp.none('signed-in people can run every public function', array(
    select p.oid::regprocedure::text from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
      and not has_function_privilege('authenticated', p.oid, 'execute')
  ));
  perform pg_temp.none('nobody can touch a counter', array(
    select format('%s for %s', c.relname, who) from pg_class c, unnest(array['anon', 'authenticated']) who
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'S' and has_sequence_privilege(who, c.oid, 'usage, select, update')
  ));
  perform pg_temp.none('functions with more rights than their caller don''t trust the caller''s search path', array(
    select p.oid::regprocedure::text from pg_proc p
    where p.pronamespace in ('public'::regnamespace, 'private'::regnamespace) and p.prosecdef
      and not coalesce('search_path=""' = any (p.proconfig), false)
  ));
  perform pg_temp.none('nobody can change whose record it is', array(
    select format('%s.%s', c.relname, a.attname) from pg_class c join pg_attribute a on a.attrelid = c.oid
    where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped
      and a.attname in ('owner_id', 'user_id', 'created_by', 'space_id', 'actor_id')
      and has_column_privilege('authenticated', c.oid, a.attnum, 'update')
  ));
  perform pg_temp.none('money is kept in whole centavos', array(
    select format('%s.%s', table_name, column_name) from information_schema.columns
    where table_schema = 'public' and column_name ~ '^(amount|target_amount|share|tax|balance|spent|saved|settled|outstanding|remaining)$'
      and data_type <> 'bigint'
  ));
  perform pg_temp.none('stored photos are private', array(select id from storage.buckets where public));
end;
$$;

select 'exposure: all checks passed' as result;

rollback;
