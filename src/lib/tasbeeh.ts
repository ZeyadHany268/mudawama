// السبحة: عدّاد ذكر بيتحفظ على الجهاز. مفيش أي بيانات بتطلع منه بره المتصفح.
export interface Preset {
  id: string;
  text: string;
  note?: string;
}

export const TASBEEH_PRESETS: Preset[] = [
  { id: 'subhan', text: 'سُبْحَانَ الله' },
  { id: 'hamd', text: 'الحَمْدُ لِله' },
  { id: 'akbar', text: 'اللهُ أَكْبَر' },
  { id: 'tahlil', text: 'لَا إِلَهَ إِلَّا الله' },
  { id: 'istighfar', text: 'أَسْتَغْفِرُ الله' },
  { id: 'hawla', text: 'لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِالله' }
];

export const TASBEEH_TARGETS = [33, 100, 1000];

const KEY = 'mudawama.tasbeeh.v1';

export type Counts = Record<string, number>;

export function loadCounts(storage?: Pick<Storage, 'getItem'>): Counts {
  try {
    const raw = storage ? storage.getItem(KEY) : localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: Counts = {};
    for (const [id, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) out[id] = Math.floor(v);
    }
    return out;
  } catch {
    return {};
  }
}

export function saveCounts(counts: Counts, storage?: Pick<Storage, 'setItem'>): void {
  try {
    const target = storage ?? localStorage;
    target.setItem(KEY, JSON.stringify(counts));
  } catch {
    /* التخزين مقفول في وضع التصفح الخاص — العدّاد بيفضل شغال في الجلسة */
  }
}

/** الجولة الحالية: كام لفة كاملة، وكام جوّه اللفة */
export function rounds(count: number, target: number): { done: number; inRound: number; pct: number } {
  const t = Math.max(1, Math.floor(target));
  const c = Math.max(0, Math.floor(count));
  const done = Math.floor(c / t);
  const inRound = c % t;
  return { done, inRound, pct: inRound / t };
}

/** التسبيح بعد الأذان ٣٣، والذكر المطلق مفتوح — الهدف بيتغيّر والعدد بيكمل */
export function nextCount(count: number): number {
  return Math.max(0, Math.floor(count)) + 1;
}
