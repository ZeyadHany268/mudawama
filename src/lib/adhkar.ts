import data from '../data/adhkar.json';

export type AdhkarKind = 'morning' | 'evening';

export interface Dhikr {
  id: number;
  text: string;
  count: number;
  source: string;
}

export const ADHKAR: Record<AdhkarKind, Dhikr[]> = {
  morning: data.morning as Dhikr[],
  evening: data.evening as Dhikr[]
};

export const ADHKAR_SOURCE = data.source;

export function kindForHabit(name: string): AdhkarKind {
  return /مساء|مسائ|المساء/.test(name) ? 'evening' : 'morning';
}

export function setLabel(kind: AdhkarKind): string {
  return kind === 'morning' ? 'أذكار الصباح' : 'أذكار المساء';
}
