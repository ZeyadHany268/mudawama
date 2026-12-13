import type { Entry, Habit } from './types';
import { addDays, dayKey, parseDayKey, todayKey, WEEK_LABEL, weekIndex } from './dates';

export type EntryIndex = Map<string, number>;

/** يوم استثناء: مش عادة، مجرد علامة إن اليوم ده مش محسوب على السلسلة ولا على المتوسط. */
export const SKIP_HABIT = '__skip__';

export function isSkipDay(index: EntryIndex, date: string): boolean {
  return (index.get(`${SKIP_HABIT}|${date}`) ?? 0) > 0;
}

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
}

export function dayStat(habits: Habit[], index: EntryIndex, date: string): DayStat {
  if (isSkipDay(index, date)) return { date, done: 0, total: 0, pct: 0 };
  const list = habitsOn(habits, date);
  let done = 0;
  for (const h of list) if (isDone(index, h, date)) done++;
  return { date, done, total: list.length, pct: list.length ? done / list.length : 0 };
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
  const skip = (date: string) => isSkipDay(index, date);

  let current = 0;
  let cursor = meets(today) || skip(today) ? today : dayKey(addDays(new Date(), -1));
  let guard = 730;
  while (guard-- > 0) {
    // يوم الاستثناء بيحفظ السلسلة من غير ما يزوّدها
    if (skip(cursor)) {
      cursor = dayKey(addDays(parseDayKey(cursor), -1));
      continue;
    }
    if (!meets(cursor)) break;
    current++;
    cursor = dayKey(addDays(parseDayKey(cursor), -1));
  }

  let best = 0;
  let run = 0;
  let d = dayKey(addDays(new Date(), -730));
  for (let i = 0; i < 731; i++) {
    if (skip(d)) {
      d = dayKey(addDays(parseDayKey(d), 1));
      continue;
    }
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
  let total = 0;
  for (const [, v] of index) if (v > 0) total++;
  return {
    habit,
    current: s.current,
    best: s.best,
    rate30: hit30 / 30,
    rate7: hit7 / 7,
    total: Math.round(total / Math.max(1, activeHabits([habit]).length)),
    last30,
    spark: last30
  };
}

export function weekdayAverages(habits: Habit[], index: EntryIndex, days = 56): { label: string; pct: number; n: number }[] {
  const sums = new Array(7).fill(0);
  const counts = new Array(7).fill(0);
  for (const date of daysBack(days)) {
    const s = dayStat(habits, index, date);
    if (!s.total) continue;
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
      if (!s.total) continue;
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
