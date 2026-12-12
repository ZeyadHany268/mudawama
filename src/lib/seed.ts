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

export function seedHabits(): Habit[] {
  const now = new Date().toISOString();
  return SEED.map((row, i) => ({
    id: `h-${i + 1}-seed`,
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
