import { useEffect, useMemo, useRef, useState } from 'react';
import {
  loadPageBoxes,
  MUSHAF_PAGE_H,
  MUSHAF_PAGE_W,
  MUSHAF_TOTAL_PAGES,
  pageImageUrl,
  type PageBoxes
} from './lib/mushafPages';
import { toArabicDigits } from './lib/quran';
import SURAHS from './data/surahs.json';

// دوسة واحدة على الصفحة بتخفي/تظهر الأدوات — حتى لو الدوسة على آية.
// الدوسة الطويلة على الآية (نص ثانية) هي اللي بتحفظ الوقفة.
const LONG_PRESS_MS = 480;

const NAMES: Record<string, string> = Object.fromEntries(
  (SURAHS as { n: number; name: string }[]).map((s) => [String(s.n), s.name])
);

export function MushafImagePage({
  pageNo,
  maxWidth,
  maxHeight,
  tone,
  onAyah
}: {
  pageNo: number;
  maxWidth: number;
  maxHeight: number;
  tone: 'beige' | 'dark';
  onAyah?: (sura: number, ayah: number) => void;
}) {
  const [boxes, setBoxes] = useState<PageBoxes | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setBoxes(null);
    setSelected(null);
    loadPageBoxes(pageNo).then((b) => {
      if (alive) setBoxes(b);
    });
    return () => {
      alive = false;
    };
  }, [pageNo]);

  const url = useMemo(() => pageImageUrl(pageNo), [pageNo]);
  const pressTimer = useRef<number | null>(null);
  const swallowClick = useRef(false);
  const clearPress = () => {
    if (pressTimer.current !== null) {
      window.clearTimeout(pressTimer.current);
      pressTimer.current = null;
    }
  };
  useEffect(() => clearPress, []);

  // الصفحة اللي بعدها واللي قبلها بتتنزّل في الخلفية بعد ما الصفحة الحالية تحمّل،
  // فتقليب الصفحة بيبقى فوري بدل ما يستنى ~١١٧ كيلو بايت كل مرة.
  useEffect(() => {
    const neighbours = [pageNo + 1, pageNo - 1].filter((p) => p >= 1 && p <= MUSHAF_TOTAL_PAGES);
    const warm = neighbours.map((p) => {
      const img = new Image();
      img.decoding = 'async';
      img.fetchPriority = 'low';
      img.src = pageImageUrl(p);
      return img;
    });
    return () => {
      for (const img of warm) img.onload = null;
    };
  }, [pageNo]);
  // الكارت بياخد عرض الشاشة كله، والحبر جواه بنسبته الحقيقية في النص:
  // الفراغ على الجناب يبقى كريمي مش أسود، ومفيش أي تمديد للصورة.
  // الطول زي ما هو بالظبط — بيتحدد بالمساحة المتاحة زي الأول.
  const scale = Math.max(0.1, Math.min(maxWidth / MUSHAF_PAGE_W, maxHeight / MUSHAF_PAGE_H));
  const inkW = Math.round(MUSHAF_PAGE_W * scale);
  const inkH = Math.round(MUSHAF_PAGE_H * scale);
  const width = Math.round(maxWidth);
  const height = inkH;

  return (
    <div className={`mfp mfp--${tone}`} style={{ width, height }} onContextMenu={(e) => e.preventDefault()}>
      <img className="mfp-img" src={url} alt={`صفحة ${pageNo} من المصحف`} decoding="async" />
      {boxes ? (
        <svg
          className="mfp-hit"
          viewBox={`0 0 ${MUSHAF_PAGE_W} ${MUSHAF_PAGE_H}`}
          preserveAspectRatio="none"
          style={{ width: inkW, height: inkH, left: '50%', right: 'auto', transform: 'translateX(-50%)' }}
        >
          {boxes.ayahs.map((a) => {
            const key = `${a.sura}:${a.ayah}`;
            const on = selected === key;
            return (
              <rect
                key={key}
                x={a.box[0]}
                y={a.box[1]}
                width={Math.max(1, a.box[2] - a.box[0])}
                height={Math.max(1, a.box[3] - a.box[1])}
                rx={10}
                className={on ? 'mfp-ayah is-on' : 'mfp-ayah'}
                data-ayah={key}
                role="button"
                tabIndex={0}
                aria-label={`${NAMES[String(a.sura)] ?? ''} ${toArabicDigits(a.ayah)}`}
                onPointerDown={() => {
                  clearPress();
                  swallowClick.current = false;
                  pressTimer.current = window.setTimeout(() => {
                    pressTimer.current = null;
                    swallowClick.current = true;
                    setSelected(key);
                    onAyah?.(a.sura, a.ayah);
                  }, LONG_PRESS_MS);
                }}
                onPointerUp={clearPress}
                onPointerLeave={clearPress}
                onPointerCancel={clearPress}
                onClick={(e) => {
                  // دوسة قصيرة بتعدّي للقارئ عشان تخفي الأدوات؛
                  // الدوسة الطويلة بتبلع الضغطة عشان مايحصلش إخفاء ورا الحفظ
                  if (swallowClick.current) {
                    swallowClick.current = false;
                    e.stopPropagation();
                  }
                }}
              />
            );
          })}
        </svg>
      ) : null}
      <span className="mfp-no num">{toArabicDigits(pageNo)}</span>
    </div>
  );
}
