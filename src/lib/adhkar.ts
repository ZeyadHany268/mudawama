import data from '../data/adhkar.json';
import afterPrayer from '../data/after-prayer.json';

export type AdhkarKind = 'morning' | 'evening' | 'afterPrayer';

export interface Dhikr {
  id: number;
  text: string;
  count: number;
  source: string;
}

export const ADHKAR: Record<AdhkarKind, Dhikr[]> = {
  morning: data.morning as Dhikr[],
  evening: data.evening as Dhikr[],
  // حصن المسلم، باب ٢٥ — النص بالحرف، والإحالة زي ما هي (حديث برقمه أو الباب نفسه)
  afterPrayer: afterPrayer.items.map((i) => ({
    id: i.id,
    text: i.text,
    count: i.count,
    // الباب بيتكتب جنب رقم الحديث دايمًا: النص هو نص حصن المسلم، والرقم بيدل على أصله
    source: i.citationUrl ? `${i.citation} · حصن المسلم ٢٥` : i.citation
  }))
};

export const ADHKAR_SOURCE = data.source;

/** سطر المصدر تحت الشاشة — كل مجموعة وليها مصدرها */
export function creditFor(kind: AdhkarKind): string {
  if (kind === 'afterPrayer') return 'حصن المسلم — الباب ٢٥ (الأذكار بعد السلام من الصلاة)';
  return ADHKAR_SOURCE.name;
}

export function kindForHabit(name: string): AdhkarKind {
  return /مساء|مسائ|المساء/.test(name) ? 'evening' : 'morning';
}

export function setLabel(kind: AdhkarKind): string {
  if (kind === 'morning') return 'أذكار الصباح';
  if (kind === 'evening') return 'أذكار المساء';
  return 'أذكار بعد الصلاة';
}
