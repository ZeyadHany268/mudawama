import type { Habit } from './types';
import type { DayTimes } from './prayer';
import { toArabicDigits } from './quran';;

// ترتيب اليوم بالساعة: الفجر، أذكار الصباح، الورد، الظهر، العصر، أذكار المساء، المغرب، العشاء.
// المواقيت الحقيقية بتتاخد من aladhan لو موجودة، وإلا بنستخدم وقت تقريبي.
interface Anchor {
  re: RegExp;
  min: number;
  key?: 'Fajr' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';
  offset?: number;
}

const ANCHORS: Anchor[] = [
  { re: /فجر/, min: 300, key: 'Fajr', offset: 0 },
  { re: /صباح|الصبح/, min: 345, key: 'Fajr', offset: 45 },
  { re: /ورد|قرآن|قران|مصحف|ختمة/, min: 420, key: 'Fajr', offset: 120 },
  { re: /ظهر/, min: 720, key: 'Dhuhr', offset: 0 },
  { re: /عصر/, min: 930, key: 'Asr', offset: 0 },
  { re: /مساء|المسا/, min: 965, key: 'Asr', offset: 35 },
  { re: /مغرب/, min: 1080, key: 'Maghrib', offset: 0 },
  { re: /عشاء/, min: 1170, key: 'Isha', offset: 0 }
];

const KIND_FALLBACK: Record<Habit['kind'], number> = { prayer: 720, dhikr: 345, quran: 420, custom: 1260 };

function minutesOf(hhmm: string | undefined): number | null {
  if (!hhmm) return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

export function anchorMinutes(habit: Habit, times?: DayTimes | null): number {
  const name = habit.name ?? '';
  for (const a of ANCHORS) {
    if (!a.re.test(name)) continue;
    const real = a.key && times ? minutesOf(times.times[a.key]) : null;
    return real != null ? real + (a.offset ?? 0) : a.min;
  }
  return KIND_FALLBACK[habit.kind] ?? 1260;
}

export function orderDay(habits: Habit[], times?: DayTimes | null): { habit: Habit; at: number }[] {
  return habits
    .map((habit) => ({ habit, at: anchorMinutes(habit, times) }))
    .sort((a, b) => a.at - b.at || a.habit.sort - b.habit.sort);
}

export function fmtClock(min: number): string {
  const h24 = Math.floor((min % 1440) / 60);
  const m = min % 60;
  const suffix = h24 < 12 ? 'ص' : 'م';
  const h = h24 % 12 === 0 ? 12 : h24 % 12;
  return toArabicDigits(`${h}:${String(m).padStart(2, '0')} ${suffix}`);
}
