import { getAll, put, STORE_CACHE } from './db';

const API = 'https://api.alquran.cloud/v1';
const DAY = 86400000;

export interface SurahMeta {
  number: number;
  name: string;
  ayahs: number;
  type: string;
}

export interface Ayah {
  numberInSurah: number;
  text: string;
  page: number;
  juz: number;
}

interface CacheRow<T> {
  key: string;
  value: T;
  at: number;
}

async function cached<T>(key: string, ttl: number, load: () => Promise<T>): Promise<T> {
  let hit: CacheRow<T> | undefined;
  try {
    const rows = await getAll<CacheRow<T>>(STORE_CACHE);
    hit = rows.find((r) => r.key === key);
  } catch {
    hit = undefined;
  }
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  try {
    const value = await load();
    await put(STORE_CACHE, { key, value, at: Date.now() });
    return value;
  } catch (e) {
    if (hit) return hit.value;
    throw e;
  }
}

export function surahList(): Promise<SurahMeta[]> {
  return cached('quran:surahs', 30 * DAY, async () => {
    const res = await fetch(`${API}/surah`);
    if (!res.ok) throw new Error(`Quran API ${res.status}`);
    const json = (await res.json()) as { data: { number: number; name: string; numberOfAyahs: number; revelationType: string }[] };
    return json.data.map((s) => ({ number: s.number, name: s.name, ayahs: s.numberOfAyahs, type: s.revelationType === 'Meccan' ? 'مكية' : 'مدنية' }));
  });
}

export function surah(number: number): Promise<Ayah[]> {
  return cached(`quran:surah:${number}`, 30 * DAY, async () => {
    const res = await fetch(`${API}/surah/${number}/quran-uthmani`);
    if (!res.ok) throw new Error(`Quran API ${res.status}`);
    const json = (await res.json()) as { data: { ayahs: { numberInSurah: number; text: string; page: number; juz: number }[] } };
    return json.data.ayahs.map((a) => ({ numberInSurah: a.numberInSurah, text: a.text, page: a.page, juz: a.juz }));
  });
}

export function surahName(list: SurahMeta[], n: number): string {
  return list.find((s) => s.number === n)?.name ?? `سورة ${n}`;
}
