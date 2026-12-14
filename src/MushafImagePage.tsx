import { useEffect, useMemo, useState } from 'react';
import { loadPageBoxes, MUSHAF_PAGE_H, MUSHAF_PAGE_W, pageImageUrl, type PageBoxes } from './lib/mushafPages';
import { toArabicDigits } from './lib/quran';
import SURAHS from './data/surahs.json';

const NAMES: Record<string, string> = Object.fromEntries(
  (SURAHS as { n: number; name: string }[]).map((s) => [String(s.n), s.name])
);

export function MushafImagePage({
  pageNo,
  width,
  onAyah
}: {
  pageNo: number;
  width: number;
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
  const height = Math.round((width * MUSHAF_PAGE_H) / MUSHAF_PAGE_W);

  return (
    <div className="mfp" style={{ width, height }}>
      <div className="mfp-ink" style={{ WebkitMaskImage: `url("${url}")`, maskImage: `url("${url}")` }} aria-hidden="true" />
      {boxes ? (
        <svg className="mfp-hit" viewBox={`0 0 ${MUSHAF_PAGE_W} ${MUSHAF_PAGE_H}`} preserveAspectRatio="none">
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
                onClick={() => {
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
