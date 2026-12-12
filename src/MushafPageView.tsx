import { splitBismillah, toArabicDigits, type MushafPage } from './lib/quran';

export function MushafPageView({
  page,
  markedSurah,
  markedAyah,
  onPick
}: {
  page: MushafPage;
  markedSurah?: number;
  markedAyah?: number;
  onPick?: (a: MushafPage['ayahs'][number]) => void;
}) {
  let currentSurah = 0;
  return (
    <div className="mushaf" dir="rtl">
      {page.ayahs.map((a) => {
        const start = a.numberInSurah === 1 && a.surah !== currentSurah;
        if (start) currentSurah = a.surah;
        const { bismillah, text } = splitBismillah(a);
        const marked = markedSurah === a.surah && markedAyah === a.numberInSurah;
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
              role={onPick ? 'button' : undefined}
              tabIndex={onPick ? 0 : undefined}
              onClick={() => onPick?.(a)}
              onKeyDown={(e) => {
                if (!onPick) return;
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPick(a);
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
  );
}
