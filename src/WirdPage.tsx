import { useEffect, useState } from 'react';
import { mushafPage, TOTAL_PAGES, toArabicDigits, type MushafPage } from './lib/quran';
import { MushafPageView } from './MushafPageView';
import { saveQuran, type AppState } from './lib/store';

const PER_TURN = 4;

export function WirdPage({ state, onBack, onDone }: {
  state: AppState;
  onBack: () => void;
  onDone: (readPages: number) => void;
}) {
  const read = state.settings.quran?.readPages ?? 0;
  const start = Math.min(TOTAL_PAGES, read + 1);
  const end = Math.min(TOTAL_PAGES, read + PER_TURN);
  const [pages, setPages] = useState<MushafPage[] | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    setPages(null);
    setError('');
    const wanted: number[] = [];
    for (let n = start; n <= end; n++) wanted.push(n);
    Promise.all(wanted.map((n) => mushafPage(n)))
      .then((list) => alive && setPages(list))
      .catch(() => alive && setError('مش قادر أجيب الصفحات دلوقتي. محتاج نت.'));
    return () => {
      alive = false;
    };
  }, [start, end]);

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    const last = pages?.[pages.length - 1];
    const lastAyah = last?.ayahs[last.ayahs.length - 1];
    if (lastAyah) {
      await saveQuran({
        surah: lastAyah.surah,
        ayah: lastAyah.numberInSurah,
        page: lastAyah.page,
        juz: lastAyah.juz,
        surahName: lastAyah.surahName,
        readPages: end,
        updatedAt: new Date().toISOString()
      });
    }
    onDone(end);
  };

  const allRead = read >= TOTAL_PAGES;

  return (
    <div className="app adhkar-app">
      <header className="adhkar-head">
        <button className="icon-btn" onClick={onBack} aria-label="رجوع">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="adhkar-title">ورد القرآن</h1>
          <p className="adhkar-sub num">
            {allRead ? 'خلصت المصحف كله' : `صفحات ${toArabicDigits(start)}–${toArabicDigits(end)}`} · قرأت {toArabicDigits(read)} من {toArabicDigits(TOTAL_PAGES)}
          </p>
        </div>
      </header>

      <div className="adhkar-progress" aria-hidden="true">
        <span style={{ width: `${Math.round((read / TOTAL_PAGES) * 100)}%` }} />
      </div>

      {error ? <div className="callout" data-tone="warn"><span>{error}</span></div> : null}
      {!pages && !error ? <p className="hint">بجيب الورد…</p> : null}

      {pages?.map((p) => (
        <section key={p.number} className="wird-page">
          <div className="wird-page-head">
            <span>صفحة {toArabicDigits(p.number)}</span>
            <span className="hint">{p.surahs.map((s) => s.name).join(' · ')}</span>
          </div>
          <MushafPageView page={p} />
        </section>
      ))}

      <p className="hint mt-4">
        الورد بيتحرك بعدد الصفحات اللي خلصتها، مش بالتاريخ. لو فاتك يوم، مبتتخطاش حاجة — بتكمل من الصفحة اللي وقفت عندها.
      </p>

      <div className="adhkar-bar">
        <button className="btn btn-primary btn-block" onClick={() => void finish()} disabled={!pages || saving || allRead}>
          {allRead ? 'خلصت المصحف' : `تم — قرأت صفحات ${toArabicDigits(start)}–${toArabicDigits(end)}`}
        </button>
      </div>
    </div>
  );
}
