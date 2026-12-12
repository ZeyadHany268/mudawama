import { useEffect, useMemo, useState } from 'react';
import { surah, surahList, type Ayah, type SurahMeta } from './lib/quran';
import { saveQuran, type AppState } from './lib/store';
import { shortDate } from './lib/dates';

const PER_PAGE = 20;

export function QuranScreen({ state, onToast }: { state: AppState; onToast: (m: string) => void }) {
  const [list, setList] = useState<SurahMeta[] | null>(null);
  const [listError, setListError] = useState('');
  const [open, setOpen] = useState<number | null>(null);
  const [ayahs, setAyahs] = useState<Ayah[] | null>(null);
  const [ayahError, setAyahError] = useState('');
  const [page, setPage] = useState(0);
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

  const openSurah = async (n: number, atAyah?: number) => {
    setOpen(n);
    setAyahs(null);
    setAyahError('');
    setPage(atAyah ? Math.floor((atAyah - 1) / PER_PAGE) : 0);
    try {
      const a = await surah(n);
      setAyahs(a);
    } catch {
      setAyahError('مش قادر أجيب السورة دلوقتي');
    }
  };

  const filtered = useMemo(() => {
    if (!list) return [];
    const q = query.trim();
    if (!q) return list;
    return list.filter((s) => s.name.includes(q) || String(s.number) === q);
  }, [list, query]);

  const bookmark = async (a: Ayah) => {
    if (!open || !list) return;
    await saveQuran({
      surah: open,
      ayah: a.numberInSurah,
      page: a.page,
      juz: a.juz,
      surahName: list.find((s) => s.number === open)?.name ?? `سورة ${open}`,
      updatedAt: new Date().toISOString()
    });
    onToast(`وقفتك اتحفظت: ${list.find((s) => s.number === open)?.name} آية ${a.numberInSurah}`);
  };

  if (open) {
    const meta = list?.find((s) => s.number === open);
    const slice = ayahs ? ayahs.slice(page * PER_PAGE, page * PER_PAGE + PER_PAGE) : [];
    const pages = ayahs ? Math.ceil(ayahs.length / PER_PAGE) : 0;
    return (
      <>
        <div className="quran-head">
          <button className="icon-btn" onClick={() => { setOpen(null); setAyahs(null); }} aria-label="رجوع">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          <div style={{ flex: 1 }}>
            <h1 className="quran-title">{meta?.name ?? `سورة ${open}`}</h1>
            <p className="hint">{meta ? `${meta.type} · ${meta.ayahs} آية` : ''}</p>
          </div>
        </div>

        {ayahError ? <div className="callout" data-tone="warn"><span>{ayahError}</span></div> : null}
        {!ayahs && !ayahError ? <p className="hint">بجيب السورة…</p> : null}

        <div className="ayahs">
          {slice.map((a) => {
            const isMark = progress?.surah === open && progress?.ayah === a.numberInSurah;
            return (
              <button key={a.numberInSurah} className="ayah" data-mark={isMark} onClick={() => void bookmark(a)} type="button">
                <span className="ayah-text">{a.text}</span>
                <span className="ayah-num num">{a.numberInSurah}</span>
                {isMark ? <span className="ayah-mark">وقفتك</span> : null}
              </button>
            );
          })}
        </div>

        {pages > 1 ? (
          <div className="quran-nav">
            <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>السابق</button>
            <span className="hint num">{page + 1} / {pages}</span>
            <button className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => setPage((p) => Math.min(pages - 1, p + 1))}>التالي</button>
          </div>
        ) : null}
        <p className="hint mt-4">دوس على أي آية عشان تحفظ وقفتك عندها.</p>
      </>
    );
  }

  return (
    <>
      <div className="hello">
        <h1>القرآن</h1>
        <p>اقرا الورد من هنا، والتطبيق بيحفظ وقفتك فين.</p>
      </div>

      {progress ? (
        <div className="card resume">
          <div>
            <div className="resume-title">وقفتك: {progress.surahName} · آية {progress.ayah}</div>
            <div className="hint">صفحة {progress.page} · جزء {progress.juz} · آخر قراءة {shortDate(new Date(progress.updatedAt))}</div>
          </div>
          <button className="btn btn-primary btn-sm" onClick={() => void openSurah(progress.surah, progress.ayah)}>كمّل</button>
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
