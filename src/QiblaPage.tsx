import { useEffect, useRef, useState } from 'react';
import { distanceKm, headingFrom, isAligned, qiblaBearing, roseRotation, shortestTurn } from './lib/qibla';
import { toArabicDigits } from './lib/quran';

type Phase = 'idle' | 'locating' | 'denied' | 'ready' | 'noCompass' | 'error';

interface Coords {
  lat: number;
  lon: number;
  accuracy: number;
}

function permissionNeeded(): boolean {
  const d = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> } | undefined;
  return typeof d?.requestPermission === 'function';
}

export function QiblaPage({ onBack }: { onBack: () => void }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [coords, setCoords] = useState<Coords | null>(null);
  const [heading, setHeading] = useState<number | null>(null);
  const [error, setError] = useState<string>('');
  const cleanups = useRef<(() => void)[]>([]);

  useEffect(() => () => cleanups.current.forEach((fn) => fn()), []);

  const listenForCompass = () => {
    const onOrient = (e: DeviceOrientationEvent) => {
      const h = headingFrom(e as unknown as { absolute?: boolean | null; alpha?: number | null; webkitCompassHeading?: number | null });
      if (h !== null) setHeading(h);
    };
    window.addEventListener('deviceorientationabsolute', onOrient as EventListener);
    window.addEventListener('deviceorientation', onOrient as EventListener);
    cleanups.current.push(() => {
      window.removeEventListener('deviceorientationabsolute', onOrient as EventListener);
      window.removeEventListener('deviceorientation', onOrient as EventListener);
    });
    // لو مفيش أي إشارة بعد ثانية ونص، يبقى الجهاز مش فيه بوصلة
    const timer = window.setTimeout(() => {
      setHeading((h) => {
        if (h === null) setPhase((p) => (p === 'ready' ? 'noCompass' : p));
        return h;
      });
    }, 1500);
    cleanups.current.push(() => window.clearTimeout(timer));
  };

  const start = async () => {
    setError('');
    if (!('geolocation' in navigator)) {
      setPhase('error');
      setError('المتصفح ده مش بيدّي الموقع.');
      return;
    }
    if (permissionNeeded()) {
      try {
        const answer = await (window.DeviceOrientationEvent as unknown as { requestPermission: () => Promise<string> }).requestPermission();
        if (answer !== 'granted') {
          setPhase('denied');
          setError('البوصلة');
          return;
        }
      } catch {
        /* بعض المتصفحات بترفض الطلب من غير ما تدّي خطأ — بنكمل بالموقع بس */
      }
    }
    setPhase('locating');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude, accuracy: Math.round(pos.coords.accuracy) });
        setPhase('ready');
        listenForCompass();
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          setPhase('denied');
          setError('الموقع');
        } else {
          setPhase('error');
          setError(err.code === err.TIMEOUT ? 'الموقع خد وقت طويل.' : 'معرفناش نجيب موقعك.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  };

  const bearing = coords ? qiblaBearing(coords.lat, coords.lon) : null;
  const aligned = heading !== null && bearing !== null && isAligned(heading, bearing);
  const turn = heading !== null && bearing !== null ? shortestTurn(heading, bearing) : null;

  return (
    <div className="qibla">
      <div className="tasbeeh-head">
        <button className="icon-btn" onClick={onBack} aria-label="رجوع">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
        <h1>القبلة</h1>
        <span className="qibla-spacer" />
      </div>

      {phase === 'idle' ? (
        <div className="qibla-card">
          <p className="qibla-lead">عشان نعرف اتجاه القبلة، محتاجين موقعك والبوصلة.</p>
          <p className="qibla-note">الموقع بيتقرا على جهازك بس، ومش بيتحفظ ولا بيتبعت لحاجة.</p>
          <button className="btn-primary" onClick={start}>فعّل الموقع والبوصلة</button>
        </div>
      ) : null}

      {phase === 'locating' ? (
        <div className="qibla-card">
          <p className="qibla-lead">بندوّر على موقعك…</p>
          <p className="qibla-note">لو المتصفح سألك عن الإذن، اختار «اسمح».</p>
        </div>
      ) : null}

      {phase === 'denied' ? (
        <div className="qibla-card qibla-card--warn">
          <p className="qibla-lead">محتاجين إذن {error || 'الموقع'} عشان نحدد القبلة.</p>
          <ol className="qibla-steps">
            <li>على الآيفون: من شريط العنوان دوس «aA» ← «إعدادات الموقع» ← «اسمح».</li>
            <li>على أندرويد: دوس على القفل جنب العنوان ← «الأذونات» ← «الموقع: اسمح».</li>
            <li>لو كنت رفضت البوصلة، اقفل الصفحة وافتحها تاني وجرب.</li>
          </ol>
          <button className="btn-primary" onClick={start}>جرّب تاني</button>
        </div>
      ) : null}

      {phase === 'error' ? (
        <div className="qibla-card qibla-card--warn">
          <p className="qibla-lead">{error}</p>
          <p className="qibla-note">جرّب تاني، ولو المشكلة كملت افتح التطبيق من برّه المتصفح.</p>
          <button className="btn-primary" onClick={start}>جرّب تاني</button>
        </div>
      ) : null}

      {bearing !== null && (phase === 'ready' || phase === 'noCompass') ? (
        <>
          <div className={`qibla-dial${aligned ? ' is-aligned' : ''}`}>
            <div
              className="qibla-rose"
              style={{ transform: `rotate(${heading === null ? 0 : roseRotation(heading)}deg)` }}
            >
              <span className="qibla-n">ش</span>
              <span className="qibla-e">ق</span>
              <span className="qibla-s">ج</span>
              <span className="qibla-w">غ</span>
              <div className="qibla-mark" style={{ transform: `rotate(${bearing}deg)` }}>
                <span className="qibla-kaaba" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24">
                    <rect x="4" y="3.5" width="16" height="17" rx="2.5" fill="var(--gold)" />
                    <rect x="4" y="3.5" width="16" height="4.5" rx="2.5" fill="#0b0d10" opacity="0.55" />
                    <rect x="10.5" y="12" width="3" height="5" rx="1" fill="#0b0d10" opacity="0.45" />
                  </svg>
                </span>
              </div>
            </div>
            <div className="qibla-pointer" />
            <div className="qibla-center">
              <b className="num">{toArabicDigits(Math.round(bearing))}°</b>
              <span>{aligned ? 'أنت في اتجاه القبلة ✓' : heading === null ? 'اتجاه القبلة من الشمال' : `لف ${toArabicDigits(Math.abs(Math.round(turn ?? 0)))}° ${(turn ?? 0) > 0 ? 'يمين' : 'شمال'}`}</span>
            </div>
          </div>

          <p className="qibla-meta num">
            القبلة على بعد {toArabicDigits(Math.round(distanceKm(coords!.lat, coords!.lon)))} كم
            {coords ? ` · دقة الموقع ${toArabicDigits(coords.accuracy)} م` : ''}
          </p>

          {phase === 'noCompass' ? (
            <div className="qibla-card">
              <p className="qibla-lead">الجهاز ده مش بيدّي بوصلة.</p>
              <p className="qibla-note">استخدم الرقم فوق مع أي بوصلة: حُط الشمال على ٠ واتحرك لحد {toArabicDigits(Math.round(bearing))}°.</p>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
