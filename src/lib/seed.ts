import type { Habit } from './types';
import { KIND_COLOR } from './types';

interface SeedRow {
  name: string;
  kind: Habit['kind'];
  icon: string;
  target?: number;
}

const SEED: SeedRow[] = [
  { name: 'الفجر', kind: 'prayer', icon: 'sunrise' },
  { name: 'الظهر', kind: 'prayer', icon: 'sun' },
  { name: 'العصر', kind: 'prayer', icon: 'cloudsun' },
  { name: 'المغرب', kind: 'prayer', icon: 'sunset' },
  { name: 'العشاء', kind: 'prayer', icon: 'moon' },
  { name: 'أذكار الصباح', kind: 'dhikr', icon: 'beads' },
  { name: 'أذكار المساء', kind: 'dhikr', icon: 'mosque' },
  { name: 'ورد القرآن', kind: 'quran', icon: 'book', target: 4 }
];

// كل جهاز بياخد معرّفات فريدة، عشان معرّفات البذرة الثابتة كانت بتتصادم بين المستخدمين
// على نفس قاعدة البيانات (id هو المفتاح الأساسي على مستوى الجدول كله).
export function installTag(): string {
  const rnd = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID().replace(/-/g, '').slice(0, 10)
    : Math.random().toString(36).slice(2, 12);
  return rnd;
}

export function seedHabits(): Habit[] {
  const now = new Date().toISOString();
  const tag = installTag();
  return SEED.map((row, i) => ({
    id: `h-${tag}-${i + 1}`,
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
