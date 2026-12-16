import { useSyncExternalStore } from 'react';
import type { Entry, Habit, PrayerPrefs, Settings, SyncSettings } from './types';
import * as db from './db';
import { defaultKeyOf, seedHabits } from './seed';
import { entryIndex, type EntryIndex } from './stats';
import { todayKey } from './dates';

export interface AppState {
  ready: boolean;
  habits: Habit[];
  entries: Entry[];
  index: EntryIndex;
  settings: Settings;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  name: '',
  threshold: 0.7,
  sync: { url: '', anonKey: '', email: '' },
  lastSyncAt: null,
  quran: null,
  prayer: { lat: 30.0444, lon: 31.2357, city: 'القاهرة', method: 5, notify: {}, adhanSound: true, headsUp: 0 },
  welcomed: false,
  quranFont: 26,
  quranView: 'mushaf',
  quranPage: 1,
  quranPageTone: 'beige' as const,
  quranZoom: 1,
  quranChrome: 'shown' as const,
  khatma: null
};

let state: AppState = {
  ready: false,
  habits: [],
  entries: [],
  index: new Map(),
  settings: DEFAULT_SETTINGS
};

const listeners = new Set<() => void>();
let pushHook: (() => void) | null = null;

export function setPushHook(fn: (() => void) | null) {
  pushHook = fn;
}

