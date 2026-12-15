import { describe, expect, it } from 'vitest';
import { addDays, dayKey } from '../dates';
import type { Entry, Habit } from '../types';
import {
  PROSE_MIN_RECORDED_DAYS,
  dayStat,
  entryIndex,
  habitStreak,
  habitSummary,
  weekdayAverages,
  weeklyTrend
} from '../stats';

const daysAgo = (n: number) => dayKey(addDays(new Date(), -n));
const iso = (n: number) => addDays(new Date(), -n).toISOString();

function habit(over: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    name: 'الفجر',
    kind: 'prayer',
    icon: 'sun',
    color: '#2fbf71',
    target: 1,
    sort: 0,
    archived: false,
    deleted: false,
    createdAt: iso(60),
    updatedAt: iso(60),
    ...over
  };
}

function entry(h: Habit, date: string, value = 1): Entry {
  return { id: `${h.id}|${date}`, habitId: h.id, date, value, deleted: false, updatedAt: new Date().toISOString() };
}

describe('dayStat', () => {
  it('does not count a day as recorded when nothing was logged', () => {
    const h = habit();
    const s = dayStat([h], entryIndex([]), daysAgo(1));
    expect(s).toMatchObject({ done: 0, total: 1, pct: 0, recorded: false });
  });

  it('counts a day as recorded once there is a record', () => {
    const h = habit();
    const s = dayStat([h], entryIndex([entry(h, daysAgo(1))]), daysAgo(1));
    expect(s).toMatchObject({ done: 1, total: 1, pct: 1, recorded: true });
  });

  it('ignores deleted entries', () => {
    const h = habit();
    const e = { ...entry(h, daysAgo(1)), deleted: true };
    expect(dayStat([h], entryIndex([e]), daysAgo(1)).recorded).toBe(false);
  });

  it('leaves out a habit that did not exist yet', () => {
    const h = habit({ createdAt: iso(2) });
    const s = dayStat([h], entryIndex([]), daysAgo(10));
    expect(s.total).toBe(0);
  });
});

describe('streaks', () => {
  it('is zero with no records at all', () => {
    expect(habitStreak(habit(), entryIndex([]))).toEqual({ current: 0, best: 0 });
  });

  it('counts one day from a single record today', () => {
    const h = habit();
    expect(habitStreak(h, entryIndex([entry(h, daysAgo(0))]))).toEqual({ current: 1, best: 1 });
  });

  it('keeps yesterday in the current streak before today is logged', () => {
    const h = habit();
    expect(habitStreak(h, entryIndex([entry(h, daysAgo(1))]))).toEqual({ current: 1, best: 1 });
  });

  it('breaks the current streak after a missed day but keeps the best', () => {
    const h = habit();
    const index = entryIndex([entry(h, daysAgo(5)), entry(h, daysAgo(4)), entry(h, daysAgo(3))]);
    expect(habitStreak(h, index)).toEqual({ current: 0, best: 3 });
  });

  it('needs the whole target for a multi-count habit', () => {
    const h = habit({ target: 3 });
    expect(habitStreak(h, entryIndex([entry(h, daysAgo(0), 2)]))).toEqual({ current: 0, best: 0 });
    expect(habitStreak(h, entryIndex([entry(h, daysAgo(0), 3)]))).toEqual({ current: 1, best: 1 });
  });
});

describe('habitSummary', () => {
  it('reports no rate when a habit has no records', () => {
    const h = habit({ createdAt: iso(0) });
    const s = habitSummary(h, entryIndex([]));
    expect(s.rate30).toBe(0);
    expect(s.rate7).toBe(0);
    expect(s.total).toBe(0);
  });

  it('divides by the days the habit has existed, not a flat 30', () => {
    const h = habit({ createdAt: iso(9) }); // 10 days old, including today
    const s = habitSummary(h, entryIndex([entry(h, daysAgo(0))]));
    expect(s.rate30).toBeCloseTo(0.1, 5);
    expect(s.rate7).toBeCloseTo(1 / 7, 5);
  });

  it('counts only its own entries in the total', () => {
    const h = habit();
    const other = habit({ id: 'h2', name: 'الظهر' });
    const index = entryIndex([entry(h, daysAgo(1)), entry(other, daysAgo(1)), entry(other, daysAgo(2))]);
    expect(habitSummary(h, index).total).toBe(1);
  });
});

describe('averages over recorded days only', () => {
  it('has no weekday average without records', () => {
    expect(weekdayAverages([habit()], entryIndex([])).every((d) => d.n === 0 && d.pct === 0)).toBe(true);
  });

  it('has no weekly trend without records', () => {
    expect(weeklyTrend([habit()], entryIndex([])).every((w) => w.pct === 0)).toBe(true);
  });

  it('averages only the recorded days', () => {
    const h = habit();
    const today = daysAgo(0);
    const avgs = weekdayAverages([h], entryIndex([entry(h, today)]));
    const todayBucket = avgs.find((a) => a.n > 0);
    expect(todayBucket?.pct).toBe(1);
  });
});

describe('the prose threshold', () => {
  it('is one constant, seven days', () => {
    expect(PROSE_MIN_RECORDED_DAYS).toBe(7);
  });
});
