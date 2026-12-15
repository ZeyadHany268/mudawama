import { describe, expect, it } from 'vitest';
import { DAILY_AYAHS, DAILY_HADITHS, dayNumber, hadithRef, ayahRef, pickAyah, pickHadith } from '../daily';

const ARABIC = /[\u0600-\u06FF]/;

describe('the daily cards', () => {
  it('has a verse and a hadith for every day', () => {
    expect(DAILY_AYAHS.length).toBeGreaterThan(5);
    expect(DAILY_HADITHS.length).toBeGreaterThan(2);
  });

  it('keeps every verse with a reference and real Arabic text', () => {
    for (const a of DAILY_AYAHS) {
      expect(a.surah).toBeGreaterThan(0);
      expect(a.ayah).toBeGreaterThan(0);
      expect(a.surahName.length).toBeGreaterThanOrEqual(2); // «طه» اسم سورة من حرفين
      expect(a.text.length).toBeGreaterThan(10);
      expect(ARABIC.test(a.text)).toBe(true);
    }
  });

  it('ships no markup in the hadith text', () => {
    for (const h of DAILY_HADITHS) expect(h.text).not.toMatch(/<br\s*\/?>|<[a-z]/i);
  });

  it('keeps every hadith with a reference to the page it was read from', () => {
    for (const h of DAILY_HADITHS) {
      expect(h.n).toBeGreaterThan(0);
      expect(h.text.length).toBeGreaterThan(20);
      expect(h.source).toMatch(/^https:\/\/sunnah\.com\/nawawi40:\d+$/);
      expect(h.source.endsWith(`:${h.n}`)).toBe(true);
    }
  });

  it('gives the same card all day and changes it the next day', () => {
    const d = new Date(2026, 11, 15, 9, 0);
    const late = new Date(2026, 11, 15, 23, 30);
    expect(pickAyah(d)).toEqual(pickAyah(late));
    expect(pickHadith(d)).toEqual(pickHadith(late));
    expect(dayNumber(late) - dayNumber(d)).toBe(0);
    expect(dayNumber(new Date(2026, 11, 16, 0, 5)) - dayNumber(d)).toBe(1);
  });

  it('cycles through the whole set without repeating inside a cycle', () => {
    const start = new Date(2026, 0, 1);
    const seen = new Set<string>();
    for (let i = 0; i < DAILY_AYAHS.length; i++) {
      const day = new Date(start.getTime() + i * 86400000);
      seen.add(ayahRef(pickAyah(day)));
    }
    expect(seen.size).toBe(DAILY_AYAHS.length);
  });

  it('writes the references the way they are shown', () => {
    expect(ayahRef({ surah: 2, ayah: 286, surahName: 'البقرة', text: 'x' })).toBe('البقرة · 286');
    expect(hadithRef({ n: 1, text: 'x', source: 'y' })).toContain('الحديث 1');
  });
});
