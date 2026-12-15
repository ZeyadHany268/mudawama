export function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const c = new Date(d);
  c.setDate(c.getDate() + n);
  return c;
}

export function todayKey(): string {
  return dayKey(new Date());
}

/** Oldest to newest, ending today. */
export function lastDays(count: number): Date[] {
  const out: Date[] = [];
  const today = new Date();
  for (let i = count - 1; i >= 0; i--) out.push(addDays(today, -i));
  return out;
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseDayKey(a).getTime() - parseDayKey(b).getTime()) / 86400000);
}

const fmtDate = new Intl.DateTimeFormat('ar-EG', {
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  numberingSystem: 'latn'
});

import { toArabicDigits } from './quran';

const fmtHijri = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  numberingSystem: 'latn'
});

const fmtShort = new Intl.DateTimeFormat('ar-EG', {
  day: 'numeric',
  month: 'short',
  numberingSystem: 'latn'
});

export function arabicDate(d: Date): string {
  return toArabicDigits(fmtDate.format(d));
}

export function hijriDate(d: Date): string {
  try {
    const s = fmtHijri.format(d).trim();
    return toArabicDigits(/هـ\s*$/.test(s) ? s : `${s} هـ`);
  } catch {
    return '';
  }
}

export function shortDate(d: Date): string {
  return fmtShort.format(d);
}

/** Egyptian week order: Saturday first. 0 = Saturday. */
export const WEEK_ORDER = [6, 0, 1, 2, 3, 4, 5];
export const WEEK_LABEL = ['السبت', 'الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة'];
export const WEEK_SHORT = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];

export function weekIndex(d: Date): number {
  return WEEK_ORDER.indexOf(d.getDay());
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'قائم بالليل';
  if (h < 12) return 'صباح الخير';
  if (h < 17) return 'نهارك طيب';
  if (h < 20) return 'مساء الخير';
  return 'مساء الخير';
}

export function pct(n: number): string {
  return `${Math.round(n * 100)}%`;
}
