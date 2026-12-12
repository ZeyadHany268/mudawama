-- مُداومة: الجداول والصلاحيات والسياسات (شغّله مرة واحدة، وينفع تعيد تشغيله)
create table if not exists public.habits (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  kind text not null default 'custom',
  icon text not null default '',
  color text not null default '#34d399',
  target int not null default 1,
  sort int not null default 0,
  archived boolean not null default false,
  deleted boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.entries (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  habit_id text not null,
  date date not null,
  value int not null default 0,
  deleted boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 1) استخدام الـschema
grant usage on schema public to anon, authenticated;

-- 2) صلاحيات الجداول (RLS هي اللي بتحدد الصفوف)
grant select, insert, update, delete on table public.habits to anon, authenticated;
grant select, insert, update, delete on table public.entries to anon, authenticated;

-- 3) نفس الصلاحيات لأي جدول جديد في نفس الـschema
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated;

-- 4) تفعيل RLS
alter table public.habits enable row level security;
alter table public.entries enable row level security;

-- 5) السياسات: المستخدم المسجل بيشوف ويكتب صفوفه بس
drop policy if exists "own habits" on public.habits;
create policy "own habits" on public.habits
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "own entries" on public.entries;
create policy "own entries" on public.entries
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create index if not exists habits_user_idx on public.habits(user_id);
create index if not exists entries_user_idx on public.entries(user_id);
