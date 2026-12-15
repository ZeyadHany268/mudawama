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

export const TOTAL_PAGES = 604;

const JUZ_STARTS = [1, 22, 42, 62, 82, 102, 121, 142, 162, 182, 201, 222, 242, 262, 282, 302, 322, 342, 362, 382, 402, 422, 442, 462, 482, 502, 522, 542, 562, 582];

/** الجزء من رقم الصفحة — بيفيد لما نفتح آية من غير نت. */
export function juzOfPage(page: number): number {
  let juz = 1;
  for (let i = 0; i < JUZ_STARTS.length; i++) if (page >= JUZ_STARTS[i]) juz = i + 1;
  return juz;
}

/** صفحة أي آية — بنسأل الـAPI، ولو مفيش نت بنرجع لأول صفحة السورة. */
export async function pageOfAyah(surah: number, ayah: number): Promise<number | null> {
  try {
    const res = await fetch(`https://api.quran.com/api/v4/verses/by_key/${surah}:${ayah}?fields=page_number`);
    if (res.ok) {
      const json = (await res.json()) as { verse?: { page_number?: number } };
      if (json.verse?.page_number) return json.verse.page_number;
    }
  } catch {
    /* أوفلاين */
  }
  return null;
}

export interface PageAyah {
  surah: number;
  surahName: string;
  numberInSurah: number;
  text: string;
  page: number;
  juz: number;
}

export interface MushafPage {
  number: number;
  ayahs: PageAyah[];
  surahs: { number: number; name: string }[];
}

function cleanText(t: string): string {
  return t.replace(/^\uFEFF/, '').trim();
}

export function mushafPage(n: number): Promise<MushafPage> {
  return cached(`quran:page:${n}`, 30 * DAY, async () => {
    const res = await fetch(`${API}/page/${n}/quran-uthmani`);
    if (!res.ok) throw new Error(`Quran API ${res.status}`);
    const json = (await res.json()) as {
      data: {
        number: number;
        ayahs: { text: string; numberInSurah: number; page: number; juz: number; surah: { number: number; name: string } }[];
        surahs: Record<string, { number: number; name: string }>;
      };
    };
    const ayahs = json.data.ayahs.map((a) => ({
      surah: a.surah.number,
      surahName: a.surah.name,
      numberInSurah: a.numberInSurah,
      text: cleanText(a.text),
      page: a.page,
      juz: a.juz
    }));
    const surahs = Object.values(json.data.surahs ?? {}).map((s) => ({ number: s.number, name: s.name }));
    return { number: json.data.number, ayahs, surahs };
  });
}

export function toArabicDigits(n: number | string): string {
  const map = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  // الحروف اللي مش أرقام تفضل زي ما هي: Number(' ') بيرجع ٠، فالمسافة كانت بتتحول لصفر.
  return String(n)
    .split('')
    .map((d) => (d >= '0' && d <= '9' ? map[Number(d)] : d))
    .join('');
}

const MARKS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;

export function normalizeArabic(text: string): string {
  let out = '';
  for (const ch of text) {
    if (MARKS_RE.test(ch)) continue;
    out += ch === 'ٱ' || ch === 'أ' || ch === 'إ' || ch === 'آ' ? 'ا' : ch === 'ى' ? 'ي' : ch === 'ة' ? 'ه' : ch;
  }
  return out.replace(/\s+/g, ' ').trim();
}

const MARKS_RE2 = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;

export function stripMarks(text: string): string {
  let out = '';
  for (const ch of text) {
    if (MARKS_RE2.test(ch)) continue;
    out += ch === 'ٱ' || ch === 'أ' || ch === 'إ' || ch === 'آ' ? 'ا' : ch;
  }
  return out.replace(/\s+/g, ' ');
}

export function splitBismillah(a: PageAyah): { bismillah: string | null; text: string } {
  if (a.numberInSurah !== 1 || a.surah === 1 || a.surah === 9) return { bismillah: null, text: a.text };
  const phrase = 'بسم الله الرحمن الرحيم';
  if (!stripMarks(a.text).startsWith(phrase)) return { bismillah: null, text: a.text };
  let seen = 0;
  let i = 0;
  while (i < a.text.length && seen < phrase.length) {
    if (!MARKS_RE2.test(a.text[i])) seen++;
    i++;
  }
  while (i < a.text.length && MARKS_RE2.test(a.text[i])) i++;
  return { bismillah: a.text.slice(0, i).trim(), text: a.text.slice(i).trim() };
}
