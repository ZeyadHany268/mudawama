import type { Habit } from './types';
import { KIND_COLOR } from './types';

interface SeedRow {
  key: string;
  name: string;
  kind: Habit['kind'];
  icon: string;
  target?: number;
}

// مفاتيح ثابتة: العادة الافتراضية ليها نفس المعرّف على كل جهاز وعلى كل حساب،
// فالرفع بيبقى upsert على نفس الصف بدل ما يزرع نسخة جديدة كل مرة.
export const DEFAULT_HABITS: SeedRow[] = [
  { key: 'fajr', name: 'الفجر', kind: 'prayer', icon: 'sunrise' },
  { key: 'dhuhr', name: 'الظهر', kind: 'prayer', icon: 'sun' },
  { key: 'asr', name: 'العصر', kind: 'prayer', icon: 'cloudsun' },
  { key: 'maghrib', name: 'المغرب', kind: 'prayer', icon: 'sunset' },
  { key: 'isha', name: 'العشاء', kind: 'prayer', icon: 'moon' },
  { key: 'adhkar-morning', name: 'أذكار الصباح', kind: 'dhikr', icon: 'beads' },
  { key: 'adhkar-evening', name: 'أذكار المساء', kind: 'dhikr', icon: 'mosque' },
  { key: 'quran', name: 'ورد القرآن', kind: 'quran', icon: 'book', target: 4 }
];

export function defaultKeyOf(habit: { name: string; kind: string }): string | null {
  const row = DEFAULT_HABITS.find((r) => r.kind === habit.kind && r.name === habit.name.trim());
  return row ? row.key : null;
}

export function seedHabits(): Habit[] {
  const now = new Date().toISOString();
  return DEFAULT_HABITS.map((row, i) => ({
    id: `h-def-${row.key}`,
    name: row.name,
    kind: row.kind,
    icon: row.icon,
    color: KIND_COLOR[row.kind],
    target: row.target ?? 1,
    sort: i,
    archived: false,
    deleted: false,
    createdAt: now,
    updatedAt: now
  }));
}
