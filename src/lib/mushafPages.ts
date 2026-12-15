// صفحات المصحف كصور جاهزة: طبعة المدينة (KFGQPC، ٦٠٤ صفحة، ١٥ سطر).
// الصفحة مرسومة على مقاس ورقة مطبوعة نسبة ١:١.٤٩ وحبرها بياخد الورقة كلها،
// فبتدخل الشاشة كاملة من غير سكرول ومن غير فراغ على الجناب.
export const MUSHAF_TOTAL_PAGES = 604;
export const MUSHAF_ALL_BYTES = 198000000;

// صناديق الآيات لسه جاية من qcf-v2، ونفس الـ١٥ سطر في نفس الأماكن،
// فبنستخدم إحداثياتها ونعايرها على مقاس الصفحة اللي بتتعرض.
export const MUSHAF_PAGE_W = 1352;
export const MUSHAF_PAGE_H = 3270;

const IMAGES = 'https://cdn.jsdelivr.net/gh/QuranHub/quran-pages-images@master/kfgqpc/hafs-wasat';
const IMAGES_FALLBACK = 'https://raw.githubusercontent.com/QuranHub/quran-pages-images/master/kfgqpc/hafs-wasat';
const BOXES = 'https://cdn.jsdelivr.net/gh/bdsanxz/quran-images-registry@main/editions/qcf-v2/boxes';

export const MUSHAF_CACHE = 'mushaf-pages-v2';
export const MUSHAF_BOXES_CACHE = 'mushaf-boxes-v1';

const pad = (n: number) => String(n).padStart(3, '0');
export const pageImageUrl = (n: number) => `${IMAGES}/${n}.jpg`;
export const pageImageUrlFallback = (n: number) => `${IMAGES_FALLBACK}/${n}.jpg`;
export const pageBoxesUrl = (n: number) => `${BOXES}/${pad(n)}.json`;

/** مقاس ورقة كل صفحة: أول صفحتين ورقتهم أعرض شوية في الطبعة دي. */
export function pageSize(n: number): { w: number; h: number } {
  return n <= 2 ? { w: 843, h: 1140 } : { w: 807, h: 1205 };
}

export interface AyahBox {
  sura: number;
  ayah: number;
  box: [number, number, number, number];
}

export interface PageBoxes {
  page: number;
  ayahs: AyahBox[];
  surahs: { sura: number; line: number }[];
}

const memo = new Map<number, PageBoxes>();

/** صناديق الآيات على الصفحة — بتتحفظ في الكاش أول مرة، وبعدها بتشتغل أوفلاين. */
export async function loadPageBoxes(page: number): Promise<PageBoxes | null> {
  const cached = memo.get(page);
  if (cached) return cached;
  try {
    const res = await fetch(pageBoxesUrl(page));
    if (!res.ok) return null;
    const raw = (await res.json()) as {
      lines?: { line: number; type: string; sura?: number }[];
      glyphs?: { sura: number; ayah: number; box: number[] }[];
    };
    const merged = new Map<string, AyahBox>();
    for (const g of raw.glyphs ?? []) {
      const key = `${g.sura}:${g.ayah}`;
      const prev = merged.get(key);
      if (!prev) {
        merged.set(key, { sura: g.sura, ayah: g.ayah, box: [g.box[0], g.box[1], g.box[2], g.box[3]] });
      } else {
        prev.box[0] = Math.min(prev.box[0], g.box[0]);
        prev.box[1] = Math.min(prev.box[1], g.box[1]);
        prev.box[2] = Math.max(prev.box[2], g.box[2]);
        prev.box[3] = Math.max(prev.box[3], g.box[3]);
      }
    }
    const ayahs = [...merged.values()].sort((a, b) => a.box[1] - b.box[1] || b.box[0] - a.box[0]);
    const surahs = (raw.lines ?? [])
      .filter((l) => l.type === 'surah-header' && l.sura)
      .map((l) => ({ sura: l.sura as number, line: l.line }));
    const out: PageBoxes = { page, ayahs, surahs };
    memo.set(page, out);
    return out;
  } catch {
    return null;
  }
}

export async function isPageCached(page: number): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    return !!(await caches.match(pageImageUrl(page)));
  } catch {
    return false;
  }
}

export async function cachedPageCount(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  try {
    const cache = await caches.open(MUSHAF_CACHE);
    const keys = await cache.keys();
    return keys.length;
  } catch {
    return 0;
  }
}

/** بينزّل صفحة واحدة للكاش. الاستجابة opaque (من غير CORS) وده مسموح في Cache Storage. */
export async function cachePage(page: number): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  const url = pageImageUrl(page);
  const cache = await caches.open(MUSHAF_CACHE);
  if (await cache.match(url)) return true;
  try {
    const res = await fetch(url, { mode: 'no-cors' });
    await cache.put(url, res);
    return true;
  } catch {
    return false;
  }
}

export interface DownloadProgress {
  done: number;
  total: number;
  bytes: number;
}

/** تنزيل كل الصفحات الـ٦٠٤، مع تقدّم وإمكانية الإيقاف. */
export async function downloadAllPages(
  onProgress: (p: DownloadProgress) => void,
  shouldStop: () => boolean
): Promise<DownloadProgress> {
  const cache = await caches.open(MUSHAF_CACHE);
  let done = 0;
  let bytes = 0;
  const perPage = MUSHAF_ALL_BYTES / MUSHAF_TOTAL_PAGES;
  for (let page = 1; page <= MUSHAF_TOTAL_PAGES; page++) {
    if (shouldStop()) break;
    const url = pageImageUrl(page);
    if (!(await cache.match(url))) {
      try {
        const res = await fetch(url, { mode: 'no-cors' });
        await cache.put(url, res);
        bytes += perPage;
      } catch {
        /* نكمل الباقي */
      }
    } else {
      bytes += perPage;
    }
    done++;
    onProgress({ done, total: MUSHAF_TOTAL_PAGES, bytes });
  }
  return { done, total: MUSHAF_TOTAL_PAGES, bytes };
}
