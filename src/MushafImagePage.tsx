import { useEffect, useMemo, useState } from 'react';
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

// كانفس صورة الصفحة شفاف، والصفحات العادية حبرها بيملا الكانفس كله تقريبًا.
// أول صفحتين بس حبرهم قاعد في وسط الكانفس والباقي فاضي، فلو عرضناهم بالكانفس
// كله بيبان فراغ كبير فوق وتحت. بنقصّ عليهم على الحبر المقاس.
const FULL_PAGE = { x: 0, y: 0, w: MUSHAF_PAGE_W, h: MUSHAF_PAGE_H };
const INK: Record<number, { x: number; y: number; w: number; h: number }> = {
  1: { x: 11, y: 683, w: 1329, h: 1889 },
  2: { x: 11, y: 683, w: 1329, h: 1883 }
};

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
  const ink = INK[pageNo] ?? FULL_PAGE;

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
  // الصفحة بتتملا لأقصى حد ممكن من غير ما تتقص: بنحسب المقياس من العرض والطول المتاحين
  const scale = Math.max(0.1, Math.min(maxWidth / ink.w, maxHeight / ink.h));
  const width = Math.round(ink.w * scale);
  const height = Math.round(ink.h * scale);

  return (
    <div className={`mfp mfp--${tone}`} style={{ width, height }}>
      <img
        className="mfp-img"
        src={url}
        alt={`صفحة ${pageNo} من المصحف`}
        decoding="async"
        style={{
          left: -ink.x * scale,
          top: -ink.y * scale,
          right: 'auto',
          bottom: 'auto',
          width: MUSHAF_PAGE_W * scale,
          height: MUSHAF_PAGE_H * scale
        }}
      />
      {boxes ? (
        <svg className="mfp-hit" viewBox={`${ink.x} ${ink.y} ${ink.w} ${ink.h}`} preserveAspectRatio="none">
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
                onClick={(e) => {
                  // ضغطة الآية بتظلّل وبتوقف عند الآية — مش بتخفي الأدوات
                  e.stopPropagation();
                  setSelected(key);
                  onAyah?.(a.sura, a.ayah);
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
