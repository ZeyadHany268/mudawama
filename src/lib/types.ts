export type HabitKind = 'prayer' | 'dhikr' | 'quran' | 'custom';

export interface Habit {
  id: string;
  name: string;
  kind: HabitKind;
  icon: string;
  color: string;
  target: number;
  sort: number;
  archived: boolean;
  deleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Entry {
  id: string;
  habitId: string;
  date: string;
  value: number;
  deleted: boolean;
  updatedAt: string;
}

export interface SyncSettings {
  url: string;
  anonKey: string;
  email: string;
}

export interface QuranProgress {
  surah: number;
  ayah: number;
  page: number;
  juz: number;
  surahName: string;
  readPages: number;
  updatedAt: string;
}

export interface PrayerPrefs {
  lat: number;
  lon: number;
  city: string;
  method: number;
  notify: Record<string, boolean>;
  /** أذان صوتي مع الإشعار */
  adhanSound?: boolean;
  /** تنبيه قبل الأذان بالدقايق: 0 / 5 / 10 */
  headsUp?: number;
}

export interface Settings {
  theme: 'dark' | 'light';
  name: string;
  threshold: number;
  sync: SyncSettings;
  lastSyncAt: string | null;
  quran: QuranProgress | null;
  prayer: PrayerPrefs;
  welcomed: boolean;
  /** حجم خط المصحف بالبكسل */
  quranFont: number;
  /** خطة الختمة: عدد الأيام وتاريخ البداية */
  khatma?: { days: number; start: string } | null;
  quranView?: 'mushaf' | 'plain';
  quranPage?: number;
  quranPageTone?: 'beige' | 'dark';
  quranZoom?: number;
  /** الأدوات العايمة على صفحة المصحف: ظاهرة ولا مخفية */
  quranChrome?: 'shown' | 'hidden';
}

export const KINDS: { id: HabitKind; label: string }[] = [
  { id: 'prayer', label: 'فرض' },
  { id: 'dhikr', label: 'ذكر' },
  { id: 'quran', label: 'قرآن' },
  { id: 'custom', label: 'عادة' }
];

export const KIND_COLOR: Record<HabitKind, string> = {
  prayer: '#34d399',
  dhikr: '#60a5fa',
  quran: '#f5b544',
  custom: '#a78bfa'
};

export const KIND_LABEL: Record<HabitKind, string> = {
  prayer: 'الفرائض',
  dhikr: 'الأذكار',
  quran: 'القرآن',
  custom: 'عاداتك'
};

/** اسم النوع في سطر العادة نفسها، مش عنوان القسم. */
export const KIND_ONE: Record<HabitKind, string> = {
  prayer: 'فرض',
  dhikr: 'ذكر',
  quran: 'قرآن',
  custom: 'عادة'
};
