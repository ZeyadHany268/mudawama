import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import BOOK from './data/mushaf.json';

export interface MushafHeader {
  s: number;
  n: string;
  l: number;
  b: number;
}
export interface MushafPageData {
  j: number;
  z: number;
  r: number;
  h: MushafHeader[];
  L: string[];
}

const DATA = BOOK as unknown as { names: Record<string, string>; pages: Record<string, MushafPageData> };

export const MUSHAF_PAGES = 604;
const BASMALA = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ';
const AYAH_MARK = '۝';

export function mushafPageData(n: number): MushafPageData | null {
  return DATA.pages[String(n)] ?? null;
}

export function surahName(n: number): string {
  return DATA.names[String(n)] ?? '';
}

type Line =
  | { kind: 'surah'; name: string; number: number }
  | { kind: 'basmala' }
  | { kind: 'text'; words: { t: string; ayah?: string }[] };

function toLines(page: MushafPageData): Line[] {
  const lines: Line[] = page.L.map((raw) => ({
    kind: 'text' as const,
    words: raw
      .split(' ')
      .filter(Boolean)
      .map((t) => (t.startsWith(AYAH_MARK) ? { t: '', ayah: t.slice(AYAH_MARK.length) } : { t }))
  }));
  for (const h of page.h) {
    if (h.l >= 1 && h.l <= 15) lines[h.l - 1] = { kind: 'surah', name: h.n, number: h.s };
    if (h.b >= 1 && h.b <= 15) lines[h.b - 1] = { kind: 'basmala' };
  }
  return lines;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
function arabicNumber(text: string): number {
  let out = '';
  for (const ch of text) {
    const i = AR_DIGITS.indexOf(ch);
    out += i >= 0 ? String(i) : ch;
  }
  return Number(out);
}

/** فهرس أوفلاين: سورة:آية → صفحة، مبني من نفس الداتا من غير أي نت. */
let ayahIndex: Map<string, number> | null = null;
export function pageOfAyah(surah: number, ayah: number): number | null {
  if (!ayahIndex) {
    const idx = new Map<string, number>();
    let running = 0;
    for (let p = 1; p <= MUSHAF_PAGES; p++) {
      const page = mushafPageData(p);
      if (!page) continue;
      for (let li = 0; li < page.L.length; li++) {
        const head = page.h.find((h) => h.l === li + 1);
        if (head) running = head.s;
        if (!running) continue;
        for (const token of page.L[li].split(' ')) {
          if (!token.startsWith(AYAH_MARK)) continue;
          idx.set(`${running}:${arabicNumber(token.slice(AYAH_MARK.length))}`, p);
        }
      }
    }
    ayahIndex = idx;
  }
  return ayahIndex.get(`${surah}:${ayah}`) ?? null;
}

export function MushafPage({
  pageNo,
  onAyah,
  pageWidth = 720,
  zoom = 1
}: {
  pageNo: number;
  onAyah?: (ayah: string) => void;
  pageWidth?: number;
  zoom?: number;
}) {
  const page = mushafPageData(pageNo);
  const lines = useMemo(() => (page ? toLines(page) : []), [pageNo]);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState(18);
  const [fontTick, setFontTick] = useState(0);

  // لما خط المصحف يخلص تحميل، لازم نعيد القياس لأن مقاسات الخط الاحتياطي مختلفة.
  useEffect(() => {
    let alive = true;
    void document.fonts
      ?.load('40px "Amiri Quran"', 'بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ')
      .then(() => {
        if (alive) setFontTick((t) => t + 1);
      });
    return () => {
      alive = false;
    };
  }, []);

  // بنقيس عرض أطول سطر عند الحجم الحالي وبعدين نظبط الحجم على عرض الصفحة،
  // عشان كل سطر يملا المسافة من غير أي لف كلام مصطنع.
  useLayoutEffect(() => {
    const inner = innerRef.current;
    if (!inner) return;
    const avail = inner.clientWidth - 2 * parseFloat(getComputedStyle(inner).paddingInlineStart || '0');
    if (avail < 40) return;
    let widest = 0;
    inner.querySelectorAll<HTMLElement>('.mf-line').forEach((line) => {
      if (line.classList.contains('mf-line--head')) return;
      const gap = parseFloat(getComputedStyle(line).columnGap || '0') || 0;
      let w = 0;
      const kids = line.children;
      for (let i = 0; i < kids.length; i++) {
        const el = kids[i] as HTMLElement;
        if (el.classList.contains('mf-surah') || el.classList.contains('mf-basmala')) return;
        w += el.getBoundingClientRect().width / (zoom || 1);
        if (i) w += gap;
      }
      if (w > widest) widest = w;
    });
    if (!widest) return;
    const target = Math.max(8, Math.min(46, (fit * avail) / widest));
    if (Math.abs(target - fit) > 0.2) setFit(Math.round(target * 10) / 10);
  }, [pageNo, fit, zoom, pageWidth, fontTick]);

  if (!page) return <p className="hint">الصفحة دي مش موجودة.</p>;

  return (
    <div className="mf-frame" style={{ width: pageWidth, zoom }}>
      <div className="mf-inner" ref={innerRef}>
        <div className="mf-body" style={{ fontSize: `${fit}px` }}>
          {lines.map((line, i) => {
            if (line.kind === 'surah') {
              return (
                <div className="mf-line mf-line--head" key={i}>
                  <span className="mf-surah">
                    <span className="mf-orn">❁</span>
                    سورة {line.name}
                    <span className="mf-orn">❁</span>
                  </span>
                </div>
              );
            }
            if (line.kind === 'basmala') {
              return (
                <div className="mf-line mf-line--basmala" key={i}>
                  <span className="mf-basmala">{BASMALA}</span>
                </div>
              );
            }
            return (
              <div className="mf-line" key={i}>
                {line.words.map((w, j) =>
                  w.ayah ? (
                    <button
                      key={j}
                      type="button"
                      className="mf-ayah num"
                      aria-label={`آية ${w.ayah}`}
                      onClick={() => onAyah?.(w.ayah as string)}
                    >
                      {w.ayah}
                    </button>
                  ) : (
                    <span key={j}>{w.t}</span>
                  )
                )}
              </div>
            );
          })}
        </div>
        <div className="mf-foot">
          <span className="mf-margin-note">الجزء {page.j} · الحزب {page.z}</span>
          <span className="mf-page-no num">{pageNo}</span>
        </div>
      </div>
    </div>
  );
}
