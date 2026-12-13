import type { Entry, Habit } from './types';
import { useSyncExternalStore } from 'react';

import { dedupeDefaultHabits, getState, replaceAll, updateSettings, setPushHook } from './store';
import { BACKEND } from './config';
import * as db from './db';

const SESSION_KEY = 'mudawama.session.v1';
const PAGE = 500;

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number;
  user_id: string;
  email: string;
}

export const SETUP_SQL = `-- مُداومة: الجداول والسياسات (شغّله مرة واحدة، وينفع تعيد تشغيله)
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
  with check (auth.uid() = user_id);`;

function cfg() {
  const local = getState().settings.sync;
  // A value saved by an older build wins, so an existing install keeps working.
  if (local.url && local.anonKey) return local;
  return { url: BACKEND.url, anonKey: BACKEND.key, email: local.email };
}

export function isConfigured(): boolean {
  const c = cfg();
  return Boolean(c.url && c.anonKey);
}

export function loadSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}

function saveSession(session: Session | null) {
  try {
    if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    /* storage may be unavailable */
  }
}

export function signedInEmail(): string | null {
  return loadSession()?.email ?? null;
}

export function syncConfig(): { url: string; anonKey: string } {
  return cfg();
}

function base(): string {
  return cfg().url.replace(/\/+$/, '');
}

function headers(session?: Session | null): Record<string, string> {
  const h: Record<string, string> = {
    apikey: cfg().anonKey,
    'Content-Type': 'application/json'
  };
  if (session?.access_token) h.Authorization = `Bearer ${session.access_token}`;
  return h;
}

async function readError(res: Response): Promise<string> {
  const text = await res.text().catch(() => '');
  try {
    const json = JSON.parse(text) as { msg?: string; message?: string; error_description?: string; error?: string };
    return json.msg || json.message || json.error_description || json.error || text.slice(0, 200);
  } catch {
    return text.slice(0, 200) || `HTTP ${res.status}`;
  }
}

