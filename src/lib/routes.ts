// المسارات في التطبيق كلها hash. أي حاجة مش معروفة بترجع للنهاردة،
// ومفيش مسار بيسيب المستخدم محبوس في شاشة من غير مخرج.
export type Route =
  | { kind: 'today' }
  | { kind: 'qibla' }
  | { kind: 'tasbeeh' }
  | { kind: 'adhkar'; set: 'morning' | 'evening' | 'afterPrayer'; habitId: string | null };

export function parseRoute(hash: string): Route {
  const h = (hash || '').trim();
  if (/^#\/qibla\/?$/.test(h)) return { kind: 'qibla' };
  if (/^#\/tasbeeh\/?$/.test(h)) return { kind: 'tasbeeh' };
  const adhkar = /^#\/adhkar\/(morning|evening|afterPrayer)\/?$/.exec(h.split('?')[0]);
  if (adhkar) {
    const q = /\?habit=([^&]+)/.exec(h);
    return {
      kind: 'adhkar',
      set: adhkar[1] as 'morning' | 'evening' | 'afterPrayer',
      habitId: q ? decodeURIComponent(q[1]) : null
    };
  }
  return { kind: 'today' };
}

/** المسار اللي بيرجّع للنهاردة — بيشتغل حتى لو مفيش تاريخ تنقّل */
export const HOME_HASH = '#/today';
