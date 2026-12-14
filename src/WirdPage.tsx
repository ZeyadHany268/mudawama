import { useState } from 'react';
import { juzOfPage, TOTAL_PAGES, toArabicDigits } from './lib/quran';
import { MushafReader } from './MushafReader';
import { updateSettings, saveQuran, type AppState } from './lib/store';

const PER_TURN = 4;

export function WirdPage({ state, onBack, onDone }: {
  state: AppState;
  onBack: () => void;
  onDone: (readPages: number) => void;
}) {
  const read = state.settings.quran?.readPages ?? 0;
  const start = Math.min(TOTAL_PAGES, read + 1);
  const end = Math.min(TOTAL_PAGES, read + PER_TURN);
  const [pageNo, setPageNo] = useState(start);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const finish = async () => {
    if (saving) return;
    setSaving(true);
    await saveQuran({
      surah: state.settings.quran?.surah ?? 1,
      ayah: state.settings.quran?.ayah ?? 1,
      page: pageNo,
      juz: juzOfPage(pageNo),
      surahName: state.settings.quran?.surahName ?? 'الفاتحة',
      readPages: end,
      updatedAt: new Date().toISOString()
    });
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

      {toast ? <div className="callout"><span>{toast}</span></div> : null}

      <MushafReader
        pageNo={pageNo}
        onPage={setPageNo}
        onAyah={() => setToast('وقفتك اتحفظت')}
        prefs={{ tone: state.settings.quranPageTone ?? 'beige', zoom: state.settings.quranZoom ?? 1 }}
        onPrefs={(patch) =>
          void updateSettings({
            ...(patch.tone ? { quranPageTone: patch.tone } : {}),
            ...(patch.zoom ? { quranZoom: patch.zoom } : {})
          })
        }
        onToast={setToast}
        bottomGap={140}
      />

      <p className="hint mt-4">
        الورد بيتحرك بعدد الصفحات اللي خلصتها، مش بالتاريخ. لو فاتك يوم، مبتتخطاش حاجة — بتكمل من الصفحة اللي وقفت عندها.
      </p>

      <div className="adhkar-bar">
        <button className="btn btn-primary btn-block" onClick={() => void finish()} disabled={saving || allRead}>
          {allRead ? 'خلصت المصحف' : `تم — قرأت صفحات ${toArabicDigits(start)}–${toArabicDigits(end)}`}
        </button>
      </div>
    </div>
  );
}
