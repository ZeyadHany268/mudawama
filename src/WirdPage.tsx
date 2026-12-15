import { useEffect, useState } from 'react';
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

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3000);
    return () => window.clearTimeout(t);
  }, [toast]);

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
    <MushafReader
      pageNo={pageNo}
      onPage={setPageNo}
      onAyah={() => setToast('وقفتك اتحفظت')}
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
      onToast={setToast}
      notice={toast || undefined}
      variant="wird"
      header={{
        title: 'ورد القرآن',
        sub: allRead
          ? 'خلصت المصحف كله'
          : `صفحات ${toArabicDigits(start)}–${toArabicDigits(end)} · قرأت ${toArabicDigits(read)} من ${toArabicDigits(TOTAL_PAGES)}`,
        onBack,
        action: {
          label: allRead ? 'خلصت المصحف' : `تم — قرأت ${toArabicDigits(start)}–${toArabicDigits(end)}`,
          onClick: () => void finish(),
          disabled: saving || allRead
        }
      }}
    />
  );
}
