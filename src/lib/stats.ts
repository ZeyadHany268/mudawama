import type { Entry, Habit } from './types';
import { addDays, dayKey, parseDayKey, todayKey, WEEK_LABEL, weekIndex } from './dates';

export type EntryIndex = Map<string, number>;

/**
 * أقل عدد أيام فيها تسجيل قبل ما نقول أي كلام عن سلوكه.
 * أقل من كده: الرسومات بتتكلم لوحدها، والجُمل بتسكت.
 */
export const PROSE_MIN_RECORDED_DAYS = 7;

export function entryIndex(entries: Entry[]): EntryIndex {
  const map: EntryIndex = new Map();
  for (const e of entries) {
    if (e.deleted) continue;
    map.set(`${e.habitId}|${e.date}`, e.value);
  }
  return map;
}

export function valueOf(index: EntryIndex, habitId: string, date: string): number {
  return index.get(`${habitId}|${date}`) ?? 0;
}

export function isDone(index: EntryIndex, habit: Habit, date: string): boolean {
  return valueOf(index, habit.id, date) >= Math.max(1, habit.target);
}

export function activeHabits(habits: Habit[]): Habit[] {
  return habits.filter((h) => !h.deleted && !h.archived).sort((a, b) => a.sort - b.sort);
}

export function habitsOn(habits: Habit[], date: string): Habit[] {
  return activeHabits(habits).filter((h) => dayKey(new Date(h.createdAt)) <= date);
}

export interface DayStat {
  date: string;
  done: number;
  total: number;
  pct: number;
  /** اليوم محسوب في أي متوسط بس لو فيه تسجيل فعلي — مش مجرد إن العادات كانت موجودة */
  recorded: boolean;
}

export function dayStat(habits: Habit[], index: EntryIndex, date: string): DayStat {
  const list = habitsOn(habits, date);
  let done = 0;
  let recorded = false;
  for (const h of list) {
    if (isDone(index, h, date)) done++;
    if (!recorded && index.has(`${h.id}|${date}`)) recorded = true;
  }
  return { date, done, total: list.length, pct: list.length ? done / list.length : 0, recorded };
}

export function daysBack(count: number): string[] {
  const out: string[] = [];
  const today = new Date();
  for (let i = count - 1; i >= 0; i--) out.push(dayKey(addDays(today, -i)));
  return out;
}

export function rangeStats(habits: Habit[], index: EntryIndex, count: number): DayStat[] {
  return daysBack(count).map((d) => dayStat(habits, index, d));
}

export interface Streak {
  current: number;
  best: number;
}

export function habitStreak(habit: Habit, index: EntryIndex, window = 730): Streak {
  const today = todayKey();
  let current = 0;
  let cursor = isDone(index, habit, today) ? today : dayKey(addDays(new Date(), -1));
  while (window-- > 0) {
    if (!isDone(index, habit, cursor)) break;
    current++;
    cursor = dayKey(addDays(parseDayKey(cursor), -1));
  }

  // best streak over all recorded days
  let best = 0;
  let run = 0;
  const start = dayKey(addDays(new Date(), -730));
  let d = start;
  for (let i = 0; i < 731; i++) {
    if (isDone(index, habit, d)) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
    d = dayKey(addDays(parseDayKey(d), 1));
  }
  return { current, best: Math.max(best, current) };
}

export function overallStreak(habits: Habit[], index: EntryIndex, threshold: number): Streak {
  const today = todayKey();
  const meets = (date: string) => {
    const s = dayStat(habits, index, date);
    return s.total > 0 && s.pct >= threshold;
  };
  let current = 0;
  let cursor = meets(today) ? today : dayKey(addDays(new Date(), -1));
  let guard = 730;
  while (guard-- > 0) {
    if (!meets(cursor)) break;
    current++;
    cursor = dayKey(addDays(parseDayKey(cursor), -1));
  }

  let best = 0;
  let run = 0;
  let d = dayKey(addDays(new Date(), -730));
  for (let i = 0; i < 731; i++) {
    if (meets(d)) {
      run++;
      if (run > best) best = run;
    } else run = 0;
    d = dayKey(addDays(parseDayKey(d), 1));
  }
  return { current, best: Math.max(best, current) };
}

export interface HabitSummary extends Streak {
  habit: Habit;
  rate30: number;
  rate7: number;
  total: number;
  last30: number[];
  spark: number[];
}

export function habitSummary(habit: Habit, index: EntryIndex): HabitSummary {
  const s = habitStreak(habit, index);
  const last30: number[] = [];
  const days = daysBack(30);
  let hit30 = 0;
  let hit7 = 0;
  for (let i = 0; i < days.length; i++) {
    const done = isDone(index, habit, days[i]) ? 1 : 0;
    last30.push(done);
    if (done) hit30++;
    if (i >= days.length - 7 && done) hit7++;
  }
  const created = dayKey(new Date(habit.createdAt));
  const available30 = days.filter((d) => d >= created).length || 1;
  const available7 = days.slice(-7).filter((d) => d >= created).length || 1;
  // عدد أيام العادة دي بس، مش كل التسجيلات في التطبيق
  let total = 0;
  for (const [key, v] of index) if (v > 0 && key.startsWith(`${habit.id}|`)) total++;
  return {
    habit,
    current: s.current,
    best: s.best,
    rate30: hit30 / available30,
    rate7: hit7 / available7,
    total,
    last30,
    spark: last30
  };
}

export function weekdayAverages(habits: Habit[], index: EntryIndex, days = 56): { label: string; pct: number; n: number }[] {
  const sums = new Array(7).fill(0);
  const counts = new Array(7).fill(0);
  for (const date of daysBack(days)) {
    const s = dayStat(habits, index, date);
    if (!s.total || !s.recorded) continue;
    const wi = weekIndex(parseDayKey(date));
    sums[wi] += s.pct;
    counts[wi] += 1;
  }
  return WEEK_LABEL.map((label, i) => ({ label, pct: counts[i] ? sums[i] / counts[i] : 0, n: counts[i] }));
}

export function weeklyTrend(habits: Habit[], index: EntryIndex, weeks = 8): { label: string; pct: number }[] {
  const out: { label: string; pct: number }[] = [];
  const today = new Date();
  for (let w = weeks - 1; w >= 0; w--) {
    let sum = 0;
    let n = 0;
    for (let i = 0; i < 7; i++) {
      const d = dayKey(addDays(today, -(w * 7 + i)));
      const s = dayStat(habits, index, d);
      if (!s.total || !s.recorded) continue;
      sum += s.pct;
      n++;
    }
    out.push({ label: w === 0 ? 'هذا الأسبوع' : `قبل ${w}`, pct: n ? sum / n : 0 });
  }
  return out;
}

export function weakestHabit(habits: Habit[], index: EntryIndex): HabitSummary | null {
  const list = activeHabits(habits);
  if (!list.length) return null;
  const summaries = list.map((h) => habitSummary(h, index));
  summaries.sort((a, b) => a.rate30 - b.rate30 || a.current - b.current);
  return summaries[0];
}

export function strongestHabit(habits: Habit[], index: EntryIndex): HabitSummary | null {
  const list = activeHabits(habits);
  if (!list.length) return null;
  const summaries = list.map((h) => habitSummary(h, index));
  summaries.sort((a, b) => b.rate30 - a.rate30 || b.current - a.current);
  return summaries[0];
}
