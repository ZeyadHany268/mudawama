import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PRAYERS, timingsFor } from './prayer';
import { dayKey } from './dates';
import { zonedTimeToUtc } from './tz';
import type { PrayerPrefs } from './types';

// إشعارات حقيقية على أندرويد (شغالة والتطبيق مقفول) عن طريق Capacitor Local Notifications.
// على الويب المتصفح مش بيسمح بإشعارات مجدولة والتطبيق مقفول، فبنعتمد على PrayerCard وهي مفتوحة.
export const isNative = () => Capacitor.isNativePlatform();

const IDS: Record<string, number> = { Fajr: 101, Dhuhr: 102, Asr: 103, Maghrib: 104, Isha: 105, Morning: 106, Evening: 107, Wird: 108 };

function shift(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60000);
}

export type ReminderResult = 'native' | 'web' | 'denied' | 'error' | 'inexact';

/** أسبوعين قدام لكل الصلوات والتنبيهات. */
const DAYS_AHEAD = 14;

const CHANNEL = 'adhan';
const HEADS_UP_CHANNEL = 'adhan-soon';

/** قناة إشعارات بصوت الأذان. على أندرويد ٨+ الصوت بيرتبط بالقناة، وده اللي بيخلي الأذان يشتغل والتطبيق مقفول. */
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

export async function syncNativeReminders(prefs: PrayerPrefs): Promise<ReminderResult> {
  if (!isNative()) return 'web';
  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      const asked = await LocalNotifications.requestPermissions();
      if (asked.display !== 'granted') return 'denied';
    }
    // بنلغي كل اللي ممكن يكون اتجدول: أسبوعين × (الصلاة + التنبيه اللي قبلها) + الأذكار والورد
    const allIds: number[] = [];
    for (let day = 0; day < DAYS_AHEAD; day++) {
      for (const id of Object.values(IDS)) {
        allIds.push(id + day * 100);
        allIds.push(id + day * 100 + 50);
      }
    }
    await LocalNotifications.cancel({ notifications: allIds.map((id) => ({ id })) });
    await ensureChannels(prefs.adhanSound !== false);

    const wanted = Object.keys(prefs.notify ?? {}).filter((k) => prefs.notify[k]);
    if (wanted.length === 0) return 'native';

    const notifications: {
      id: number;
      title: string;
      body: string;
      schedule: { at: Date; allowWhileIdle?: boolean };
      isExactNotification?: boolean;
      channelId?: string;
      smallIcon?: string;
    }[] = [];
    // أسبوعين قدام، عشان لو مفتحش التطبيق كام يوم الإشعارات ماتقفش.
    // أندرويد بيسمح بـ٥٠٠ منبه للتطبيق، و١٤ يوم × ١٣ إشعار = ١٨٢، ففي مساحة أمان.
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
      // المواقيت بتوقيت البلد، مش توقيت الموبايل
      const tz = times.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
      const atT = (hhmm: string) => zonedTimeToUtc(key, hhmm, tz);
      for (const p of PRAYERS) {
        if (!wanted.includes(p.key)) continue;
        const when = atT(times.times[p.key]);
        if (!when || when.getTime() < Date.now()) continue;
        notifications.push({
          id: IDS[p.key] + day * 100,
          title: 'مُداومة',
          body: `حان الآن وقت صلاة ${p.label} (${times.times[p.key]})`,
          schedule: { at: when, allowWhileIdle: true },
          channelId: CHANNEL,
          smallIcon: 'ic_stat_mudawama'
        });
        const headsUp = prefs.headsUp ?? 0;
        if (headsUp > 0) {
          const soon = new Date(when.getTime() - headsUp * 60000);
          if (soon.getTime() > Date.now()) {
            notifications.push({
              id: IDS[p.key] + day * 100 + 50,
              title: 'مُداومة',
              body: `فاضل ${headsUp} دقايق على ${p.label}`,
              schedule: { at: soon, allowWhileIdle: true },
              channelId: HEADS_UP_CHANNEL
            });
          }
        }
      }
      const fajr = atT(times.times.Fajr);
      const asr = atT(times.times.Asr);
      if (wanted.includes('Morning') && fajr) {
        const when = shift(fajr, 45);
        if (when.getTime() > Date.now()) {
          notifications.push({ id: IDS.Morning + day * 100, title: 'مُداومة', body: 'وقت أذكار الصباح 🌤', schedule: { at: when, allowWhileIdle: true } });
        }
      }
      if (wanted.includes('Evening') && asr) {
        const when = shift(asr, 35);
        if (when.getTime() > Date.now()) {
          notifications.push({ id: IDS.Evening + day * 100, title: 'مُداومة', body: 'وقت أذكار المساء 🌙', schedule: { at: when, allowWhileIdle: true } });
        }
      }
      if (wanted.includes('Wird') && fajr) {
        const when = shift(fajr, 120);
        if (when.getTime() > Date.now()) {
          notifications.push({ id: IDS.Wird + day * 100, title: 'مُداومة', body: 'ورد القرآن مستنيك 📖', schedule: { at: when, allowWhileIdle: true } });
        }
      }
    }
    if (notifications.length === 0) return 'native';
    // isExactNotification: منبه دقيق، مش تقريبي — الأذان ما ينفعش يتأخر
    const res = await LocalNotifications.schedule({
      notifications: notifications.map((n) => ({ ...n, isExactNotification: true }))
    });
    // لو أندرويد رفض المنبه الدقيق (إذن مقفول) بيرجع تحذير — بنبلّغ بيه بدل ما نتظاهر بالنجاح
    if (res && (res as { warning?: unknown }).warning) return 'inexact';
    return 'native';
  } catch {
    return 'error';
  }
}
