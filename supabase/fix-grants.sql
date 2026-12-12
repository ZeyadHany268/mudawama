-- تصحيح الصلاحيات على مشروع اتشغّل عليه السكريبت القديم.
-- آمن إنه يتشغّل أكتر من مرة، ومش بيلمس أي جدول تاني ومش بيمسح أي بيانات.
revoke all on table public.habits from anon;
revoke all on table public.entries from anon;
revoke all on table public.quran_progress from anon;

alter default privileges in schema public revoke select, insert, update, delete on tables from anon, authenticated;

grant usage on schema public to authenticated;
grant select, insert, update, delete on table public.habits to authenticated;
grant select, insert, update, delete on table public.entries to authenticated;
grant select, insert, update on table public.quran_progress to authenticated;

alter table public.habits enable row level security;
alter table public.entries enable row level security;
alter table public.quran_progress enable row level security;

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

drop policy if exists "own quran" on public.quran_progress;
create policy "own quran" on public.quran_progress
  for all to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- عمود عدد صفحات الورد (للمشاريع اللي اتعملت قبل الإضافة دي)
alter table public.quran_progress add column if not exists read_pages int not null default 0;
