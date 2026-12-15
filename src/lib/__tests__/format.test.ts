import { describe, expect, it } from 'vitest';
import { toArabicDigits } from '../quran';
import { fmtClock } from '../dayOrder';
import { arabicDate, hijriDate, dayKey, parseDayKey, diffDays, weekIndex } from '../dates';

describe('toArabicDigits', () => {
  it('converts digits', () => {
    expect(toArabicDigits(0)).toBe('٠');
    expect(toArabicDigits(110)).toBe('١١٠');
    expect(toArabicDigits('2026-12-15')).toBe('٢٠٢٦-١٢-١٥');
  });

  it('leaves everything that is not a digit alone', () => {
    // Number(' ') is 0, so a space used to come out as an Arabic zero and
    // prayer times read ٥:١١٠ص instead of ٥:١١ ص.
    expect(toArabicDigits('5:11 ص')).toBe('٥:١١ ص');
    expect(toArabicDigits('— أكتر يوم')).toBe('— أكتر يوم');
    expect(toArabicDigits('١٢٣')).toBe('١٢٣');
    expect(toArabicDigits('')).toBe('');
  });

  it('keeps the sign and the decimal point', () => {
    expect(toArabicDigits(-3)).toBe('-٣');
    expect(toArabicDigits(1.5)).toBe('١.٥');
  });
});

describe('fmtClock', () => {
  it('reads twelve-hour time with the right suffix', () => {
    expect(fmtClock(0)).toBe('١٢:٠٠ ص');
    expect(fmtClock(5 * 60 + 11)).toBe('٥:١١ ص');
    expect(fmtClock(11 * 60 + 59)).toBe('١١:٥٩ ص');
    expect(fmtClock(12 * 60)).toBe('١٢:٠٠ م');
    expect(fmtClock(13 * 60 + 5)).toBe('١:٠٥ م');
    expect(fmtClock(23 * 60 + 59)).toBe('١١:٥٩ م');
  });

  it('pads the minutes to two digits', () => {
    expect(fmtClock(9 * 60 + 4)).toBe('٩:٠٤ ص');
  });
});

describe('dates', () => {
  it('round-trips a day key', () => {
    const d = new Date(2026, 11, 15);
    expect(dayKey(d)).toBe('2026-12-15');
    expect(dayKey(parseDayKey('2026-12-15'))).toBe('2026-12-15');
  });

  it('counts days between keys across a month edge', () => {
    expect(diffDays('2026-03-01', '2026-02-28')).toBe(1);
    expect(diffDays('2026-12-15', '2026-12-15')).toBe(0);
  });

  it('puts Saturday first in the Egyptian week', () => {
    expect(weekIndex(new Date(2026, 11, 12))).toBe(0); // Saturday
    expect(weekIndex(new Date(2026, 11, 15))).toBe(3); // Tuesday
  });

  it('writes the Arabic date in Arabic-Indic digits', () => {
    expect(arabicDate(new Date(2026, 11, 15))).not.toMatch(/[0-9]/);
  });

  it('writes the Hijri date with one هـ and Arabic-Indic digits', () => {
    const s = hijriDate(new Date(2026, 11, 15));
    expect(s).toContain('هـ');
    expect(s.match(/هـ/g)).toHaveLength(1);
    expect(s).not.toMatch(/[0-9]/);
  });
});
