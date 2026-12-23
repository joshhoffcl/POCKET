-- Proves one user cannot reach another user's profile or photo. Rolls back, so it leaves nothing behind.
-- Run with: npx supabase db query --remote --file supabase/tests/profiles_isolation.sql
begin;

do $$
declare
  ana uuid := gen_random_uuid();
  ben uuid := gen_random_uuid();
  touched int;
begin
  insert into auth.users (id, aud, role, email, raw_user_meta_data) values
    (ana, 'authenticated', 'authenticated', 'ana@isolation.test', '{"full_name": "  Ana Cruz  "}'),
    (ben, 'authenticated', 'authenticated', 'ben@isolation.test', null);

  assert (select full_name from public.profiles where id = ana) = 'Ana Cruz', 'sign-up creates a trimmed profile';
  assert (select full_name from public.profiles where id = ben) = '', 'missing metadata does not block sign-up';

  update auth.users set email = 'ben.new@isolation.test' where id = ben;
  assert (select email from public.profiles where id = ben) = 'ben.new@isolation.test', 'email changes are copied';

  -- From here on, act as Ana through the API role.
  perform set_config('request.jwt.claims', json_build_object('sub', ana, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);

  assert (select array_agg(id) from public.profiles) = array[ana], 'Ana sees only her own profile';

  update public.profiles set full_name = 'Ana C.' where id = ana;
  get diagnostics touched = row_count;
  assert touched = 1, 'Ana can rename herself';

  update public.profiles set full_name = 'Hacked' where id = ben;
  get diagnostics touched = row_count;
  assert touched = 0, 'Ana cannot rename Ben';

  begin
    update public.profiles set id = ben where id = ana;
    raise exception 'FAILED: Ana changed her profile id';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.profiles set email = 'ben.new@isolation.test' where id = ana;
    raise exception 'FAILED: Ana changed her email copy';
  exception when insufficient_privilege then null;
  end;

  begin
    update public.profiles set avatar_url = ben::text || '/avatar' where id = ana;
    raise exception 'FAILED: Ana pointed her photo at Ben''s';
  exception when check_violation then null;
  end;

  begin
    insert into public.profiles (id) values (gen_random_uuid());
    raise exception 'FAILED: Ana created a profile';
  exception when insufficient_privilege then null;
  end;

  begin
    delete from public.profiles where id = ana;
    raise exception 'FAILED: Ana deleted a profile';
  exception when insufficient_privilege then null;
  end;

  insert into storage.objects (bucket_id, name) values ('avatars', ana::text || '/avatar');

  begin
    insert into storage.objects (bucket_id, name) values ('avatars', ben::text || '/avatar');
    raise exception 'FAILED: Ana uploaded Ben''s photo';
  exception when insufficient_privilege then null;
  end;

  begin
    insert into storage.objects (bucket_id, name) values ('avatars', ana::text || '/another');
    raise exception 'FAILED: Ana stored a second file';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claims', json_build_object('sub', ben, 'role', 'authenticated')::text, true);
  assert not exists (select from storage.objects where bucket_id = 'avatars'), 'Ben cannot see Ana''s photo';

  perform set_config('request.jwt.claims', '{"role": "anon"}', true);
  perform set_config('role', 'anon', true);
  begin
    perform 1 from public.profiles;
    raise exception 'FAILED: a signed-out visitor read profiles';
  exception when insufficient_privilege then null;
  end;
  assert not exists (select from storage.objects where bucket_id = 'avatars'), 'signed-out visitors see no photos';
end;
$$;

rollback;

select 'profiles_isolation: all checks passed' as result;
