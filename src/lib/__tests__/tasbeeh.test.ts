import { describe, expect, it } from 'vitest';
import { loadCounts, nextCount, rounds, saveCounts, TASBEEH_PRESETS, TASBEEH_TARGETS } from '../tasbeeh';

describe('the tasbeeh counter', () => {
  it('counts up one at a time', () => {
    expect(nextCount(0)).toBe(1);
    expect(nextCount(32)).toBe(33);
    expect(nextCount(-4)).toBe(1);
  });

  it('tracks a round of 33', () => {
    expect(rounds(0, 33)).toEqual({ done: 0, inRound: 0, pct: 0 });
    expect(rounds(32, 33)).toEqual({ done: 0, inRound: 32, pct: 32 / 33 });
    expect(rounds(33, 33)).toEqual({ done: 1, inRound: 0, pct: 0 });
    expect(rounds(34, 33)).toEqual({ done: 1, inRound: 1, pct: 1 / 33 });
  });

  it('never divides by a zero target', () => {
    expect(rounds(10, 0).pct).toBe(0);
  });

  it('round-trips saved counts and drops junk', () => {
    const bag: Record<string, string> = {};
    const fake = { getItem: (k: string) => bag[k] ?? null, setItem: (k: string, v: string) => void (bag[k] = v) };
    saveCounts({ subhan: 33, hamd: 7 }, fake);
    expect(loadCounts(fake)).toEqual({ subhan: 33, hamd: 7 });
    bag['mudawama.tasbeeh.v1'] = '{"subhan":-2,"hamd":"x","akbar":5.9}';
    expect(loadCounts(fake)).toEqual({ akbar: 5 });
    bag['mudawama.tasbeeh.v1'] = 'not json';
    expect(loadCounts(fake)).toEqual({});
  });

  it('offers the presets and the three targets', () => {
    expect(TASBEEH_PRESETS.map((p) => p.id)).toContain('subhan');
    expect(TASBEEH_TARGETS).toEqual([33, 100, 1000]);
  });
});
