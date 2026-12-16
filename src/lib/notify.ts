import { Capacitor, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PRAYERS, timingsFor } from './prayer';
import { dayKey } from './dates';
import { zonedTimeToUtc } from './tz';
import type { PrayerPrefs } from './types';

/**
 * التذكيرات على أندرويد بتتجدول على مستوى النظام (AlarmManager + setAlarmClock)
 * من خلال AlarmBridge، مش بمؤقّت جوه الويب فيو. المنبه بيصحّي AlarmReceiver
 * والتطبيق مقفول، وده اللي بيخلي الأذان يوصل والشاشة نايمة.
 * على الويب المتصفح مفيش جدولة والتطبيق مقفول، فبنعتمد على PrayerCard وهو مفتوح.
 */
export const isNative = () => Capacitor.isNativePlatform();

export interface NativeAlarm {
  id: number;
  at: number;
  title: string;
  body: string;
  channel: string;
}

interface AlarmBridgePlugin {
  schedule(options: { alarms: NativeAlarm[] }): Promise<{ armed: number; nextAt: number; exactUsed: boolean }>;
  cancelAll(): Promise<void>;
}

/** آخر قايمة اتبنت — بنسلّح منها على طول لو الشبكة قطعت في المرة الجاية. */
const CACHE_KEY = 'mudawama:alarms';

function readCache(): NativeAlarm[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw) as NativeAlarm[];
    return Array.isArray(list) ? list.filter((a) => a && a.at > Date.now()) : [];
  } catch {
    return [];
  }
}

function writeCache(list: NativeAlarm[]): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(list));
  } catch {
    /* المخزن ممتلئ أو مقفول */
  }
}

const AlarmBridge = registerPlugin<AlarmBridgePlugin>('NotifyDiag');

const IDS: Record<string, number> = { Fajr: 101, Dhuhr: 102, Asr: 103, Maghrib: 104, Isha: 105, Morning: 106, Evening: 107, Wird: 108 };

function shift(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60000);
}

export type ReminderResult = 'native' | 'web' | 'denied' | 'error' | 'inexact';

// قنوات بإصدار جديد: القناة القديمة لو اتخلقت مرة من غير صوت، أندرويد بيحتفظ
// بإعداداتها للأبد — فإصدار جديد بيضمن إن الأذان بصوت على أي جهاز.
const CHANNEL = 'adhan-v2';
const HEADS_UP_CHANNEL = 'adhan-soon-v2';

/** أسبوعين قدام. */
const DAYS_AHEAD = 14;

/** القنوات: الأذان بصوت، والتنبيه اللي قبله من غير صوت. */
async function ensureChannels(withSound: boolean): Promise<void> {
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL,
      name: 'الأذان',
      description: 'أذان الصلوات الخمس',
      sound: withSound ? 'adhan.mp3' : undefined,
      importance: withSound ? 5 : 3,
      visibility: 1,
      vibration: true
    });
    await LocalNotifications.createChannel({
      id: HEADS_UP_CHANNEL,
      name: 'تنبيه قبل الأذان',
      description: 'تنبيه قبل الأذان بخمس أو عشر دقايق',
      importance: 3,
      visibility: 1,
      vibration: true
    });
  } catch {
    /* القنوات موجودة بالفعل */
  }
}

/** بيبني قائمة المنبهات الجاية من المواقيت — نفس الحساب للويب وللأندرويد. */
async function buildAlarms(prefs: PrayerPrefs): Promise<NativeAlarm[]> {
  const wanted = Object.keys(prefs.notify ?? {}).filter((k) => prefs.notify[k]);
  if (wanted.length === 0) return [];
  const out: NativeAlarm[] = [];
  const now = Date.now();
  for (let day = 0; day < DAYS_AHEAD; day++) {
    const d = new Date();
    d.setDate(d.getDate() + day);
    const key = dayKey(d);
    let times: Awaited<ReturnType<typeof timingsFor>> | null = null;
    try {
      times = await timingsFor(prefs.lat, prefs.lon, prefs.method, key);
    } catch {
      times = null;
    }
    if (!times) continue;
    const tz = times.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const atT = (hhmm: string) => zonedTimeToUtc(key, hhmm, tz);
    for (const p of PRAYERS) {
      if (!wanted.includes(p.key)) continue;
      const when = atT(times.times[p.key]);
      if (!when || when.getTime() < now) continue;
      out.push({
        id: IDS[p.key] + day * 100,
        at: when.getTime(),
        title: 'مُداومة',
        body: `حان الآن وقت صلاة ${p.label} (${times.times[p.key]})`,
        channel: CHANNEL
      });
      const headsUp = prefs.headsUp ?? 0;
      if (headsUp > 0) {
        const soon = new Date(when.getTime() - headsUp * 60000);
        if (soon.getTime() > now) {
          out.push({
            id: IDS[p.key] + day * 100 + 50,
            at: soon.getTime(),
            title: 'مُداومة',
            body: `فاضل ${headsUp} دقايق على ${p.label}`,
            channel: HEADS_UP_CHANNEL
          });
        }
      }
    }
    const fajr = atT(times.times.Fajr);
    const asr = atT(times.times.Asr);
    if (wanted.includes('Morning') && fajr) {
      const when = shift(fajr, 45);
      if (when.getTime() > now) out.push({ id: IDS.Morning + day * 100, at: when.getTime(), title: 'مُداومة', body: 'وقت أذكار الصباح 🌤', channel: CHANNEL });
    }
    if (wanted.includes('Evening') && asr) {
      const when = shift(asr, 35);
      if (when.getTime() > now) out.push({ id: IDS.Evening + day * 100, at: when.getTime(), title: 'مُداومة', body: 'وقت أذكار المساء 🌙', channel: CHANNEL });
    }
    if (wanted.includes('Wird') && fajr) {
      const when = shift(fajr, 120);
      if (when.getTime() > now) out.push({ id: IDS.Wird + day * 100, at: when.getTime(), title: 'مُداومة', body: 'ورد القرآن مستنيك 📖', channel: CHANNEL });
    }
  }
  return out;
}

/**
 * بيعيد جدولة كل التذكيرات على مستوى النظام. مابيلمسش المنبهات القديمة غير لما
 * القايمة الجديدة تبقى جاهزة، فلو الشبكة قطعت مابنمسحش اللي متظبط بالفعل.
 */
export async function syncNativeReminders(prefs: PrayerPrefs): Promise<ReminderResult> {
  if (!isNative()) return 'web';
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const asked = await LocalNotifications.requestPermissions();
      if (asked.display !== 'granted') return 'denied';
    }
    await ensureChannels(prefs.adhanSound !== false);

    // لو الشبكة قطعت، بنسلّح آخر قايمة محفوظة بدل ما نسيبه من غير منبهات
    let alarms = await buildAlarms(prefs);
    if (alarms.length === 0) alarms = readCache();
    if (alarms.length > 0) writeCache(alarms);

    // بنلغي منبهات البلجن القديمة مرة واحدة، عشان مايجيش إشعارين لنفس الصلاة
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) await LocalNotifications.cancel({ notifications: pending.notifications });
    } catch {
      /* مفيش */
    }

    const res = await AlarmBridge.schedule({ alarms });
    return res && res.exactUsed === false ? 'inexact' : 'native';
  } catch {
    return 'error';
  }
}
