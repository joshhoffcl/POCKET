-- Savings suggestions are worked out from the records every time, and never stored. This only remembers
-- which ones someone put away, so they can bring them back.

create table public.suggestion_dismissals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key ~ '^[a-z-]{1,30}(:[a-z0-9-]{1,40}){0,2}$'),
  dismissed_at timestamptz not null default now(),
  primary key (user_id, key)
);

alter table public.suggestion_dismissals enable row level security;
revoke all on public.suggestion_dismissals from anon, authenticated;
grant select, delete on public.suggestion_dismissals to authenticated;
grant insert (key) on public.suggestion_dismissals to authenticated;

create policy "Users can view what they put away"
on public.suggestion_dismissals for select to authenticated
using ((select auth.uid()) = user_id);

create policy "Users can put a suggestion away"
on public.suggestion_dismissals for insert to authenticated
with check ((select auth.uid()) = user_id);

create policy "Users can bring a suggestion back"
on public.suggestion_dismissals for delete to authenticated
using ((select auth.uid()) = user_id);