async function authCall(path: string, body: unknown): Promise<Response> {
  return fetch(`${base()}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: cfg().anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

interface AuthResponse {
  access_token?: string;
  refresh_token?: string;
  expires_in?: number;
  user?: { id: string; email?: string };
  msg?: string;
}

export async function signIn(email: string, password: string): Promise<Session> {
  const res = await authCall('token?grant_type=password', { email, password });
  if (!res.ok) throw new Error(await readError(res));
  const data = (await res.json()) as AuthResponse;
  if (!data.access_token || !data.user) throw new Error('الرد مفيهوش توكن');
  const session: Session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? '',
    expires_at: Date.now() + (data.expires_in ?? 3600) * 1000,
    user_id: data.user.id,
    email: data.user.email ?? email
  };
  saveSession(session);
  return session;
}

export async function signUp(email: string, password: string): Promise<string> {
  const res = await authCall('signup', { email, password });
  if (!res.ok) throw new Error(await readError(res));
  const data = (await res.json()) as AuthResponse;
  if (data.access_token && data.user) {
    saveSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token ?? '',
      expires_at: Date.now() + (data.expires_in ?? 3600) * 1000,
      user_id: data.user.id,
      email: data.user.email ?? email
    });
    return 'اتعمل الحساب ودخلت على طول.';
  }
  return 'اتعمل الحساب. محتاج تأكد الإيميل من اللينك اللي وصلك، وبعدها ادخل بالإيميل والباسورد.';
}

async function refresh(session: Session): Promise<Session | null> {
  if (!session.refresh_token) return null;
  const res = await authCall('token?grant_type=refresh_token', { refresh_token: session.refresh_token });
  if (!res.ok) return null;
  const data = (await res.json()) as AuthResponse;
  if (!data.access_token || !data.user) return null;
  const next: Session = {
    access_token: data.access_token,
    refresh_token: data.refresh_token ?? session.refresh_token,
    expires_at: Date.now() + (data.expires_in ?? 3600) * 1000,
    user_id: data.user.id,
    email: data.user.email ?? session.email
  };
  saveSession(next);
  return next;
}

async function ensureSession(): Promise<Session> {
  const current = loadSession();
  if (!current) throw new Error('مش مسجل دخول');
  if (current.expires_at - Date.now() > 60_000) return current;
  const next = await refresh(current);
  if (!next) throw new Error('الجلسة خلصت، ادخل تاني');
  return next;
}

export function signOut(): void {
  saveSession(null);
}

interface HabitRow {
  id: string;
  name: string;
  kind: string;
  icon: string;
  color: string;
  target: number;
  sort: number;
  archived: boolean;
  deleted: boolean;
  created_at: string;
  updated_at: string;
}

interface QuranRow {
  user_id: string;
  surah: number;
  ayah: number;
  page: number;
  juz: number;
  surah_name: string;
  read_pages: number | null;
  updated_at: string;
}

interface EntryRow {
  id: string;
  habit_id: string;
  date: string;
  value: number;
  deleted: boolean;
  updated_at: string;
}

async function fetchAll<T>(table: string, session: Session): Promise<T[]> {
  const out: T[] = [];
  let offset = 0;
  for (;;) {
    const res = await fetch(`${base()}/rest/v1/${table}?select=*&order=updated_at.asc&limit=${PAGE}&offset=${offset}`, {
      headers: headers(session)
    });
    if (!res.ok) throw new Error(await readError(res));
    const rows = (await res.json()) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
    offset += PAGE;
  }
  return out;
}

async function pushRows(table: string, rows: unknown[], session: Session, conflict = 'id'): Promise<void> {
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    const res = await fetch(`${base()}/rest/v1/${table}?on_conflict=${conflict}`, {
      method: 'POST',
      headers: { ...headers(session), Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify(chunk)
    });
    if (!res.ok) throw new Error(await readError(res));
  }
}

export interface SyncResult {
  pushed: number;
  pulled: number;
  at: string;
}

let syncing = false;

export interface SyncRows {
  habitRows: Record<string, unknown>[];
  entryRows: Record<string, unknown>[];
  quranRow: Record<string, unknown> | null;
}

/** نفس الصفوف اللي بتترفع للسيرفر، عشان الشغل في الخلفية يرفع نفس الحاجة بالظبط. */
export function buildRows(habits: Habit[], entries: Entry[], session: Session): SyncRows {
  const habitRows = habits.map((h) => ({
    id: h.id,
    user_id: session.user_id,
    name: h.name,
    kind: h.kind,
    icon: h.icon,
    color: h.color,
    target: h.target,
    sort: h.sort,
    archived: h.archived,
    deleted: h.deleted,
    created_at: h.createdAt,
    updated_at: h.updatedAt
  }));
  const entryRows = entries.map((e) => ({
    id: e.id,
    user_id: session.user_id,
    habit_id: e.habitId,
    date: e.date,
    value: e.value,
    deleted: e.deleted,
    updated_at: e.updatedAt
  }));
  const quran = getState().settings.quran;
  const quranRow = quran
    ? {
        user_id: session.user_id,
        surah: quran.surah,
        ayah: quran.ayah,
        page: quran.page,
        juz: quran.juz,
        surah_name: quran.surahName,
        read_pages: quran.readPages ?? 0,
        updated_at: quran.updatedAt
      }
    : null;
  return { habitRows, entryRows, quranRow };
}

export async function syncNow(): Promise<SyncResult> {
  if (!isConfigured()) throw new Error('مفيش إعدادات مزامنة');
  if (syncing) throw new Error('فيه مزامنة شغالة دلوقتي');
  syncing = true;
  try {
    const session = await ensureSession();
    const state = getState();

    const [remoteHabits, remoteEntries, remoteQuran] = await Promise.all([
      fetchAll<HabitRow>('habits', session),
      fetchAll<EntryRow>('entries', session),
      fetchAll<QuranRow>('quran_progress', session)
    ]);

    const quranRow = remoteQuran[0];
    if (quranRow) {
      const localQuran = getState().settings.quran;
      if (!localQuran || new Date(quranRow.updated_at).getTime() > new Date(localQuran.updatedAt).getTime()) {
        await updateSettings({
          quran: {
            surah: quranRow.surah,
            ayah: quranRow.ayah,
            page: quranRow.page,
            juz: quranRow.juz,
            surahName: quranRow.surah_name,
            readPages: quranRow.read_pages ?? 0,
            updatedAt: quranRow.updated_at
          }
        });
      }
    }

    // بنقرا من القاعدة مش من الحالة: الـtombstone اللي اتكتب محلياً لازم يمنع
    // الصف القديم إنه يرجع من السيرفر تاني في نفس المزامنة.
    const localHabits = new Map((await db.getAll<Habit>(db.STORE_HABITS)).map((h) => [h.id, h]));
    const localEntries = new Map((await db.getAll<Entry>(db.STORE_ENTRIES)).map((e) => [e.id, e]));
    let pulled = 0;

    for (const row of remoteHabits) {
      const local = localHabits.get(row.id);
      if (!local || new Date(row.updated_at).getTime() > new Date(local.updatedAt).getTime()) {
        const habit: Habit = {
          id: row.id,
          name: row.name,
          kind: (row.kind as Habit['kind']) ?? 'custom',
          icon: row.icon ?? '•',
          color: row.color ?? '#34d399',
          target: row.target ?? 1,
          sort: row.sort ?? 0,
          archived: Boolean(row.archived),
          deleted: Boolean(row.deleted),
          createdAt: row.created_at,
          updatedAt: row.updated_at
        };
        localHabits.set(habit.id, habit);
        pulled++;
      }
    }

    for (const row of remoteEntries) {
      const local = localEntries.get(row.id);
      if (!local || new Date(row.updated_at).getTime() > new Date(local.updatedAt).getTime()) {
        const entry: Entry = {
          id: row.id,
          habitId: row.habit_id,
          date: row.date,
          value: row.value ?? 0,
          deleted: Boolean(row.deleted),
          updatedAt: row.updated_at
        };
        localEntries.set(entry.id, entry);
        pulled++;
      }
    }

    // العادات الممسوحة بتفضل في القاعدة كـtombstone عشان الرفع يقول للسيرفر إنها اتشالت،
    // لكنها مش بتدخل الحالة اللي الواجهة والإحصائيات بتقرا منها.
    const habits = [...localHabits.values()].filter((h) => !h.deleted);
    const entries = [...localEntries.values()];
    await replaceAll(habits, entries);
    await dedupeDefaultHabits();

    const storedHabits = await db.getAll<Habit>(db.STORE_HABITS);
    const storedEntries = await db.getAll<Entry>(db.STORE_ENTRIES);
    const rows = buildRows(storedHabits, storedEntries, session);
    const { habitRows, entryRows } = rows;
    await pushRows('habits', habitRows, session);
    await pushRows('entries', entryRows, session);

    if (rows.quranRow) {
      await pushRows('quran_progress', [rows.quranRow], session, 'user_id');
    }

    const at = new Date().toISOString();
    await updateSettings({ lastSyncAt: at });
    return { pushed: habitRows.length + entryRows.length, pulled, at };
  } finally {
    syncing = false;
  }
}

export async function testConnection(): Promise<string> {
  const res = await fetch(`${base()}/auth/v1/health`, { headers: { apikey: cfg().anonKey } });
  if (!res.ok) throw new Error(await readError(res));
  return 'الرابط والمفتاح شغالين.';
}

let pushTimer: number | null = null;
let retryTimer: number | null = null;
let retryDelay = 5000;

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'pending' | 'offline';
export interface SyncState {
  status: SyncStatus;
  lastAt: string | null;
}

let syncState: SyncState = { status: 'idle', lastAt: null };
const statusListeners = new Set<() => void>();

function setSyncState(next: SyncState): void {
  syncState = next;
  statusListeners.forEach((fn) => fn());
}

export function subscribeSyncState(fn: () => void): () => void {
  statusListeners.add(fn);
  return () => {
    statusListeners.delete(fn);
  };
}

export function getSyncState(): SyncState {
  return syncState;
}

export function useSyncState(): SyncState {
  return useSyncExternalStore(subscribeSyncState, getSyncState, getSyncState);
}

function clearRetry(): void {
  if (retryTimer) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function scheduleRetry(): void {
  clearRetry();
  const wait = retryDelay;
  retryDelay = Math.min(retryDelay * 2, 120000);
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    void runSync();
  }, wait);
}

function isOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/** مزامنة واحدة، وبتسجّل الحالة الحقيقية: متزامن / مستني / مفيش نت. الفشل مش بيضيّع أي كتابة محلية. */
async function runSync(): Promise<void> {
  if (!isConfigured() || !loadSession()) return;
  if (syncing) return;
  setSyncState({ ...syncState, status: 'syncing' });
  try {
    await syncNow();
    retryDelay = 5000;
    clearRetry();
    setSyncState({ status: 'synced', lastAt: new Date().toISOString() });
  } catch {
    setSyncState({ ...syncState, status: isOffline() ? 'offline' : 'pending' });
    scheduleRetry();
  }
}

function schedulePush(delay = 2000): void {
  if (pushTimer) window.clearTimeout(pushTimer);
  pushTimer = window.setTimeout(() => {
    pushTimer = null;
    void runSync();
  }, delay);
}

export function initAutoSync(): void {
  // أي كتابة محلية بتتزمّن في خلال ثانيتين
  setPushHook(() => {
    if (!isConfigured() || !loadSession()) return;
    setSyncState({ ...syncState, status: 'pending' });
    schedulePush();
  });

  // مزامنة عند فتح التطبيق، وعند الرجوع له، وقبل ما يتقفل
  const onVisibility = () => {
    if (document.visibilityState === 'visible') void runSync();
    else void runSync();
  };
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', () => void runSync());
  window.addEventListener('focus', () => void runSync());
  window.addEventListener('online', () => {
    retryDelay = 5000;
    void runSync();
  });
  window.addEventListener('offline', () => setSyncState({ ...syncState, status: 'offline' }));

  // سحب دوري طول ما التطبيق مفتوح
  window.setInterval(() => {
    if (document.visibilityState === 'visible') void runSync();
  }, 60000);

  void runSync();
}
