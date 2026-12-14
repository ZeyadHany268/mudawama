import { useLayoutEffect, useRef, useState } from 'react';
import { MushafImagePage } from './MushafImagePage';
import { MUSHAF_TOTAL_PAGES } from './lib/mushafPages';
import { pageOfAyah, toArabicDigits } from './lib/quran';
import SURAHS from './data/surahs.json';

export interface ReaderPrefs {
  tone: 'beige' | 'dark';
  zoom: number;
}

export function MushafReader({
  pageNo,
  onPage,
  onAyah,
  prefs,
  onPrefs,
  onToast,
  bottomGap = 64
}: {
  pageNo: number;
  onPage: (n: number) => void;
  onAyah?: (sura: number, ayah: number, page: number) => void;
  prefs: ReaderPrefs;
  onPrefs: (patch: Partial<ReaderPrefs>) => void;
  onToast: (m: string) => void;
  bottomGap?: number;
}) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [sheet, setSheet] = useState(false);
  const [pageDraft, setPageDraft] = useState('');
  const [ayahDraft, setAyahDraft] = useState('');
  const touchX = useRef<number | null>(null);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const top = r.top + window.scrollY;
      // المساحة اللي تحت الصفحة: شريط التابات + أسهم التنقل
      const h = Math.max(240, window.innerHeight - top - bottomGap);
      setBox({ w: Math.round(r.width), h: Math.round(h) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [bottomGap, pageNo, sheet]);

  // العرض الكبير/الصغير بيتحدد من الشاشة نفسها مش من عرض العمود
  const wide = typeof window !== 'undefined' && window.innerWidth >= 900;
  const zoom = prefs.zoom;
  // لابتوب: الصفحة بتتملا بالطول. موبايل: بالعرض (وبتسكرول لتحت لو أطول من الشاشة).
  // الاتنين بنفس نسبة المصحف 1352×3270، ومفيش قص لأي كلمة.
  const ratio = 1352 / 3270;
  const pageMaxW = wide
    ? Math.min(box.w, Math.max(240, box.h) * ratio) * zoom
    : box.w * zoom;
  const pageMaxH = pageMaxW / ratio;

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
    <div className="mfr" style={{ ["--mfr-bottom" as string]: `${bottomGap}px` }}>
      <div
        className="mfr-stage"
        ref={stageRef}
        onTouchStart={(e) => {
          touchX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const start = touchX.current;
          const end = e.changedTouches[0]?.clientX ?? null;
          touchX.current = null;
          if (start === null || end === null) return;
          const dx = end - start;
          if (Math.abs(dx) < 55) return;
          goPage(dx < 0 ? pageNo + 1 : pageNo - 1);
        }}
      >
        {box.w > 0 ? (
          <MushafImagePage
            pageNo={pageNo}
            maxWidth={pageMaxW}
            maxHeight={pageMaxH}
            tone={prefs.tone}
            onAyah={(s, a) => onAyah?.(s, a, pageNo)}
          />
        ) : null}
      </div>

      <button
        className="mfr-arrow mfr-arrow--prev"
        type="button"
        onClick={() => goPage(pageNo - 1)}
        disabled={pageNo <= 1}
        aria-label="الصفحة السابقة"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
      </button>
      <button
        className="mfr-arrow mfr-arrow--next"
        type="button"
        onClick={() => goPage(pageNo + 1)}
        disabled={pageNo >= MUSHAF_TOTAL_PAGES}
        aria-label="الصفحة التالية"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
      </button>

      <button className="mfr-gear" type="button" aria-label="إعدادات الصفحة" onClick={() => setSheet(true)}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.6 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.6a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9v.09a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </button>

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

            <div className="field" style={{ marginBottom: 0 }}>
              <span className="field-label">لون الصفحة</span>
              <div className="seg">
                <button type="button" aria-pressed={prefs.tone === 'beige'} onClick={() => onPrefs({ tone: 'beige' })}>ورق بيج</button>
                <button type="button" aria-pressed={prefs.tone === 'dark'} onClick={() => onPrefs({ tone: 'dark' })}>غامق</button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
