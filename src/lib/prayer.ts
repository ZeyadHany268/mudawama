import { getAll, put, STORE_CACHE } from './db';
import { zonedTimeToUtc } from './tz';

const API = 'https://api.aladhan.com/v1';
const DAY = 86400000;

export const PRAYERS = [
  { key: 'Fajr', label: 'الفجر' },
  { key: 'Dhuhr', label: 'الظهر' },
  { key: 'Asr', label: 'العصر' },
  { key: 'Maghrib', label: 'المغرب' },
  { key: 'Isha', label: 'العشاء' }
] as const;

export type PrayerKey = (typeof PRAYERS)[number]['key'];

export interface DayTimes {
  date: string;
  timezone: string;
  times: Record<string, string>;
}

interface CacheRow {
  key: string;
  value: DayTimes;
  at: number;
}

function clean(t: string): string {
  return t.replace(/\s*\(.*\)\s*$/, '').trim();
}

export async function timingsFor(lat: number, lon: number, method: number, dateKey: string): Promise<DayTimes> {
  const [y, m, d] = dateKey.split('-');
  const key = `prayer:${lat.toFixed(3)}:${lon.toFixed(3)}:${method}:${dateKey}`;
  let hit: CacheRow | undefined;
  try {
    hit = (await getAll<CacheRow>(STORE_CACHE)).find((r) => r.key === key);
  } catch {
    hit = undefined;
  }
  if (hit && Date.now() - hit.at < DAY) return hit.value;

  const url = `${API}/timings/${d}-${m}-${y}?latitude=${lat}&longitude=${lon}&method=${method}`;
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Prayer API ${res.status}`);
    const json = (await res.json()) as { data: { timings: Record<string, string>; meta: { timezone: string } } };
    const times: Record<string, string> = {};
    for (const p of PRAYERS) times[p.key] = clean(json.data.timings[p.key] ?? '');
    const value: DayTimes = { date: dateKey, timezone: json.data.meta.timezone, times };
    await put(STORE_CACHE, { key, value, at: Date.now() });
    return value;
  } catch (e) {
    if (hit) return hit.value;
    throw e;
  }
}

/**
 * وقت الصلاة كلحظة حقيقية بتوقيت البلد اللي المواقيت جاية منه،
 * مش بتوقيت الموبايل — عشان لو سافر أو غيّر توقيت التليفون تفضل صح.
 */
export function toDateIn(day: DayTimes, hhmm: string): Date | null {
  const tz = day.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
  return zonedTimeToUtc(day.date, hhmm, tz);
}

/** @deprecated استخدم toDateIn — دي بتعتمد على توقيت الموبايل */
export function toDate(hhmm: string, base = new Date()): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const d = new Date(base);
  d.setHours(Number(m[1]), Number(m[2]), 0, 0);
  return d;
}

export interface NextPrayer {
  key: PrayerKey;
  label: string;
  at: Date;
  isTomorrow: boolean;
}

export function nextPrayer(day: DayTimes, now = new Date()): NextPrayer | null {
  for (const p of PRAYERS) {
    const at = toDateIn(day, day.times[p.key]);
    if (!at) continue;
    if (at.getTime() > now.getTime()) {
      return { key: p.key, label: p.label, at, isTomorrow: false };
    }
  }
  // خلصت صلوات النهاردة: بناخد فجر النهاردة + ٢٤ ساعة. ده تقريبي (بيفرق دقيقة تقريباً
  // لأن الفجر بيتحرك كل يوم) — التصحيح الكامل محتاج نجيب مواقيت بكرة من الـAPI.
  const fajr = toDateIn(day, day.times.Fajr);
  if (!fajr) return null;
  const tomorrow = new Date(fajr.getTime() + 86400000);
  return { key: 'Fajr', label: 'الفجر', at: tomorrow, isTomorrow: true };
}

export function countdown(ms: number): string {
  if (ms <= 0) return 'دلوقتي';
  const total = Math.floor(ms / 60000);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h > 0) return `${h} س ${m} د`;
  return `${m} د`;
}
