/**
 * تحويل وقت ساعة الحيط في مدينة معيّنة إلى اللحظة الحقيقية (UTC).
 * مواقيت الصلاة بتيجي من الـAPI بتوقيت البلد نفسه، فلازم نعرف نحوّلها
 * للّحظة الصح مهما كان توقيت الموبايل أو إذا كان فيه توقيت صيفي.
 */
function tzOffsetMs(utcMs: number, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour12: false,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const parts = dtf.formatToParts(new Date(utcMs));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
  const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second'));
  return asUtc - utcMs;
}

/** dateKey = YYYY-MM-DD، hhmm = "05:10"، timeZone = "Africa/Cairo" */
export function zonedTimeToUtc(dateKey: string, hhmm: string, timeZone: string): Date | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const [y, mo, d] = dateKey.split('-').map(Number);
  if (!y || !mo || !d) return null;
  const wall = Date.UTC(y, mo - 1, d, Number(m[1]), Number(m[2]), 0, 0);
  let guess = wall;
  // مرتين كفاية عشان نغطي تغيير التوقيت الصيفي
  for (let i = 0; i < 2; i++) {
    const off = tzOffsetMs(guess, timeZone);
    const next = wall - off;
    if (next === guess) break;
    guess = next;
  }
  return new Date(guess);
}
