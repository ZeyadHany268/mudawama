import { useLayoutEffect, useRef } from 'react';
import PAGES from './data/quran-pages.json';
import SURAHS from './data/surahs.json';
import { toArabicDigits } from './lib/quran';

// الدوسة الطويلة على الآية بتحفظ الوقفة؛ الدوسة القصيرة بتعدّي للقارئ يخفي الأدوات.
const LONG_PRESS_MS = 480;

type Verse = { s: number; a: number; t: string; b?: number };

const NAMES: Record<number, string> = Object.fromEntries(
  (SURAHS as { n: number; name: string }[]).map((s) => [s.n, s.name])
);

const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

/**
 * صفحة مصحف مرسومة بالكود: نفس الـ٦٠٤ صفحة ونفس الآيات في كل صفحة،
 * بس الشكل بيتظبط على أي شاشة — الصفحة بتتملا لآخرها من غير سكرول ولا فراغ.
 */
export function MushafTextPage({
  pageNo,
  width,
  height,
  tone,
  onAyah
}: {
  pageNo: number;
  width: number;
  height: number;
  tone: 'beige' | 'dark';
  onAyah?: (sura: number, ayah: number) => void;
}) {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const pressTimer = useRef<number | null>(null);
  const swallowClick = useRef(false);

  const verses = (PAGES as Record<string, Verse[]>)[String(pageNo)] ?? [];

  // بنكبر الخط لأكبر مقاس بيدخل في الطول، وبعدين بنوزّع الباقي على تباعد السطور،
  // فالصفحة بتتملا لآخرها بالظبط مهما كان مقاس الشاشة أو كثافة الصفحة.
  useLayoutEffect(() => {
    const box = boxRef.current;
    const inner = innerRef.current;
    if (!box || !inner) return;
    const fit = () => {
      const availH = box.clientHeight;
      if (availH <= 0) return;
      const cs0 = getComputedStyle(inner);
      const pad = parseFloat(cs0.paddingTop) + parseFloat(cs0.paddingBottom);
      const padX = parseFloat(cs0.paddingLeft) + parseFloat(cs0.paddingRight);
      const availW = Math.max(40, inner.clientWidth - padX);

      // عرض السطور الطبيعية (من غير ضبط) — بنقيس بيه قد إيه السطر محتاج يتمطّط
      const lineWidths = (lh: number) => {
        const range = document.createRange();
        range.selectNodeContents(inner);
        const rects = [...range.getClientRects()]
          .filter((r) => r.width > 2 && r.height > 2)
          .sort((a, b) => a.top - b.top);
        const groups: { top: number; min: number; max: number }[] = [];
        for (const r of rects) {
          const last = groups[groups.length - 1];
          if (!last || r.top - last.top > lh * 0.6) {
            groups.push({ top: r.top, min: r.left, max: r.right });
          } else {
            last.min = Math.min(last.min, r.left);
            last.max = Math.max(last.max, r.right);
          }
        }
        return groups.map((g) => g.max - g.min);
      };

      const measureAt = (f: number) => {
        inner.style.fontSize = `${f}px`;
        inner.style.lineHeight = '1.55';
        const prevAlign = inner.style.textAlign;
        inner.style.textAlign = 'start';
        const h = inner.scrollHeight;
        const widths = lineWidths(f * 1.55);
        inner.style.textAlign = prevAlign;
        // آخر سطر مش بيتضبط، فمش بنحسبه
        const body = widths.slice(0, Math.max(0, widths.length - 1));
        const worst = body.length ? Math.max(...body.map((w) => availW / Math.max(1, w))) : 1;
        return { h, worst };
      };

      // ١) أكبر مقاس بيدخل في الطول
      let lo = 9;
      let hi = 46;
      let best = lo;
      for (let i = 0; i < 15; i++) {
        const mid = (lo + hi) / 2;
        if (measureAt(mid).h <= availH) {
          best = mid;
          lo = mid;
        } else {
          hi = mid;
        }
      }
      // ٢) بننزل بالمقاس لحد ما أوسع فراغ بين الكلمات يبقى معقول (مش أكتر من ١.٥ ضعف)
      const MAX_STRETCH = 1.5;
      let f = best;
      for (let step = 0; step < 70 && f > 11; step++) {
        if (measureAt(f).worst <= MAX_STRETCH) break;
        f -= 0.5;
      }

      // ٣) الباقي من الطول كله في تباعد السطور
      inner.style.fontSize = `${f}px`;
      inner.style.lineHeight = '1.55';
      const lh1 = f * 1.55;
      const textH = Math.max(1, inner.scrollHeight - pad);
      const lines = Math.max(1, Math.round(textH / lh1));
      const lhPx = Math.min(f * 3.6, Math.max(f * 1.2, (availH - pad) / lines));
      inner.style.lineHeight = `${lhPx}px`;
      for (let k = 0; k < 5; k++) {
        const h = inner.scrollHeight;
        if (h <= availH && availH - h < 2) break;
        const cur = parseFloat(inner.style.lineHeight);
        inner.style.lineHeight = `${cur * (availH / h) * (h > availH ? 0.995 : 0.999)}px`;
      }
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    let alive = true;
    if (typeof document !== 'undefined' && document.fonts) {
      void document.fonts.ready.then(() => {
        if (alive) fit();
      });
    }
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [pageNo, width, height]);

  const clearPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };

  // بنقسّم الصفحة أجزاء: عنوان سورة + بسم الله + الآيات اللي بعدهم
  const blocks: { kind: 'surah' | 'bismillah' | 'run'; verses: Verse[]; sura?: number }[] = [];
  let run: Verse[] = [];
  for (const v of verses) {
    if (v.a === 1 && v.s !== 1) {
      if (run.length) {
        blocks.push({ kind: 'run', verses: run });
        run = [];
      }
      blocks.push({ kind: 'surah', verses: [], sura: v.s });
      if (v.b) blocks.push({ kind: 'bismillah', verses: [] });
    }
    run.push(v);
  }
  if (run.length) blocks.push({ kind: 'run', verses: run });

  return (
    <div
      className={`mtp mtp--${tone}`}
      ref={boxRef}
      style={{ width, height }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="mtp-inner" ref={innerRef} dir="rtl">
        {blocks.map((b, i) => {
          if (b.kind === 'surah') {
            return (
              <div className="mtp-surah" key={`s${i}`}>
                <span>سُورَةُ {NAMES[b.sura as number] ?? ''}</span>
              </div>
            );
          }
          if (b.kind === 'bismillah') {
            return (
              <div className="mtp-bis" key={`b${i}`}>
                {BISMILLAH}
              </div>
            );
          }
          return (
            <p className="mtp-run" key={`r${i}`}>
              {b.verses.map((v) => {
                const key = `${v.s}:${v.a}`;
                return (
                  <span key={key}>
                    <span
                      className="mtp-v"
                      data-ayah={key}
                      onPointerDown={() => {
                        clearPress();
                        swallowClick.current = false;
                        pressTimer.current = window.setTimeout(() => {
                          pressTimer.current = null;
                          swallowClick.current = true;
                          onAyah?.(v.s, v.a);
                        }, LONG_PRESS_MS);
                      }}
                      onPointerUp={clearPress}
                      onPointerLeave={clearPress}
                      onPointerCancel={clearPress}
                      onClick={(e) => {
                        if (swallowClick.current) {
                          swallowClick.current = false;
                          e.stopPropagation();
                        }
                      }}
                    >
                      {v.t}
                      <span className="mtp-num" aria-hidden>
                        {toArabicDigits(v.a)}
                      </span>
                    </span>{' '}
                  </span>
                );
              })}
            </p>
          );
        })}
      </div>
    </div>
  );
}
