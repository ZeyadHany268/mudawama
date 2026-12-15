import { useEffect, useState } from 'react';
import { countdown, nextPrayer, PRAYERS, timingsFor, toDateIn, type DayTimes } from './lib/prayer';
import { todayKey } from './lib/dates';
import { updateSettings, type AppState } from './lib/store';
import { Glyph } from './Glyph';
import { toArabicDigits } from './lib/quran';

const CITIES = [
  { name: 'القاهرة', lat: 30.0444, lon: 31.2357 },
  { name: 'الجيزة', lat: 30.0131, lon: 31.2089 },
  { name: 'الإسكندرية', lat: 31.2001, lon: 29.9187 },
  { name: 'المنصورة', lat: 31.0409, lon: 31.3785 },
  { name: 'طنطا', lat: 30.7885, lon: 31.0019 },
  { name: 'الزقازيق', lat: 30.5877, lon: 31.502 },
  { name: 'أسيوط', lat: 27.1809, lon: 31.1837 },
  { name: 'الأقصر', lat: 25.6872, lon: 32.6396 },
  { name: 'أسوان', lat: 24.0889, lon: 32.8998 }
];

const METHODS = [
  { id: 5, label: 'الهيئة المصرية' },
  { id: 4, label: 'أم القرى' },
  { id: 3, label: 'رابطة العالم الإسلامي' },
  { id: 2, label: 'ISNA' }
];

async function notify(label: string, time: string) {
  const body = `حان الآن وقت صلاة ${label} (${time})`;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg && Notification.permission === 'granted') {
      await reg.showNotification('مُداومة', { body, icon: '/mudawama/icons/icon-192.png', badge: '/mudawama/icons/icon-192.png', tag: `prayer-${label}` });
      return;
    }
  } catch {
    /* fall through */
  }
  if (Notification.permission === 'granted') new Notification('مُداومة', { body });
}

