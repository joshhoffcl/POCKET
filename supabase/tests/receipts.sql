-- Proves that receipts stay private and count only once confirmed. Rolls back.
-- Run with: npx supabase db query --remote --file supabase/tests/receipts.sql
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
  lunch uuid := gen_random_uuid();
  again uuid := gen_random_uuid();
  third uuid := gen_random_uuid();
  bens uuid := gen_random_uuid();
  dining uuid := (select id from public.transaction_categories where name = 'Dining');
  salary uuid := (select id from public.transaction_categories where name = 'Salary');
  day date := public.today_in_manila();
  photo text := repeat('a', 64);
  confirm text := 'select public.confirm_receipt(%L, %L, %s, %L, %L, null, null, '''', 1200, ''OR-1'')';
begin
  insert into auth.users (id, email, raw_user_meta_data) values
    (ana, ana || '@pocket-e2e.dev', '{"full_name": "Ana Reyes"}'),
    (ben, ben || '@pocket-e2e.dev', '{"full_name": "Ben Cruz"}');

  -- A new receipt is only a draft.
  perform pg_temp.act_as(ana);
  insert into public.receipts (id, image_hash) values (lunch, photo);
  update public.receipts set reading = '{"merchant": "Jollibee", "total": 25000}' where id = lunch;
  assert (select expenses from public.transaction_totals()) = 0, 'an unconfirmed receipt counts';
  assert (select count(*) from public.financial_transactions) = 0, 'an unconfirmed receipt made a transaction';
  perform pg_temp.refused(
    format('insert into public.receipts (id, image_hash, owner_id) values (gen_random_uuid(), %L, %L)', photo, ben), 'permission denied'
  );
  perform pg_temp.refused('insert into public.receipts (id, image_hash) values (gen_random_uuid(), ''nope'')', 'receipts_image_hash_check');
  perform pg_temp.refused('update public.receipts set reading = ''[]''', 'receipts_reading_check');
  perform pg_temp.refused('update public.receipts set image_hash = repeat(''b'', 64)', 'permission denied');

  -- Photos: only for one's own receipt, in one's own folder, never replaced.
  insert into storage.objects (bucket_id, name) values ('receipts', ana || '/' || lunch);
  perform pg_temp.refused(
    format('insert into storage.objects (bucket_id, name) values (''receipts'', %L)', ana || '/' || again), 'row-level security'
  );
  assert pg_temp.touched(format('update storage.objects set name = %L where bucket_id = ''receipts''', ana || '/x')) = 0, 'a photo was moved';

  -- Another person reaches none of it.
  perform pg_temp.act_as(ben);
  assert (select count(*) from public.receipts) = 0, 'Ben sees Ana''s receipt';
  assert (select count(*) from storage.objects where bucket_id = 'receipts') = 0, 'Ben sees Ana''s photo';
  assert pg_temp.touched('update public.receipts set reading = null') = 0, 'Ben changed Ana''s receipt';
  assert pg_temp.touched('delete from public.receipts') = 0, 'Ben deleted Ana''s receipt';
  perform pg_temp.refused(
    format('insert into storage.objects (bucket_id, name) values (''receipts'', %L)', ana || '/' || lunch), 'row-level security'
  );
  perform pg_temp.refused(format(confirm, lunch, 'Mine now', 100, dining, day), 'receipt_not_found');
  assert (select count(*) from public.financial_transactions) = 0, 'a refused confirmation left a transaction';
  insert into public.receipts (id, image_hash) values (bens, photo);
  assert (select count(*) from public.receipt_matches(bens, 'Jollibee', 25000, day, 'OR-1')) = 0, 'Ben learns of Ana''s receipt';

  -- Confirming follows the rules of every transaction.
  perform pg_temp.act_as(ana);
  perform pg_temp.refused(format(confirm, lunch, 'Lunch', 25000, salary, day), 'foreign key');
  perform pg_temp.refused(format(confirm, lunch, 'Lunch', 25000, dining, day + 1), 'future_date');
  perform pg_temp.refused(format(confirm, lunch, 'Lunch', 0, dining, day), 'amount_check');
  execute format(confirm, lunch, 'Jollibee', 25000, dining, day);
  assert (select expenses from public.transaction_totals()) = 25000, 'the confirmed expense doesn''t count';
  assert (select transaction_id = lunch and tax = 1200 and reference = 'OR-1' from public.receipts where id = lunch), 'the receipt isn''t tied';
  perform pg_temp.refused(format(confirm, lunch, 'Jollibee', 25000, dining, day), 'financial_transactions_pkey');
  assert (select count(*) from public.financial_transactions) = 1, 'confirmed twice';
  assert pg_temp.touched('update public.receipts set tax = 1, transaction_id = null') = 0, 'a confirmed receipt changed';

  -- Nobody else's transaction can be tied to a receipt.
  insert into public.financial_transactions (id, type, title, amount, category_id, occurred_on)
  values (bens, 'expense', 'Taxi', 9900, dining, day);
  perform pg_temp.act_as(ben);
  perform pg_temp.refused(format('update public.receipts set transaction_id = %L', bens), 'foreign key');

  -- Duplicates: the same photo, the same number, the same purchase.
  perform pg_temp.act_as(ana);
  insert into public.receipts (id, image_hash) values (again, photo), (third, repeat('c', 64));
  assert (select array_agg(reason) from public.receipt_matches(again, '', null, null, '')) = '{photo,photo}'
    or (select array_agg(reason) from public.receipt_matches(again, '', null, null, '')) = '{photo}', 'the same photo isn''t noticed';
  assert (select title from public.receipt_matches(again, '', null, null, '')) = 'Jollibee', 'the match has no title';
  assert (select array_agg(reason) from public.receipt_matches(third, '', null, null, 'or-1')) = '{reference}', 'the same number isn''t noticed';
  assert (select array_agg(reason) from public.receipt_matches(third, 'Else', 25000, day, '')) = '{purchase}', 'the same day and amount isn''t noticed';
  assert (select array_agg(reason) from public.receipt_matches(third, ' jollibee', 25000, day - 2, '')) = '{purchase}', 'the same shop and amount isn''t noticed';
  assert (select count(*) from public.receipt_matches(third, 'Else', 25000, day - 2, '')) = 0, 'another shop on another day is a match';
  assert (select count(*) from public.receipt_matches(third, 'Jollibee', 25001, day, 'OR-2')) = 0, 'another amount is a match';
  assert (select count(*) from public.receipt_matches(lunch, 'Jollibee', 25000, day, 'OR-1')) = 1, 'a receipt matches itself';
  -- A warning stops nothing, and a voided purchase isn't a duplicate.
  execute format(confirm, third, 'Jollibee', 25000, dining, day);
  update public.financial_transactions set voided_at = now();
  assert (select count(*) from public.receipt_matches(again, 'Jollibee', 25000, day, 'OR-1')) = 0, 'a voided purchase is a match';

  -- Deleting a receipt keeps its transaction.
  assert pg_temp.touched(format('delete from public.receipts where id = %L', third)) = 1, 'a receipt can''t be deleted';
  assert exists (select from public.financial_transactions where id = third), 'the transaction went with its receipt';

  -- At most 20 wait at once.
  insert into public.receipts (id, image_hash) select gen_random_uuid(), repeat('d', 64) from generate_series(1, 19);
  perform pg_temp.refused(format('insert into public.receipts (id, image_hash) values (gen_random_uuid(), %L)', photo), 'too_many_receipts');
  perform pg_temp.act_as(ben);
  insert into public.receipts (id, image_hash) values (gen_random_uuid(), photo);

  -- Without an account there is nothing.
  perform set_config('role', 'anon', true);
  perform pg_temp.refused('select count(*) from public.receipts', 'permission denied');
  perform pg_temp.refused('select * from public.receipt_matches(gen_random_uuid(), '''', 1, null, '''')', 'permission denied');
  perform set_config('role', 'postgres', true);
  assert (select not public from storage.buckets where id = 'receipts'), 'the photos are public';
end;
$$;

select 'receipts: all checks passed' as result;
rollback;
