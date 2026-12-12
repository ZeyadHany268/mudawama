import { useEffect, useMemo, useState } from 'react';
import { mushafPage, normalizeArabic, surah, surahList, TOTAL_PAGES, toArabicDigits, type MushafPage, type PageAyah, type SurahMeta } from './lib/quran';
import { saveQuran, type AppState } from './lib/store';
import { shortDate } from './lib/dates';

const MARKS = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/;

function stripMarks(text: string): string {
  let out = '';
  for (const ch of text) {
    if (MARKS.test(ch)) continue;
    out += ch === 'ٱ' || ch === 'أ' || ch === 'إ' || ch === 'آ' ? 'ا' : ch;
  }
  return out.replace(/\s+/g, ' ');
}

function splitBismillah(a: PageAyah): { bismillah: string | null; text: string } {
  if (a.numberInSurah !== 1 || a.surah === 1 || a.surah === 9) return { bismillah: null, text: a.text };
  const phrase = 'بسم الله الرحمن الرحيم';
  const normalized = stripMarks(a.text);
  if (!normalized.startsWith(phrase)) return { bismillah: null, text: a.text };
  let seen = 0;
  let i = 0;
  while (i < a.text.length && seen < phrase.length) {
    if (!MARKS.test(a.text[i])) seen++;
    i++;
  }
  while (i < a.text.length && MARKS.test(a.text[i])) i++;
  return { bismillah: a.text.slice(0, i).trim(), text: a.text.slice(i).trim() };
}

