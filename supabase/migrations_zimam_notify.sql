-- زِمام: الإشعارات (تُطبّق عند النشر)
create table if not exists public.zm_push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.zm_push_subs enable row level security;
create policy "zm_push_subs_select_own" on public.zm_push_subs for select to authenticated using ((select auth.uid()) = user_id);
create policy "zm_push_subs_insert_own" on public.zm_push_subs for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "zm_push_subs_update_own" on public.zm_push_subs for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "zm_push_subs_delete_own" on public.zm_push_subs for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists zm_push_subs_user_idx on public.zm_push_subs(user_id);
-- server-only tables: RLS on and no policies, so only the service role can touch them
create table if not exists public.zm_notify_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.zm_notify_log enable row level security;
create table if not exists public.zm_config (key text primary key, value text not null);
alter table public.zm_config enable row level security;
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;
