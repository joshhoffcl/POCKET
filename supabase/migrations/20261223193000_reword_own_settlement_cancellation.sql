-- Someone who cancels their own settlement "cancelled their settlement", not "cancelled Ben Reyes's settlement".

create or replace function private.log_shared_settlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  title text := (select t.title from public.shared_transactions t where t.id = new.transaction_id);
  is_mine boolean := new.from_member is not distinct from auth.uid();
  other uuid := case when is_mine then new.to_member else new.from_member end;
begin
  if tg_op = 'INSERT' then
    perform private.log_activity(
      new.space_id, 'settlement_recorded',
      case when is_mine
        then format('settled with %s for “%s”', private.display_name(other), title)
        else format('marked %s’s share of “%s” as settled', private.display_name(other), title)
      end,
      new.transaction_id, other, new.amount
    );
  elsif new.cancelled_at is not null then
    perform private.log_activity(
      new.space_id, 'settlement_cancelled',
      format('cancelled %s settlement for “%s”', case when is_mine then 'their' else private.display_name(other) || '’s' end, title),
      new.transaction_id, other, new.amount
    );
  end if;
  return null;
end;
$$;
