import { useState } from 'react';
import { ayahRef, hadithRef, pickAyah, pickHadith } from './lib/daily';
import { toArabicDigits } from './lib/quran';

export function DailyCard() {
  const [open, setOpen] = useState(false);
  const ayah = pickAyah();
  const hadith = pickHadith();

  return (
    <section className="daily" aria-label="آية وحديث اليوم">
      <div className="daily-block">
        <div className="daily-head">
          <span className="daily-chip">آية اليوم</span>
          <span className="daily-ref num">{toArabicDigits(ayahRef(ayah))}</span>
        </div>
        <p className="daily-ayah">{ayah.text}</p>
      </div>

      <div className="daily-block">
        <div className="daily-head">
          <span className="daily-chip daily-chip--gold">حديث اليوم</span>
          <span className="daily-ref num">{toArabicDigits(hadithRef(hadith))}</span>
        </div>
        <p className={open ? 'daily-hadith' : 'daily-hadith is-clamped'}>{hadith.text}</p>
        <button className="daily-more" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
          {open ? 'اقصر' : 'اقرأ الحديث كامل'}
        </button>
      </div>

      <p className="daily-source">
        الآية بالرسم العثماني من <a href="https://api.alquran.cloud" target="_blank" rel="noreferrer noopener">api.alquran.cloud</a>
        {' '}· الحديث من{' '}
        <a href={hadith.source} target="_blank" rel="noreferrer noopener">
          sunnah.com
        </a>{' '}
        (الحديث {toArabicDigits(hadith.n)})
      </p>
    </section>
  );
}
