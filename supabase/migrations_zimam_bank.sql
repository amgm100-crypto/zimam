-- زِمام: ربط رسائل البنك (تُطبّق عند النشر)
-- مفتاح الربط: يُحفظ الـ hash فقط، مفتاح واحد لكل حساب
create table if not exists public.zm_bank_keys (
  user_id uuid primary key references auth.users(id) on delete cascade,
  key_hash text not null unique,
  created_at timestamptz not null default now(),
  last_used timestamptz,
  day text,
  calls int not null default 0
);
alter table public.zm_bank_keys enable row level security;
create policy "zm_bank_keys_select_own" on public.zm_bank_keys for select to authenticated using ((select auth.uid()) = user_id);
create policy "zm_bank_keys_insert_own" on public.zm_bank_keys for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "zm_bank_keys_delete_own" on public.zm_bank_keys for delete to authenticated using ((select auth.uid()) = user_id);

-- صندوق وارد العمليات: الخادم وحده يضيف، وصاحب الحساب يقرأ ويستلم ويحذف
create table if not exists public.zm_bank_inbox (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  hash text not null,
  status text not null default 'new' check (status in ('new','done','ignored')),
  kind text check (kind in ('expense','income','unknown')),
  ttype text,
  amount numeric(14,2),
  currency text,
  title text,
  cat text,
  date date,
  bank text,
  note text,
  created_at timestamptz not null default now(),
  unique (user_id, hash)
);
alter table public.zm_bank_inbox enable row level security;
create policy "zm_bank_inbox_select_own" on public.zm_bank_inbox for select to authenticated using ((select auth.uid()) = user_id);
create policy "zm_bank_inbox_update_own" on public.zm_bank_inbox for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "zm_bank_inbox_delete_own" on public.zm_bank_inbox for delete to authenticated using ((select auth.uid()) = user_id);
create index if not exists zm_bank_inbox_new_idx on public.zm_bank_inbox(user_id) where status = 'new';
