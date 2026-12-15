import { useEffect, useMemo, useState } from 'react';
import { juzOfPage, mushafPage, normalizeArabic, pageOfAyah, surah, surahList, TOTAL_PAGES, toArabicDigits, type MushafPage, type PageAyah, type SurahMeta } from './lib/quran';
import { MushafPageView } from './MushafPageView';
import { MushafReader } from './MushafReader';
import { MUSHAF_TOTAL_PAGES } from './lib/mushafPages';
import SURAHS from './data/surahs.json';
import { updateSettings } from './lib/store';
import { arabicDate, todayKey } from './lib/dates';
import { saveQuran, type AppState } from './lib/store';
import { shortDate } from './lib/dates';

export function QuranScreen({ state, onToast, jumpTo, onJumpDone }: { state: AppState; onToast: (m: string) => void; jumpTo?: number | null; onJumpDone?: () => void }) {
  const [list, setList] = useState<SurahMeta[] | null>(null);
  const [listError, setListError] = useState('');
  const [pageNo, setPageNo] = useState<number | null>(null);
  const [page, setPage] = useState<MushafPage | null>(null);
  const [pageError, setPageError] = useState('');
  const [vw, setVw] = useState(() => (typeof window === 'undefined' ? 390 : window.innerWidth));
  const [jump, setJump] = useState('');

  useEffect(() => {
    const onResize = () => setVw(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // أقصى حجم بيسمح بيه عرض الصفحة: ٤٠ على التابلت واللابتوب، وأقل على الموبايل
  const maxFont = Math.max(20, Math.min(40, Math.floor((Math.min(vw, 900) - 96) / 10)));
  // الصفحة بتتكبر كلها مع بعض: العرض ٢٤em، فالخط بيتحسب من عرض الشاشة × تكبير المستخدم
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState('');
  const progress = state.settings.quran;
  // صفحة المصحف متقفولة دلوقتي لحد ما تظبيط السطور يخلص؛ القراءة العادية هي الافتراضي.
  const view = state.settings.quranView ?? 'mushaf';

  // التاب بيفتح على الاختيار: قائمة السور وكارت "كمّل من صفحة كذا" —
  // مش بيفتح صفحة لوحده. الصفحة بتتفتح بس لما هو يختار.
  // آخر صفحة وقف عندها: الصفحة المحفوظة صريحة، وإلا صفحة الورد اللي هو واقف عندها.
  const savedPage =
    state.settings.quranPage && state.settings.quranPage > 1
      ? state.settings.quranPage
      : state.settings.quran?.page && state.settings.quran.page > 1
        ? state.settings.quran.page
        : null;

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
    const target = Math.min(MUSHAF_TOTAL_PAGES, Math.max(1, n));
    setPageNo(target);
    setPage(null);
    setPageError('');
    if (view === 'mushaf') {
      setLoading(false);
      void updateSettings({ quranPage: target });
      return;
    }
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

  // في وضع القراءة العادية لازم نجيب نص الصفحة، لأن التاب بيفتح على آخر صفحة محفوظة.
  useEffect(() => {
    if (view !== 'plain' || pageNo === null || page || loading) return;
    void openPage(pageNo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, pageNo, page, loading]);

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
      readPages: state.settings.quran?.readPages ?? 0,
      updatedAt: new Date().toISOString()
    });
    onToast(`وقفتك اتحفظت: ${a.surahName} آية ${a.numberInSurah} · صفحة ${a.page}`);
  };

  const goToAyah = async (s: number, a: number) => {
    const target = await pageOfAyah(s, a);
    if (target) {
      void openPage(target);
      return;
    }
    const fallback = (SURAHS as { n: number; from: number }[]).find((x) => x.n === s);
    if (fallback) {
      onToast('مش لاقي الآية بالتحديد من غير نت — فتحت أول صفحة السورة');
      void openPage(fallback.from);
      return;
    }
    onToast('مش لاقي الآية دي');
  };

  const markAyah = async (s: number, a: number, page: number) => {
    await saveQuran({
      surah: s,
      ayah: a,
      page,
      juz: juzOfPage(page),
      surahName: (SURAHS as { n: number; name: string }[]).find((x) => x.n === s)?.name ?? `سورة ${s}`,
      readPages: state.settings.quran?.readPages ?? 0,
      updatedAt: new Date().toISOString()
    });
    onToast('وقفتك اتحفظت');
  };

  if (pageNo !== null) {
    const surahList = page?.surahs ?? [];
    // لو الصفحة فيها سورة واحدة، اسمها مكتوب جوه الصفحة نفسها — مش محتاجينه مرتين
    const surahNames = surahList.length > 1 ? surahList.map((s) => s.name).join(' · ') : '';
    return (
      <>
        {view === 'plain' ? (
        <div className="page-head">
          <button className="icon-btn" onClick={() => { setPageNo(null); setPage(null); }} aria-label="رجوع لقائمة السور">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="page-title">صفحة {toArabicDigits(pageNo)}</div>
            {surahNames ? <div className="page-sub">{surahNames}</div> : null}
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
        ) : null}

        {pageError ? <div className="callout" data-tone="warn"><span>{pageError}</span></div> : null}
        {loading ? <p className="hint">بجيب الصفحة…</p> : null}

        {view === 'plain' ? (
          <>
          <div className="reader-controls" style={{ gap: 'var(--s-2)' }}>
            <input
              className="input"
              style={{ maxWidth: 150 }}
              placeholder="سورة:آية"
              inputMode="numeric"
              value={jump}
              onChange={(e) => setJump(e.target.value)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                const m = jump.match(/^\s*(\d{1,3})\s*[:\s]\s*(\d{1,3})\s*$/);
                if (!m) return onToast('اكتبها كده: 18:10');
                void goToAyah(Number(m[1]), Number(m[2]));
              }}
            />
            <button
              className="btn btn-ghost btn-sm"
              type="button"
              onClick={() => {
                const m = jump.match(/^\s*(\d{1,3})\s*[:\s]\s*(\d{1,3})\s*$/);
                if (!m) return onToast('اكتبها كده: 18:10');
                void goToAyah(Number(m[1]), Number(m[2]));
              }}
            >
              روح
            </button>
          </div>

          <div className="reader-controls">
            <span className="hint">حجم الخط</span>
            <button
              className="icon-btn"
              type="button"
              aria-label="تصغير الخط"
              disabled={(state.settings.quranFont ?? 26) <= 20}
              onClick={() => void updateSettings({ quranFont: Math.max(20, (state.settings.quranFont ?? 26) - 2) })}
            >
              <span style={{ fontSize: 12 }}>أ−</span>
            </button>
            <span className="hint num">{state.settings.quranFont ?? 26}</span>
            <button
              className="icon-btn"
              type="button"
              aria-label="تكبير الخط"
              disabled={(state.settings.quranFont ?? 26) >= maxFont}
              onClick={() => void updateSettings({ quranFont: Math.min(maxFont, (state.settings.quranFont ?? 26) + 2) })}
            >
              <span style={{ fontSize: 16 }}>أ+</span>
            </button>
          </div>
          </>
        ) : null}

        {view === 'mushaf' && pageNo !== null ? (
          <MushafReader
            pageNo={pageNo}
            onPage={(n) => void openPage(n)}
            onAyah={(sura, ayah, page) => void markAyah(sura, ayah, page)}
            prefs={{
              tone: state.settings.quranPageTone ?? 'beige',
              zoom: state.settings.quranZoom ?? 1,
              chrome: state.settings.quranChrome ?? 'shown'
            }}
            onPrefs={(patch) =>
              void updateSettings({
                ...(patch.tone ? { quranPageTone: patch.tone } : {}),
                ...(patch.zoom ? { quranZoom: patch.zoom } : {}),
                ...(patch.chrome ? { quranChrome: patch.chrome } : {})
              })
            }
            onToast={onToast}
            onViewChange={(v) => void updateSettings({ quranView: v })}
            header={{
              title: `صفحة ${toArabicDigits(pageNo)} من ${toArabicDigits(TOTAL_PAGES)}`,
              sub: surahNames || undefined,
              onBack: () => {
                setPageNo(null);
                setPage(null);
              },
              chip:
                progress && progress.page !== pageNo
                  ? { label: `وقفتي · ${toArabicDigits(progress.page)}`, onClick: () => void openPage(progress.page) }
                  : undefined
            }}
          />
        ) : null}

        {view === 'plain' && page ? (
          <>
          <div className="reader-controls" style={{ justifyContent: 'flex-end' }}>
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => void updateSettings({ quranView: 'mushaf' })}>
              صفحة مصحف
            </button>
          </div>
          <div
            className={(state.settings.quranFont ?? 26) > 28 ? 'mushaf-wrap mushaf-wrap--rag' : 'mushaf-wrap'}
            style={{ fontSize: `${state.settings.quranFont ?? 26}px` }}
          >
            <MushafPageView page={page} markedSurah={progress?.surah} markedAyah={progress?.ayah} onPick={(a) => void bookmark(a)} />
          </div>
          </>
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

      <div className="card resume">
        <div>
          <div className="resume-title">
            {savedPage ? `كمّل من صفحة ${toArabicDigits(savedPage)}` : 'ابدأ من أول المصحف'}
          </div>
          <div className="hint">
            {progress
              ? `وقفتك: ${progress.surahName} · آية ${progress.ayah} · صفحة ${progress.page} · آخر قراءة ${shortDate(new Date(progress.updatedAt))}`
              : savedPage
                ? 'آخر صفحة كنت واقف عليها'
                : 'صفحة الفاتحة'}
          </div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => void openPage(savedPage ?? progress?.page ?? 1)}>
          {savedPage || progress ? 'كمّل' : 'افتح'}
        </button>
      </div>

      <div className="card khatma-card">
        <div className="panel-head">
          <h2 className="panel-title">خطة الختمة</h2>
          <span className="panel-note">٦٠٤ صفحة</span>
        </div>
        <div className="seg" style={{ marginBottom: 'var(--s-3)' }}>
          {[30, 60, 90].map((d) => (
            <button
              key={d}
              type="button"
              aria-pressed={(state.settings.khatma?.days ?? 0) === d}
              onClick={() =>
                void updateSettings({
                  khatma: state.settings.khatma?.days === d ? null : { days: d, start: todayKey() }
                })
              }
            >
              {d} يوم
            </button>
          ))}
        </div>
        {state.settings.khatma ? (
          <>
            <div className="khatma-line">
              <b className="num">{Math.ceil(604 / state.settings.khatma.days)}</b>
              <span>صفحة في اليوم عشان تخلص في {toArabicDigits(state.settings.khatma.days)} يوم</span>
            </div>
            <div className="khatma-line">
              <b className="num">{toArabicDigits(state.settings.quran?.readPages ?? 0)}</b>
              <span>من ٦٠٤ صفحة · فاضل {toArabicDigits(Math.max(0, 604 - (state.settings.quran?.readPages ?? 0)))}</span>
            </div>
            <div className="khatma-bar">
              <span style={{ width: `${Math.min(100, ((state.settings.quran?.readPages ?? 0) / 604) * 100)}%` }} />
            </div>
            <p className="hint" style={{ marginTop: 'var(--s-2)' }}>
              بدأت {arabicDate(new Date(state.settings.khatma.start))} — الخطة بتتحسب على عدد الصفحات اللي قرأتها،
              مش على الأيام، فلو فوّت يوم مش بتخسر صفحتك.
            </p>
          </>
        ) : (
          <p className="hint">اختار مدة، والتطبيق هيحسبلك صفحة كل يوم ويمشي معاك لحد الختمة.</p>
        )}
      </div>

      <div className="card wird-card">
        <div>
          <div className="resume-title">وردك الجاي</div>
          <div className="hint num">
            صفحات {toArabicDigits((progress?.readPages ?? 0) + 1)}–{toArabicDigits(Math.min(TOTAL_PAGES, (progress?.readPages ?? 0) + 4))} · قرأت {toArabicDigits(progress?.readPages ?? 0)} من {toArabicDigits(TOTAL_PAGES)}
          </div>
        </div>
        <button className="btn btn-primary btn-sm btn-inline" onClick={() => { window.location.hash = '#/wird'; }}>افتح الورد</button>
      </div>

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
