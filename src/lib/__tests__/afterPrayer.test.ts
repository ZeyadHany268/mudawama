import { describe, expect, it } from 'vitest';
import data from '../../data/after-prayer.json';

describe('after-prayer adhkar', () => {
  const items = data.items;

  it('has the set from Hisn al-Muslim door 25', () => {
    expect(items.length).toBeGreaterThanOrEqual(7);
    expect(data.source).toBe('https://hisnmuslim.com/i/ar/25');
  });

  it('every dhikr carries a citation', () => {
    for (const item of items) {
      expect(item.text.length).toBeGreaterThan(20);
      expect(item.citation.length).toBeGreaterThan(5);
    }
  });

  it('cites a hadith only where the number was read off a page, and links it', () => {
    for (const item of items) {
      if (item.verifiedAgainst === 'sunnah.com') {
        expect(item.citationUrl, `${item.citation} has no source link`).toMatch(/^https:\/\/sunnah\.com\/[a-z]+:\d+$/);
        expect(item.citation).toMatch(/[٠-٩]/);
      } else {
        // ما فيش رقم متأكد منه: بنسمّي الباب بس
        expect(item.citationUrl).toBeNull();
        expect(item.citation).toContain('حصن المسلم');
      }
    }
  });

  it('keeps the Quranic ones pointing at their surah', () => {
    const withQuran = items.filter((i) => 'quran' in i);
    expect(withQuran.length).toBe(2);
  });
});