export function QuranScreen({ state, onToast, jumpTo, onJumpDone }: { state: AppState; onToast: (m: string) => void; jumpTo?: number | null; onJumpDone?: () => void }) {
  const [list, setList] = useState<SurahMeta[] | null>(null);
  const [listError, setListError] = useState('');
  const [pageNo, setPageNo] = useState<number | null>(null);
  const [page, setPage] = useState<MushafPage | null>(null);
  const [pageError, setPageError] = useState('');
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const progress = state.settings.quran;

  useEffect(() => {
    let alive = true;
    surahList()
      .then((l) => alive && setList(l))
      .catch(() => alive && setListError('مش قادر أجيب قائمة السور. محتاج نت مرة واحدة.'));
    return () => {
      alive = false;
    };
  }, []);

  const openPage = async (n: number) => {
    const target = Math.min(TOTAL_PAGES, Math.max(1, n));
    setPageNo(target);
    setPage(null);
    setPageError('');
    setLoading(true);
    try {
      const p = await mushafPage(target);
      setPage(p);
    } catch {
      setPageError('مش قادر أجيب الصفحة دلوقتي');
    } finally {
      setLoading(false);
    }
  };

  const openSurah = async (n: number) => {
    try {
      const ayahs = await surah(n);
      await openPage(ayahs[0]?.page ?? 1);
    } catch {
      onToast('مش قادر أفتح السورة دلوقتي');
    }
  };

  useEffect(() => {
    if (jumpTo) {
      void openPage(jumpTo);
      onJumpDone?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jumpTo]);

  const filtered = useMemo(() => {
    if (!list) return [];
    const q = query.trim();
    if (!q) return list;
    const nq = normalizeArabic(q);
    return list.filter((s) => normalizeArabic(s.name).includes(nq) || String(s.number) === q);
  }, [list, query]);

  const bookmark = async (a: PageAyah) => {
    await saveQuran({
      surah: a.surah,
      ayah: a.numberInSurah,
      page: a.page,
      juz: a.juz,
      surahName: a.surahName,
      updatedAt: new Date().toISOString()
    });
    onToast(`وقفتك اتحفظت: ${a.surahName} آية ${a.numberInSurah} · صفحة ${a.page}`);
  };

  if (pageNo !== null) {
    const surahNames = page?.surahs.map((s) => s.name).join(' · ') ?? '';
    let currentSurah = 0;
    return (
      <>
        <div className="page-head">
          <button className="icon-btn" onClick={() => { setPageNo(null); setPage(null); }} aria-label="رجوع لقائمة السور">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="page-title">صفحة {toArabicDigits(pageNo)}</div>
            <div className="page-sub">{surahNames || '…'}</div>
          </div>
          {progress && progress.page !== pageNo ? (
            <button className="chip chip-brand" onClick={() => void openPage(progress.page)} type="button" style={{ flex: 'none' }}>
              وقفتي · {toArabicDigits(progress.page)}
            </button>
          ) : null}
          <button className="icon-btn" onClick={() => void openPage(pageNo - 1)} disabled={pageNo <= 1} aria-label="الصفحة السابقة">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          <button className="icon-btn" onClick={() => void openPage(pageNo + 1)} disabled={pageNo >= TOTAL_PAGES} aria-label="الصفحة التالية">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
        </div>

        {pageError ? <div className="callout" data-tone="warn"><span>{pageError}</span></div> : null}
        {loading ? <p className="hint">بجيب الصفحة…</p> : null}

        {page ? (
          <div className="mushaf" dir="rtl">
            {page.ayahs.map((a) => {
              const start = a.numberInSurah === 1 && a.surah !== currentSurah;
              if (start) currentSurah = a.surah;
              const { bismillah, text } = splitBismillah(a);
              const marked = progress?.surah === a.surah && progress?.ayah === a.numberInSurah;
              return (
                <span key={`${a.surah}-${a.numberInSurah}`}>
                  {start ? (
                    <span className="mushaf-bismillah">
                      {a.surahName}
                      {bismillah ? <span style={{ display: 'block' }}>{bismillah}</span> : null}
                    </span>
                  ) : null}
                  <span
                    className="mushaf-ayah"
                    data-mark={marked}
                    role="button"
                    tabIndex={0}
                    onClick={() => void bookmark(a)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        void bookmark(a);
                      }
                    }}
                    title={`${a.surahName} ${a.numberInSurah}`}
                  >
                    {text}
                    <span className="mushaf-num">{toArabicDigits(a.numberInSurah)}</span>
                  </span>{' '}
                </span>
              );
            })}
          </div>
        ) : null}

        <div className="page-nav">
          <button className="btn btn-ghost btn-sm" disabled={pageNo <= 1} onClick={() => void openPage(pageNo - 1)}>الصفحة السابقة</button>
          <span className="hint num">صفحة {toArabicDigits(pageNo)} من {toArabicDigits(TOTAL_PAGES)}</span>
          <button className="btn btn-ghost btn-sm" disabled={pageNo >= TOTAL_PAGES} onClick={() => void openPage(pageNo + 1)}>الصفحة التالية</button>
        </div>
        <p className="hint mt-4">دوس على أي آية عشان تحفظ وقفتك عندها.</p>
      </>
    );
  }

  return (
    <>
      <div className="hello">
        <h1>القرآن</h1>
        <p>صفحات المصحف زي المطبوع، والتطبيق بيحفظ وقفتك فين.</p>
      </div>

      {progress ? (
        <div className="card resume">
          <div>
            <div className="resume-title">وقفتك: {progress.surahName} · آية {progress.ayah}</div>
            <div className="hint">صفحة {progress.page} · جزء {progress.juz} · آخر قراءة {shortDate(new Date(progress.updatedAt))}</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => void openPage(progress.page)}>كمّل</button>
        </div>
      ) : null}

      {listError ? <div className="callout" data-tone="warn"><span>{listError}</span></div> : null}

      <label className="field mt-4">
        <input className="input" placeholder="دور على سورة…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      <div className="surah-list">
        {filtered.map((s) => (
          <button key={s.number} className="surah-row" onClick={() => void openSurah(s.number)} type="button">
            <span className="surah-num num">{s.number}</span>
            <span style={{ flex: 1, textAlign: 'start' }}>
              <span className="surah-name">{s.name}</span>
              <span className="hint" style={{ display: 'block' }}>{s.type} · {s.ayahs} آية</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
        ))}
      </div>
    </>
  );
}
