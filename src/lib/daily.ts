import ayahsData from '../data/daily-ayahs.json';
import hadithData from '../data/daily-hadith.json';
import { dayKey } from './dates';

export interface DailyAyah {
  surah: number;
  ayah: number;
  surahName: string;
  text: string;
}

export interface DailyHadith {
  n: number;
  text: string;
  source: string;
}

export const DAILY_AYAHS = ayahsData.ayahs as DailyAyah[];
export const DAILY_AYAH_SOURCE = ayahsData.source;
export const DAILY_HADITHS = hadithData.hadiths as DailyHadith[];
export const DAILY_HADITH_COLLECTION = hadithData.collection;

const DAY_MS = 86400000;

/** رقم اليوم من بداية ٢٠٢٠ — ثابت، فالناس كلها بتشوف نفس الآية في نفس اليوم */
export function dayNumber(date = new Date()): number {
  const [y, m, d] = dayKey(date).split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function pickAyah(date = new Date()): DailyAyah {
  const n = dayNumber(date);
  return DAILY_AYAHS[((n % DAILY_AYAHS.length) + DAILY_AYAHS.length) % DAILY_AYAHS.length];
}

export function pickHadith(date = new Date()): DailyHadith {
  const n = dayNumber(date);
  // إزاحة عشان الآية والحديث ميتغيّروش في نفس اللحظة
  const i = (n + 3) % DAILY_HADITHS.length;
  return DAILY_HADITHS[(i + DAILY_HADITHS.length) % DAILY_HADITHS.length];
}

export function ayahRef(a: DailyAyah): string {
  return `${a.surahName} · ${a.ayah}`;
}

export function hadithRef(h: DailyHadith): string {
  return `${DAILY_HADITH_COLLECTION} · الحديث ${h.n}`;
}
