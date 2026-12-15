import { describe, expect, it } from 'vitest';
import { HOME_HASH, parseRoute } from '../routes';

describe('routes', () => {
  it('opens on Today when there is no hash', () => {
    expect(parseRoute('')).toEqual({ kind: 'today' });
    expect(parseRoute('#')).toEqual({ kind: 'today' });
    expect(parseRoute('#/')).toEqual({ kind: 'today' });
  });

  it('never traps the user on an unknown route', () => {
    expect(parseRoute('#/qiblaa')).toEqual({ kind: 'today' });
    expect(parseRoute('#/something/else')).toEqual({ kind: 'today' });
    expect(parseRoute(HOME_HASH)).toEqual({ kind: 'today' });
  });

  it('reads the qibla and tasbeeh screens', () => {
    expect(parseRoute('#/qibla')).toEqual({ kind: 'qibla' });
    expect(parseRoute('#/qibla/')).toEqual({ kind: 'qibla' });
    expect(parseRoute('#/tasbeeh')).toEqual({ kind: 'tasbeeh' });
  });

  it('reads the three adhkar sets and their habit', () => {
    expect(parseRoute('#/adhkar/morning')).toEqual({ kind: 'adhkar', set: 'morning', habitId: null });
    expect(parseRoute('#/adhkar/afterPrayer')).toEqual({ kind: 'adhkar', set: 'afterPrayer', habitId: null });
    expect(parseRoute('#/adhkar/evening?habit=h-1')).toEqual({ kind: 'adhkar', set: 'evening', habitId: 'h-1' });
  });
});