export function PrayerCard({ state, onToast }: { state: AppState; onToast: (m: string) => void }) {
  const { lat, lon, city, method, notify: notifyMap, adhanSound = true, headsUp = 0 } = state.settings.prayer;
  const [data, setData] = useState<DayTimes | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let alive = true;
    setError('');
    timingsFor(lat, lon, method, todayKey())
      .then((d) => alive && setData(d))
      .catch(() => alive && setError('مش قادر أجيب المواقيت دلوقتي'));
    return () => {
      alive = false;
    };
  }, [lat, lon, method]);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);

  // Alerts fire while the app is open. Closed-app push needs a sender; the UI says so.
  useEffect(() => {
    if (!data) return;
    const timers: number[] = [];
    for (const p of PRAYERS) {
      if (!notifyMap[p.key]) continue;
      const at = toDateIn(data, data.times[p.key]);
      if (!at) continue;
      const ms = at.getTime() - Date.now();
      if (ms > 0 && ms < 6 * 3600 * 1000) timers.push(window.setTimeout(() => void notify(p.label, data.times[p.key]), ms));
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [data, notifyMap]);

  const next = data ? nextPrayer(data, new Date(now)) : null;

  const askPermission = async () => {
    if (!('Notification' in window)) {
      onToast('المتصفح ده مش بيدعم الإشعارات');
      return;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') {
      onToast('الإشعارات مرفوضة من إعدادات المتصفح');
      return;
    }
    onToast('الإشعارات اتفعّلت');
  };

  const setCity = async (name: string) => {
    const c = CITIES.find((x) => x.name === name);
    if (!c) return;
    await updateSettings({ prayer: { city: c.name, lat: c.lat, lon: c.lon } });
  };

  const useLocation = () => {
    if (!navigator.geolocation) {
      onToast('الجهاز مش بيدعم تحديد الموقع');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void updateSettings({ prayer: { city: 'موقعك', lat: pos.coords.latitude, lon: pos.coords.longitude } });
        onToast('اتظبط على موقعك');
      },
      () => onToast('مقدرتش أحدد موقعك، اختار المدينة'),
      { timeout: 8000 }
    );
  };

  return (
    <div className="card prayer">
      <div className="prayer-main">
        <span className="prayer-icon"><Glyph name="mosque" size={20} color="var(--brand-ink)" /></span>
        <div style={{ flex: 1, minWidth: 0 }}>
          {error ? (
            <div className="prayer-next">المواقيت مش متاحة</div>
          ) : next ? (
            <>
              <div className="prayer-next">
                {next.label} <span className="num">{toArabicDigits(data?.times[next.key] ?? '')}</span>
                {next.isTomorrow ? <span className="prayer-sub"> · بكرة</span> : null}
              </div>
              <div className="prayer-sub">فاضل <span className="num">{toArabicDigits(countdown(next.at.getTime() - now))}</span> · {city}</div>
            </>
          ) : (
            <div className="prayer-next">بجيب المواقيت…</div>
          )}
        </div>
        <button className="icon-btn" onClick={() => setOpen((v) => !v)} aria-label="كل المواقيت" aria-expanded={open}>
          <Glyph name="clock" size={16} />
        </button>
      </div>

      {open ? (
        <div className="prayer-detail">
          <div className="prayer-times">
            {PRAYERS.map((p) => (
              <div className="prayer-time" key={p.key} data-next={next?.key === p.key}>
                <span>{p.label}</span>
                <b className="num">{data?.times[p.key] ? toArabicDigits(data.times[p.key]) : '—'}</b>
              </div>
            ))}
          </div>

          <div className="field">
            <span className="field-label">المدينة</span>
            <div className="chips-row">
              {CITIES.map((c) => (
                <button key={c.name} type="button" className="chip" aria-pressed={city === c.name} onClick={() => void setCity(c.name)} style={city === c.name ? { borderColor: 'var(--brand)', color: 'var(--brand-ink)' } : undefined}>
                  {c.name}
                </button>
              ))}
              <button type="button" className="chip" onClick={useLocation}>موقعي</button>
            </div>
          </div>

          <div className="field">
            <span className="field-label">طريقة الحساب</span>
            <div className="seg">
              {METHODS.map((m) => (
                <button key={m.id} type="button" aria-pressed={method === m.id} onClick={() => void updateSettings({ prayer: { method: m.id } })}>
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field" style={{ marginBottom: 8 }}>
            <span className="field-label">تنبيه قبل كل صلاة</span>
            <div className="chips-row">
              {PRAYERS.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  className="chip"
                  aria-pressed={Boolean(notifyMap[p.key])}
                  style={notifyMap[p.key] ? { borderColor: 'var(--brand)', color: 'var(--brand-ink)' } : undefined}
                  onClick={async () => {
                    if (!notifyMap[p.key]) await askPermission();
                    await updateSettings({ prayer: { notify: { [p.key]: !notifyMap[p.key] } } });
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span className="field-label">صوت الأذان</span>
            <div className="seg">
              <button
                type="button"
                aria-pressed={adhanSound}
                onClick={async () => {
                  if (!adhanSound) await askPermission();
                  await updateSettings({ prayer: { adhanSound: !adhanSound } });
                }}
              >
                {adhanSound ? 'الأذان شغال' : 'الأذان مقفول'}
              </button>
              <button type="button" aria-pressed={!adhanSound} onClick={() => void updateSettings({ prayer: { adhanSound: false } })}>
                إشعار بس
              </button>
            </div>
          </div>

          <div className="field" style={{ marginBottom: 8 }}>
            <span className="field-label">تنبيه قبل الأذان</span>
            <div className="seg">
              {[0, 5, 10].map((m) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={(headsUp ?? 0) === m}
                  onClick={() => void updateSettings({ prayer: { headsUp: m } })}
                >
                  {m === 0 ? 'من غير تنبيه' : `${m} دقايق`}
                </button>
              ))}
            </div>
          </div>

          <p className="hint">
            على أندرويد الأذان بيشتغل من إشعار صوتي، وبيحترم وضع الصامت زي أي إشعار تاني. على الويب المتصفح مش بيسمح بصوت
            والتطبيق مقفول، فبيوصلك تنبيه والتطبيق مفتوح بس.
          </p>
        </div>
      ) : null}
    </div>
  );
}
