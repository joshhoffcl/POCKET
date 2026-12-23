-- Photos of receipts and what was read from them. A receipt is a draft until its owner checks and confirms it.
-- Only confirm_receipt() turns one into a transaction, so nothing read from a photo counts before that.

create table public.receipts (
  id uuid primary key,
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  image_hash text not null check (image_hash ~ '^[0-9a-f]{64}$'),
  -- What the AI read, checked by the app. Null until then, or when the owner fills everything in alone.
  reading jsonb check (jsonb_typeof(reading) = 'object' and octet_length(reading::text) <= 16000),
  tax bigint check (tax between 0 and 100000000000),
  reference text not null default '' check (char_length(reference) <= 60),
  transaction_id uuid unique,
  created_at timestamptz not null default now(),
  -- The transaction has to be the same person's.
  foreign key (transaction_id, owner_id) references public.financial_transactions (id, owner_id)
);

comment on column public.receipts.image_hash is 'SHA-256 of the stored photo, to notice the same photo again.';
comment on column public.receipts.transaction_id is 'Set by confirm_receipt. Null means the owner still has to check it.';

create index receipts_owner_idx on public.receipts (owner_id, created_at desc);

alter table public.receipts enable row level security;
revoke all on public.receipts from anon, authenticated;
grant select, delete on public.receipts to authenticated;
grant insert (id, image_hash) on public.receipts to authenticated;
grant update (reading, tax, reference, transaction_id) on public.receipts to authenticated;

create policy "Users can view their own receipts"
on public.receipts for select to authenticated
using ((select auth.uid()) = owner_id);

create policy "Users can add their own receipts"
on public.receipts for insert to authenticated
with check ((select auth.uid()) = owner_id);

create policy "Users can finish their own unconfirmed receipts"
on public.receipts for update to authenticated
using ((select auth.uid()) = owner_id and transaction_id is null)
with check ((select auth.uid()) = owner_id);

-- Deletes the photo and what was read. A transaction made from it stays.
create policy "Users can delete their own receipts"
on public.receipts for delete to authenticated
using ((select auth.uid()) = owner_id);

create function public.limit_waiting_receipts()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.receipts r where r.owner_id = new.owner_id and r.transaction_id is null) >= 20 then
    raise exception 'too_many_receipts';
  end if;
  return new;
end;
$$;

revoke execute on function public.limit_waiting_receipts() from public, anon, authenticated;

create trigger receipts_limit_waiting
before insert on public.receipts
for each row execute function public.limit_waiting_receipts();

-- ------------------------------------------------------------------ photos

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 1048576, array['image/jpeg']);

-- One photo per receipt, at <owner id>/<receipt id>. It can't be swapped for another one afterwards.
create policy "Users can view their own receipt photos"
on storage.objects for select to authenticated
using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "Users can add the photo of their own receipt"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'receipts'
  and exists (
    select from public.receipts r
    where r.owner_id = (select auth.uid()) and r.transaction_id is null
      and objects.name = r.owner_id::text || '/' || r.id::text
  )
);

create policy "Users can delete their own receipt photos"
on storage.objects for delete to authenticated
using (bucket_id = 'receipts' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- -------------------------------------------------------------- duplicates
-- What may be the same purchase. Only ever a warning. Runs with the caller's rights.

create function public.receipt_matches(
  receipt uuid,
  merchant text,
  amount bigint,
  occurred_on date,
  reference text
)
returns table (reason text, title text, matched_amount bigint, matched_on date)
language sql
stable
set search_path = ''
as $$
  with matches as (
    select
      case when other.image_hash = this.image_hash then 'photo' else 'reference' end as reason,
      t.id, t.title, t.amount, t.occurred_on
    from public.receipts this
    join public.receipts other on other.id <> this.id and (
      other.image_hash = this.image_hash
      or (receipt_matches.reference <> '' and lower(other.reference) = lower(receipt_matches.reference))
    )
    left join public.financial_transactions t on t.id = other.transaction_id
    where this.id = receipt_matches.receipt and t.voided_at is null
    union all
    select 'purchase', t.id, t.title, t.amount, t.occurred_on
    from public.financial_transactions t
    where t.type = 'expense' and t.voided_at is null and t.id <> receipt_matches.receipt
      and t.amount = receipt_matches.amount
      and (
        t.occurred_on = receipt_matches.occurred_on
        or (
          lower(btrim(t.title)) = lower(btrim(receipt_matches.merchant))
          and t.occurred_on between receipt_matches.occurred_on - 3 and receipt_matches.occurred_on + 3
        )
      )
  ),
  -- One line per transaction, with its strongest reason.
  ranked as (
    select m.*, row_number() over (
      partition by coalesce(m.id::text, m.reason)
      order by array_position(array['photo', 'reference', 'purchase'], m.reason)
    ) as place
    from matches m
  )
  select r.reason, r.title, r.amount, r.occurred_on from ranked r
  where r.place = 1
  order by array_position(array['photo', 'reference', 'purchase'], r.reason), r.occurred_on desc
  limit 5;
$$;

revoke execute on function public.receipt_matches(uuid, text, bigint, date, text) from public, anon;
grant execute on function public.receipt_matches(uuid, text, bigint, date, text) to authenticated;

-- ------------------------------------------------------------ confirmation
-- Records the expense and ties the receipt to it, both or neither. The transaction takes the receipt's id,
-- so confirming twice can't record it twice. Runs with the caller's rights and through every rule of the table.

create function public.confirm_receipt(
  receipt uuid,
  title text,
  amount bigint,
  category_id uuid,
  occurred_on date,
  payment_method text,
  pocket_id uuid,
  notes text,
  tax bigint,
  reference text
)
returns void
language plpgsql
set search_path = ''
as $$
begin
  insert into public.financial_transactions
    (id, type, title, amount, category_id, occurred_on, payment_method, pocket_id, notes)
  values (
    confirm_receipt.receipt, 'expense', confirm_receipt.title, confirm_receipt.amount, confirm_receipt.category_id,
    confirm_receipt.occurred_on, confirm_receipt.payment_method, confirm_receipt.pocket_id, confirm_receipt.notes
  );
  update public.receipts r
  set transaction_id = confirm_receipt.receipt, tax = confirm_receipt.tax, reference = confirm_receipt.reference
  where r.id = confirm_receipt.receipt and r.transaction_id is null;
  if not found then
    raise exception 'receipt_not_found';
  end if;
end;
$$;

revoke execute on function public.confirm_receipt(uuid, text, bigint, uuid, date, text, uuid, text, bigint, text) from public, anon;
grant execute on function public.confirm_receipt(uuid, text, bigint, uuid, date, text, uuid, text, bigint, text) to authenticated;