function notify(next: Partial<AppState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getState(): AppState {
  return state;
}

export function useStore(): AppState {
  return useSyncExternalStore(subscribe, getState, getState);
}

function uid(prefix: string): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}-${rnd}`;
}

export async function initStore(): Promise<void> {
  const [habits, rawEntries, settings] = await Promise.all([
    db.getAll<Habit>(db.STORE_HABITS),
    db.getAll<Entry>(db.STORE_ENTRIES),
    db.getMeta<Settings>('settings')
  ]);

  let habitList = habits.filter((h) => !h.deleted);
  let entries = rawEntries;

  // ترحيل: معرّفات البذرة القديمة (h-1-seed) كانت ثابتة وبتتصادم مع مستخدمين تانيين
  // على نفس المشروع، فالمزامنة كانت بترجع 403. بنعيد توليدها مرة واحدة.
  const legacy = /^h-\d+-seed$/;
  const remap = new Map<string, string>();
  for (const h of habitList) if (legacy.test(h.id)) remap.set(h.id, uid('h'));
  if (remap.size) {
    const now = new Date().toISOString();
    const oldHabitIds = [...remap.keys()];
    habitList = habitList.map((h) => (remap.has(h.id) ? { ...h, id: remap.get(h.id) as string, updatedAt: now } : h));
    const oldEntryIds: string[] = [];
    entries = entries.map((e) => {
      const nextHabit = remap.get(e.habitId);
      if (!nextHabit) return e;
      oldEntryIds.push(e.id);
      return { ...e, id: `${nextHabit}|${e.date}`, habitId: nextHabit, updatedAt: now };
    });
    await db.delMany(db.STORE_HABITS, oldHabitIds);
    await db.delMany(db.STORE_ENTRIES, oldEntryIds);
    await db.putMany(db.STORE_HABITS, habitList);
    await db.putMany(db.STORE_ENTRIES, entries);
  }
  if (!habitList.length) {
    habitList = seedHabits();
    await db.putMany(db.STORE_HABITS, habitList);
  }
  habitList.sort((a, b) => a.sort - b.sort);

  notify({
    ready: true,
    habits: habitList,
    entries,
    index: entryIndex(entries),
    settings: {
      ...DEFAULT_SETTINGS,
      ...(settings ?? {}),
      sync: { ...DEFAULT_SETTINGS.sync, ...(settings?.sync ?? {}) },
      prayer: { ...DEFAULT_SETTINGS.prayer, ...(settings?.prayer ?? {}), notify: { ...(settings?.prayer?.notify ?? {}) } }
    }
  });

  // أول مرة: الصلوات الخمس مفعّلة للإشعار. لو المستخدم قفل واحدة بنفسه المفتاح
  // بيفضل موجود بقيمة false فمش بنلمسه — التغيير ده بس لما الخريطة فاضية خالص.
  const notifyMap = settings?.prayer?.notify ?? {};
  if (Object.keys(notifyMap).length === 0) {
    await updateSettings({ prayer: { notify: { Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true } } });
  }

  await dedupeDefaultHabits();
}

async function persistEntry(entry: Entry) {
  await db.put(db.STORE_ENTRIES, entry);
  const rest = state.entries.filter((e) => e.id !== entry.id);
  const entries = [...rest, entry];
  notify({ entries, index: entryIndex(entries) });
  pushHook?.();
}

async function persistHabit(habit: Habit) {
  await db.put(db.STORE_HABITS, habit);
  const rest = state.habits.filter((h) => h.id !== habit.id);
  const habits = [...rest, habit].sort((a, b) => a.sort - b.sort);
  notify({ habits });
  pushHook?.();
}


/**
 * العادات الافتراضية كانت بتتزرع من جديد على كل جهاز جديد، فبقى عند المستخدم
 * الفجر أربع مرات. الدالة دي بتلم النسخ المكرّرة في واحدة: بتختار النسخة اللي
 * عليها أكتر تسجيلات، بتنقل تسجيلات الباقي عليها (أعلى قيمة في اليوم نفسه)،
 * وبتعمل tombstone للباقي عشان المزامنة تمسحه من السيرفر كمان.
 */
export async function dedupeDefaultHabits(): Promise<number> {
  const habits = state.habits.filter((h) => !h.deleted);
  const entries = state.entries;
  const groups = new Map<string, Habit[]>();
  for (const h of habits) {
    const key = defaultKeyOf(h);
    if (!key) continue;
    const list = groups.get(key);
    if (list) list.push(h);
    else groups.set(key, [h]);
  }

  const score = (h: Habit) => entries.filter((e) => e.habitId === h.id && !e.deleted && e.value > 0).length;
  const now = new Date().toISOString();
  const deadHabits: Habit[] = [];
  const changedEntries: Entry[] = [];
  const entryById = new Map(entries.map((e) => [e.id, e]));

  for (const list of groups.values()) {
    if (list.length < 2) continue;
    const ranked = [...list].sort(
      (a, b) => score(b) - score(a) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)
    );
    const keeper = ranked[0];
    for (const loser of ranked.slice(1)) {
      for (const e of entries) {
        if (e.habitId !== loser.id || e.deleted) continue;
        const mergedId = `${keeper.id}|${e.date}`;
        const current = entryById.get(mergedId);
        if (!current || current.deleted || current.value < e.value) {
          const merged: Entry = {
            id: mergedId,
            habitId: keeper.id,
            date: e.date,
            value: e.value,
            deleted: false,
            updatedAt: now
          };
          entryById.set(mergedId, merged);
          changedEntries.push(merged);
        }
        const tomb: Entry = { ...e, deleted: true, updatedAt: now };
        entryById.set(e.id, tomb);
        changedEntries.push(tomb);
      }
      deadHabits.push({ ...loser, deleted: true, archived: true, updatedAt: now });
    }
  }

  if (!deadHabits.length) return 0;

  await db.putMany(db.STORE_HABITS, deadHabits);
  await db.putMany(db.STORE_ENTRIES, changedEntries);
  const deadIds = new Set(deadHabits.map((h) => h.id));
  const nextHabits = state.habits.filter((h) => !deadIds.has(h.id));
  const nextEntries = [...entryById.values()];
  notify({ habits: nextHabits, entries: nextEntries, index: entryIndex(nextEntries) });
  pushHook?.();
  return deadHabits.length;
}

export function entryValue(habitId: string, date: string): number {
  return state.index.get(`${habitId}|${date}`) ?? 0;
}

export async function setEntryValue(habitId: string, date: string, value: number): Promise<void> {
  const now = new Date().toISOString();
  await persistEntry({
    id: `${habitId}|${date}`,
    habitId,
    date,
    value: Math.max(0, value),
    deleted: false,
    updatedAt: now
  });
}

export async function toggleEntry(habit: Habit, date: string): Promise<void> {
  const current = entryValue(habit.id, date);
  const target = Math.max(1, habit.target);
  await setEntryValue(habit.id, date, current >= target ? 0 : target);
}

export async function bumpEntry(habit: Habit, date: string, delta: number): Promise<void> {
  const current = entryValue(habit.id, date);
  const target = Math.max(1, habit.target);
  const next = Math.min(target, current + delta);
  await setEntryValue(habit.id, date, next);
}

export async function createHabit(input: Omit<Habit, 'id' | 'createdAt' | 'updatedAt' | 'deleted' | 'sort' | 'archived'>): Promise<Habit> {
  const now = new Date().toISOString();
  const sort = state.habits.reduce((max, h) => Math.max(max, h.sort), -1) + 1;
  const habit: Habit = {
    ...input,
    id: uid('h'),
    sort,
    archived: false,
    deleted: false,
    createdAt: now,
    updatedAt: now
  };
  await persistHabit(habit);
  return habit;
}

export async function updateHabit(id: string, patch: Partial<Habit>): Promise<void> {
  const habit = state.habits.find((h) => h.id === id);
  if (!habit) return;
  await persistHabit({ ...habit, ...patch, id, updatedAt: new Date().toISOString() });
}

export async function archiveHabit(id: string, archived: boolean): Promise<void> {
  await updateHabit(id, { archived });
}

export async function deleteHabit(id: string): Promise<void> {
  const habit = state.habits.find((h) => h.id === id);
  if (habit) {
    await db.put(db.STORE_HABITS, { ...habit, deleted: true, archived: true, updatedAt: new Date().toISOString() });
  }
  const now = new Date().toISOString();
  const gone: Entry[] = state.entries
    .filter((e) => e.habitId === id && !e.deleted)
    .map((e) => ({ ...e, deleted: true, value: 0, updatedAt: now }));
  await db.putMany(db.STORE_ENTRIES, gone);
  const habits = state.habits.filter((h) => h.id !== id);
  const entries = state.entries.map((e) => gone.find((g) => g.id === e.id) ?? e);
  notify({ habits, entries, index: entryIndex(entries) });
  pushHook?.();
}

export async function moveHabit(id: string, dir: -1 | 1): Promise<void> {
  const list = [...state.habits].sort((a, b) => a.sort - b.sort);
  const i = list.findIndex((h) => h.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  const now = new Date().toISOString();
  const a = { ...list[i], sort: j, updatedAt: now };
  const b = { ...list[j], sort: i, updatedAt: now };
  await db.putMany(db.STORE_HABITS, [a, b]);
  const habits = state.habits.map((h) => (h.id === a.id ? a : h.id === b.id ? b : h)).sort((x, y) => x.sort - y.sort);
  notify({ habits });
  pushHook?.();
}

export type SettingsPatch = Partial<Omit<Settings, 'sync' | 'prayer'>> & { sync?: Partial<SyncSettings>; prayer?: Partial<PrayerPrefs> };

export async function updateSettings(patch: SettingsPatch): Promise<void> {
  const settings: Settings = {
    theme: patch.theme ?? state.settings.theme,
    name: patch.name ?? state.settings.name,
    threshold: patch.threshold ?? state.settings.threshold,
    lastSyncAt: patch.lastSyncAt !== undefined ? patch.lastSyncAt : state.settings.lastSyncAt,
    quran: patch.quran !== undefined ? patch.quran : state.settings.quran,
    prayer: { ...state.settings.prayer, ...(patch.prayer ?? {}), notify: { ...state.settings.prayer.notify, ...(patch.prayer?.notify ?? {}) } },
    welcomed: patch.welcomed ?? state.settings.welcomed,
    quranFont: patch.quranFont ?? state.settings.quranFont ?? 26,
    quranView: patch.quranView ?? state.settings.quranView ?? 'mushaf',
    quranPage: patch.quranPage ?? state.settings.quranPage ?? 1,
    quranPageTone: patch.quranPageTone ?? state.settings.quranPageTone ?? 'beige',
    quranZoom: patch.quranZoom ?? state.settings.quranZoom ?? 1,
    quranChrome: patch.quranChrome ?? state.settings.quranChrome ?? 'shown',
    khatma: patch.khatma !== undefined ? patch.khatma : state.settings.khatma,
    sync: { ...state.settings.sync, ...(patch.sync ?? {}) }
  };
  await db.setMeta('settings', settings);
  notify({ settings });
}

export function exportData(): string {
  return JSON.stringify(
    {
      app: 'mudawama',
      version: 1,
      exportedAt: new Date().toISOString(),
      habits: state.habits,
      entries: state.entries,
      settings: { name: state.settings.name, threshold: state.settings.threshold }
    },
    null,
    2
  );
}

export async function importData(raw: string): Promise<{ habits: number; entries: number }> {
  const parsed = JSON.parse(raw) as { habits?: Habit[]; entries?: Entry[] };
  const habits = (parsed.habits ?? []).filter((h) => h && h.id && h.name);
  const entries = (parsed.entries ?? []).filter((e) => e && e.id && e.habitId && e.date);
  if (!habits.length) throw new Error('الملف مفيهوش عادات');
  await db.putMany(db.STORE_HABITS, habits);
  await db.putMany(db.STORE_ENTRIES, entries);
  const merged = new Map(state.habits.map((h) => [h.id, h]));
  for (const h of habits) merged.set(h.id, h);
  const entryMap = new Map(state.entries.map((e) => [e.id, e]));
  for (const e of entries) entryMap.set(e.id, e);
  const entryList = [...entryMap.values()];
  notify({
    habits: [...merged.values()].sort((a, b) => a.sort - b.sort),
    entries: entryList,
    index: entryIndex(entryList)
  });
  pushHook?.();
  return { habits: habits.length, entries: entries.length };
}

export async function saveQuran(progress: Settings['quran']): Promise<void> {
  await updateSettings({ quran: progress });
  pushHook?.();
}

export async function replaceAll(habits: Habit[], entries: Entry[]): Promise<void> {
  await db.putMany(db.STORE_HABITS, habits);
  await db.putMany(db.STORE_ENTRIES, entries);
  notify({ habits: habits.sort((a, b) => a.sort - b.sort), entries, index: entryIndex(entries) });
}

export async function resetEverything(): Promise<void> {
  await db.clearAll();
  const habits = seedHabits();
  await db.putMany(db.STORE_HABITS, habits);
  notify({ habits, entries: [], index: new Map(), settings: DEFAULT_SETTINGS });
}

export function todaysProgress(habits: Habit[], index: EntryIndex) {
  const date = todayKey();
  return { date, habits, index };
}
