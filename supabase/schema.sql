-- مُداومة: الجداول والسياسات (شغّله مرة واحدة، وينفع تعيد تشغيله)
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

-- الصلاحيات للمستخدم المسجل بس. anon مالوش أي وصول للجداول.
grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.habits to authenticated;
grant select, insert, update, delete on table public.entries to authenticated;
revoke all on table public.habits from anon;
revoke all on table public.entries from anon;

-- من غير صلاحيات افتراضية عامة على الـschema: أي جدول جديد يتعمله grant بنفسه
alter default privileges in schema public revoke select, insert, update, delete on tables from anon, authenticated;

alter table public.habits enable row level security;
alter table public.entries enable row level security;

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

create table if not exists public.quran_progress (
  user_id uuid primary key references auth.users(id) on delete cascade,
  surah int not null,
  ayah int not null,
  page int not null default 1,
  juz int not null default 1,
  surah_name text not null default '',
  read_pages int not null default 0,
  updated_at timestamptz not null default now()
);

grant select, insert, update on table public.quran_progress to authenticated;
revoke all on table public.quran_progress from anon;
alter table public.quran_progress enable row level security;

drop policy if exists "own quran" on public.quran_progress;
create policy "own quran" on public.quran_progress
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
