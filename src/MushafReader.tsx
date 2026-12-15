import { useLayoutEffect, useRef, useState } from 'react';
import { MushafImagePage } from './MushafImagePage';
import { MUSHAF_PAGE_H, MUSHAF_PAGE_W, MUSHAF_TOTAL_PAGES } from './lib/mushafPages';
import { pageOfAyah, toArabicDigits } from './lib/quran';
import SURAHS from './data/surahs.json';

export interface ReaderPrefs {
  tone: 'beige' | 'dark';
  zoom: number;
  chrome: 'shown' | 'hidden';
}

export interface ReaderHeader {
  title: string;
  sub?: string;
  onBack?: () => void;
  chip?: { label: string; onClick: () => void };
  action?: { label: string; onClick: () => void; disabled?: boolean };
}

const RATIO = MUSHAF_PAGE_W / MUSHAF_PAGE_H;

/**
 * قارئ المصحف: الصفحة بتملا الشاشة كلها، والأدوات (رجوع، العنوان، الأسهم، الترس)
 * عايمة فوقها. ضغطة واحدة على الصفحة بتخفي/تظهر الأدوات.
 */
export function MushafReader({
  pageNo,
  onPage,
  onAyah,
  prefs,
  onPrefs,
  onToast,
  header,
  notice,
  onViewChange,
  variant
}: {
  pageNo: number;
  onPage: (n: number) => void;
  onAyah?: (sura: number, ayah: number, page: number) => void;
  prefs: ReaderPrefs;
  onPrefs: (patch: Partial<ReaderPrefs>) => void;
  onToast: (m: string) => void;
  header?: ReaderHeader;
  notice?: string;
  onViewChange?: (view: 'mushaf' | 'plain') => void;
  variant?: 'wird';
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [sheet, setSheet] = useState(false);
  const [pageDraft, setPageDraft] = useState('');
  const [ayahDraft, setAyahDraft] = useState('');
  const touchX = useRef<number | null>(null);
  const touchY = useRef<number | null>(null);
  const suppressTap = useRef(false);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    window.addEventListener('orientationchange', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
      window.removeEventListener('orientationchange', measure);
    };
  }, []);

  const wide = typeof window !== 'undefined' && window.innerWidth >= 900;
  const zoom = prefs.zoom;
  // على اللابتوب بنعرض صفحتين متقابلين زي المصحف المفتوح، وعلى الموبايل صفحة واحدة.
  // بنسيب فراغ فوق وتحت بمقدار الأدوات العايمة، عشان أول وآخر سطر ميختفوش تحتها.
  const spread = wide && box.w >= 1000;
  // على الموبايل بنسيب شريط صغير تحت للأسهم، وباقي الطول للصفحة. لما الأدوات تختفي
  // الصفحة بتاخد الشاشة كلها.
  const chromeHidden = prefs.chrome === 'hidden';
  // الموبايل: الشريط العلوي والسفلي واخدين مساحتهم في الـCSS، فمش بنحجز تاني.
  // لما الأدوات تختفي الصفحة بتاخد الشاشة كلها.
  const reserve = wide ? (chromeHidden ? 16 : 72) : chromeHidden ? 8 : 12;
  const availH = Math.max(240, box.h - reserve);
  // موبايل: العرض كامل (وبتتزحلق لتحت). لابتوب: صفحة أو صفحتين بالطول.
  // الصفحة بتتقاس على الطول المتاح كمان، مش العرض بس: على الموبايل كده بتدخل
  // الشاشة كلها من غير أي سكرول، وبتفضل بنسبة المصحف ١:٢.٤٢
  // الموبايل: الكارت بعرض الشاشة كله والحبر بنسبته جواه، والطول زي ما هو.
  const pageMaxW = box.w ? (spread ? Math.min((box.w - 24) / 2, availH * RATIO) : box.w) * zoom : 0;
  const pageMaxH = spread ? pageMaxW / RATIO : availH * zoom;

  // ترتيب الصفحات المتقابلة: الزوجي على اليمين والفردي على الشمال، وصفحة ١ لوحدها
  const firstOfSpread = pageNo <= 1 ? 1 : pageNo % 2 === 0 ? pageNo : pageNo - 1;
  const shown: number[] = !spread
    ? [pageNo]
    : firstOfSpread === 1
      ? [1]
      : [firstOfSpread, Math.min(MUSHAF_TOTAL_PAGES, firstOfSpread + 1)];
  const step = spread ? 2 : 1;

  const toggleChrome = () => onPrefs({ chrome: chromeHidden ? 'shown' : 'hidden' });

  const goPage = (n: number) => {
    const target = Math.min(MUSHAF_TOTAL_PAGES, Math.max(1, n));
    onPage(target);
    setSheet(false);
  };

  const goAyah = async () => {
    const m = ayahDraft.match(/^\s*(\d{1,3})\s*[:\s]\s*(\d{1,3})\s*$/);
    if (!m) return onToast('اكتبها كده: 18:10');
    const target = await pageOfAyah(Number(m[1]), Number(m[2]));
    if (target) return goPage(target);
    const fallback = (SURAHS as { n: number; from: number }[]).find((x) => x.n === Number(m[1]));
    if (!fallback) return onToast('مش لاقي السورة دي');
    onToast('مفيش نت للآية بالتحديد — فتحت أول صفحة السورة');
    goPage(fallback.from);
  };

  return (
    <div className={`mfr mfr--full${variant ? ` mfr--${variant}` : ''}${chromeHidden ? ' chrome-hidden' : ''}`}>
      <div
        className="mfr-stage"
        ref={stageRef}
        onClick={() => {
          if (suppressTap.current) {
            suppressTap.current = false;
            return;
          }
          toggleChrome();
        }}
        onTouchStart={(e) => {
          touchX.current = e.touches[0]?.clientX ?? null;
          touchY.current = e.touches[0]?.clientY ?? null;
          suppressTap.current = false;
        }}
        onTouchEnd={(e) => {
          const startX = touchX.current;
          const startY = touchY.current;
          const endX = e.changedTouches[0]?.clientX ?? null;
          const endY = e.changedTouches[0]?.clientY ?? null;
          touchX.current = null;
          touchY.current = null;
          if (startX === null || endX === null) return;
          const dx = endX - startX;
          const dy = startY !== null && endY !== null ? endY - startY : 0;
          // سحب بالعرض بس: السحب من الشمال لليمين بيروح للصفحة اللي بعدها،
          // والسحب العكسي بيرجع لللي قبلها. السحب بالطول مش بيقلّب.
          if (Math.abs(dx) < 45 || Math.abs(dy) > Math.abs(dx)) return;
          suppressTap.current = true;
          // بنبلع الضغطة اللي بتيجي بعد السحب بس، مش أي دوسة بعدها
          window.setTimeout(() => {
            suppressTap.current = false;
          }, 350);
          goPage(dx > 0 ? pageNo + step : pageNo - step);
        }}
      >
        <div className="mfr-stage-inner">
          {box.w > 0 ? (
            <div className={spread ? 'mfr-spread' : undefined}>
              {shown.map((n) => (
                <MushafImagePage
                  key={n}
                  pageNo={n}
                  maxWidth={pageMaxW}
                  maxHeight={pageMaxH}
                  tone={prefs.tone}
                  onAyah={(s, a) => onAyah?.(s, a, n)}
                />
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {header ? (
        <div className="mfr-top">
          {header.onBack ? (
            <button className="icon-btn" onClick={header.onBack} aria-label="رجوع">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
            </button>
          ) : null}
          <button className="mfr-gear" type="button" aria-label="إعدادات الصفحة" onClick={() => setSheet(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
            </svg>
          </button>
          <div className="mfr-top-text">
            <span className="mfr-top-title">{header.title}</span>
            {header.sub ? <span className="mfr-top-sub num">{header.sub}</span> : null}
          </div>
          {header.chip ? (
            <button className="chip chip-brand" type="button" onClick={header.chip.onClick} style={{ flex: 'none' }}>
              {header.chip.label}
            </button>
          ) : null}
          {header.action ? (
            <button className="btn btn-primary btn-sm mfr-top-action" type="button" onClick={header.action.onClick} disabled={header.action.disabled}>
              {header.action.label}
            </button>
          ) : null}
        </div>
      ) : null}

      {notice ? <div className="mfr-notice">{notice}</div> : null}

      <div className="mfr-bottom">
      <button
        className="mfr-arrow mfr-arrow--prev"
        type="button"
        onClick={() => goPage(pageNo - step)}
        disabled={pageNo <= 1}
        aria-label="الصفحة السابقة"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
      </button>
      <button
        className="mfr-arrow mfr-arrow--next"
        type="button"
        onClick={() => goPage(pageNo + step)}
        disabled={pageNo >= MUSHAF_TOTAL_PAGES}
        aria-label="الصفحة التالية"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
      </button>
      </div>

      {sheet ? (
        <div className="mfr-sheet-wrap" role="dialog" aria-modal="true" aria-label="إعدادات صفحة المصحف" onClick={() => setSheet(false)}>
          <div className="mfr-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="mfr-sheet-head">
              <span>إعدادات الصفحة</span>
              <button className="icon-btn" onClick={() => setSheet(false)} aria-label="إغلاق">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>

            <label className="field">
              <span className="field-label">روح لصفحة</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input num"
                  inputMode="numeric"
                  placeholder={`١ – ${toArabicDigits(MUSHAF_TOTAL_PAGES)}`}
                  value={pageDraft}
                  onChange={(e) => setPageDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && pageDraft.trim()) goPage(Number(pageDraft.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))));
                  }}
                />
                <button
                  className="btn btn-ghost btn-sm"
                  type="button"
                  onClick={() => {
                    const n = Number(pageDraft.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
                    if (!n) return onToast('اكتب رقم الصفحة');
                    goPage(n);
                  }}
                >
                  روح
                </button>
              </div>
            </label>

            <label className="field">
              <span className="field-label">أو بسورة وآية</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="input"
                  placeholder="18:10"
                  value={ayahDraft}
                  onChange={(e) => setAyahDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void goAyah();
                  }}
                />
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => void goAyah()}>روح</button>
              </div>
            </label>

            <div className="field">
              <span className="field-label">حجم الصفحة</span>
              <div className="mfr-zoom">
                <button className="icon-btn" type="button" aria-label="تصغير" onClick={() => onPrefs({ zoom: Math.max(0.7, Math.round((zoom - 0.1) * 10) / 10) })}>−</button>
                <span className="hint num">{Math.round(zoom * 100)}%</span>
                <button className="icon-btn" type="button" aria-label="تكبير" onClick={() => onPrefs({ zoom: Math.min(2, Math.round((zoom + 0.1) * 10) / 10) })}>+</button>
              </div>
            </div>

            <div className="field">
              <span className="field-label">لون الصفحة</span>
              <div className="seg">
                <button type="button" aria-pressed={prefs.tone === 'beige'} onClick={() => onPrefs({ tone: 'beige' })}>ورق بيج</button>
                <button type="button" aria-pressed={prefs.tone === 'dark'} onClick={() => onPrefs({ tone: 'dark' })}>غامق</button>
              </div>
            </div>

            {onViewChange ? (
              <div className="field" style={{ marginBottom: 0 }}>
                <span className="field-label">طريقة القراءة</span>
                <div className="seg">
                  <button type="button" aria-pressed onClick={() => onViewChange('mushaf')}>صفحة مصحف</button>
                  <button type="button" aria-pressed={false} onClick={() => onViewChange('plain')}>نص عادي</button>
                </div>
              </div>
            ) : null}

            <p className="hint" style={{ marginTop: 12 }}>
              دوس على الصفحة نفسها تخفي الأدوات وتظهرها.
            </p>
          </div>
        </div>
      ) : null}
    </div>
  );
}
