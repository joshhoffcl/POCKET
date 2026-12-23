-- Proves consent, limits and privacy of the AI features. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/ai_access.sql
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
  cara uuid := gen_random_uuid();
  space uuid;
  chat uuid := gen_random_uuid();
  shared_chat uuid := gen_random_uuid();
  request uuid;
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (ana, ana || '@pocket-e2e.dev', '{"full_name": "Ana Reyes"}'),
    (ben, ben || '@pocket-e2e.dev', '{"full_name": "Ben Cruz"}'),
    (cara, cara || '@pocket-e2e.dev', '{"full_name": "Cara Santos"}');
  insert into public.shared_spaces (name, type, currency, created_by) values ('Barkada', 'friends', 'PHP', ana)
  returning id into space;
  insert into public.shared_space_members (space_id, user_id, role) values (space, ben, 'viewer');

  -- Nothing is allowed until someone says yes, to each part of it.
  perform pg_temp.act_as(ana);
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{}'', 1::smallint)', 'ai_not_allowed');
  insert into public.ai_consents (feature, version) values ('assistant', 1);
  request := public.begin_ai_request('assistant', '{}', 1::smallint);
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{shared}'', 1::smallint)', 'ai_not_allowed');
  perform pg_temp.refused('select public.begin_ai_request(''receipts'', ''{}'', 1::smallint)', 'ai_not_allowed');
  -- New wording asks again.
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{}'', 2::smallint)', 'ai_not_allowed');
  perform pg_temp.refused(
    format('insert into public.ai_consents (user_id, feature, version) values (%L, ''assistant'', 1)', ben), 'permission denied'
  );
  perform pg_temp.refused('update public.ai_consents set version = 5', 'permission denied');

  -- One person's yes and use mean nothing for another.
  perform pg_temp.act_as(ben);
  assert (select count(*) from public.ai_consents) = 0, 'Ben sees Ana''s choices';
  assert (select count(*) from public.ai_requests) = 0, 'Ben sees Ana''s use';
  assert pg_temp.touched('delete from public.ai_consents') = 0, 'Ben withdrew for Ana';
  perform public.finish_ai_request(request, true, 9, 9);
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{}'', 1::smallint)', 'ai_not_allowed');

  perform pg_temp.act_as(ana);
  assert (select status from public.ai_requests where id = request) = 'started', 'Ben finished Ana''s request';
  perform public.finish_ai_request(request, true, 1200, 80);
  assert (select status || input_tokens || output_tokens from public.ai_requests where id = request) = 'answered120080',
    'the request is not recorded as answered';
  perform public.finish_ai_request(request, false, 0, 0);
  assert (select status from public.ai_requests where id = request) = 'answered', 'a request was finished twice';
  perform pg_temp.refused(
    format('insert into public.ai_requests (user_id, feature) values (%L, ''assistant'')', ana), 'permission denied'
  );
  perform pg_temp.refused('delete from public.ai_requests', 'permission denied');
  perform pg_temp.refused('update public.ai_requests set created_at = now() - interval ''2 days''', 'permission denied');

  -- Eight a minute.
  for i in 2..8 loop
    perform public.begin_ai_request('assistant', '{}', 1::smallint);
  end loop;
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{}'', 1::smallint)', 'ai_too_fast');

  -- A hundred in 24 hours.
  perform set_config('role', 'postgres', true);
  update public.ai_requests set created_at = created_at - interval '2 minutes' where user_id = ana;
  insert into public.ai_requests (user_id, feature, created_at)
  select ana, 'assistant', now() - interval '3 hours' from generate_series(1, 91);
  perform pg_temp.act_as(ana);
  perform public.begin_ai_request('assistant', '{}', 1::smallint);
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{}'', 1::smallint)', 'ai_daily_limit');

  -- Withdrawing works at once.
  delete from public.ai_consents where feature = 'assistant';
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{}'', 1::smallint)', 'ai_not_allowed');

  -- Chats belong to one person.
  insert into public.ai_conversations (id, title) values (chat, 'How much did I spend?');
  insert into public.ai_messages (conversation_id, role, text) values
    (chat, 'user', 'How much did I spend?'), (chat, 'assistant', 'You spent ₱100.00.');
  assert (select array_agg(role order by position) from public.ai_messages) = '{user,assistant}', 'messages are out of order';
  perform pg_temp.refused(
    format('insert into public.ai_messages (conversation_id, role, text, details) values (%L, ''user'', ''x'', ''{}'')', chat),
    'violates check constraint'
  );
  perform pg_temp.refused('update public.ai_messages set text = ''changed''', 'permission denied');
  perform pg_temp.refused(
    format('insert into public.ai_conversations (user_id, title) values (%L, ''x'')', ben), 'permission denied'
  );
  insert into public.ai_conversations (id, space_id, title) values (shared_chat, space, 'Our goal');
  perform pg_temp.act_as(ben);
  assert (select count(*) from public.ai_conversations) = 0, 'Ben sees Ana''s chats';
  assert (select count(*) from public.ai_messages) = 0, 'Ben reads Ana''s chats';
  assert pg_temp.touched('delete from public.ai_conversations') = 0, 'Ben deleted Ana''s chats';
  perform pg_temp.refused(
    format('insert into public.ai_messages (conversation_id, role, text) values (%L, ''assistant'', ''x'')', chat),
    'row-level security'
  );

  -- A space's chat needs a membership, to start and to keep reading.
  perform pg_temp.act_as(cara);
  perform pg_temp.refused(
    format('insert into public.ai_conversations (space_id, title) values (%L, ''x'')', space), 'row-level security'
  );
  perform pg_temp.act_as(ben);
  shared_chat := gen_random_uuid();
  insert into public.ai_conversations (id, space_id, title) values (shared_chat, space, 'Trip money');
  insert into public.ai_messages (conversation_id, role, text) values (shared_chat, 'user', 'Trip money');
  assert (select count(*) from public.ai_messages) = 1, 'a member can''t read their chat';
  perform public.end_space_membership(space, ben);
  assert (select count(*) from public.ai_messages) = 0, 'someone who left still reads the space''s chat';
  perform pg_temp.refused(
    format('insert into public.ai_messages (conversation_id, role, text) values (%L, ''user'', ''x'')', shared_chat),
    'row-level security'
  );
  assert pg_temp.touched('delete from public.ai_conversations') = 1, 'someone who left can''t delete their chat';

  -- Old chats and counts go away, newer ones stay.
  perform set_config('role', 'postgres', true);
  update public.ai_conversations set updated_at = now() - interval '91 days' where id = chat;
  insert into public.ai_requests (user_id, feature, created_at) values (ana, 'assistant', now() - interval '91 days');
  perform private.forget_old_ai_data();
  assert not exists (select from public.ai_conversations where id = chat), 'an old chat is still there';
  assert not exists (select from public.ai_messages where conversation_id = chat), 'an old chat''s messages are still there';
  assert exists (select from public.ai_conversations where user_id = ana), 'a new chat was deleted';
  assert (select count(*) from public.ai_requests where user_id = ana) = 100, 'the wrong requests were deleted';
  assert exists (select from cron.job where jobname = 'forget-old-ai-data' and active), 'the nightly job is missing';

  -- Visitors and signed-in people can't reach the job, and visitors can't reach anything.
  perform pg_temp.act_as(ana);
  perform pg_temp.refused('select private.forget_old_ai_data()', 'permission denied');
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select * from public.ai_conversations', 'permission denied');
  perform pg_temp.refused('select public.begin_ai_request(''assistant'', ''{}'', 1::smallint)', 'permission denied');
end;
$$;

select 'ai_access: all checks passed' as result;
rollback;
