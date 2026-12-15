import { useEffect, useMemo, useState } from 'react';
import { ADHKAR, ADHKAR_SOURCE, setLabel, type AdhkarKind } from './lib/adhkar';
import { getMeta, setMeta } from './lib/db';
import { todayKey } from './lib/dates';
import { toArabicDigits } from './lib/quran';

export function AdhkarPage({
  kind,
  onBack,
  onDone,
  doneLabel
}: {
  kind: AdhkarKind;
  onBack: () => void;
  onDone: () => void;
  doneLabel: string;
}) {
  const items = useMemo(() => ADHKAR[kind], [kind]);
  const storeKey = `adhkar:${kind}:${todayKey()}`;
  const [counts, setCounts] = useState<Record<number, number>>({});
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    getMeta<Record<number, number>>(storeKey)
      .then((saved) => {
        if (!alive) return;
        setCounts(saved ?? {});
        setReady(true);
      })
      .catch(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, [storeKey]);

  useEffect(() => {
    if (!ready) return;
    void setMeta(storeKey, counts);
  }, [counts, ready, storeKey]);

  const doneCount = items.filter((d) => (counts[d.id] ?? 0) >= d.count).length;
  const pct = items.length ? Math.round((doneCount / items.length) * 100) : 0;

  const bump = (d: { id: number; count: number }, delta: number) => {
    setCounts((prev) => {
      const next = Math.min(d.count, Math.max(0, (prev[d.id] ?? 0) + delta));
      if (delta > 0 && navigator.vibrate) navigator.vibrate(8);
      return { ...prev, [d.id]: next };
    });
  };

  return (
    <div className="adhkar-page">
      <header className="adhkar-head">
        <button className="icon-btn" onClick={onBack} aria-label="رجوع">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M9 6l6 6-6 6" /></svg>
        </button>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 className="adhkar-title">{setLabel(kind)}</h1>
          <p className="adhkar-sub num">{toArabicDigits(doneCount)} من {toArabicDigits(items.length)} · {toArabicDigits(pct)}٪</p>
        </div>
      </header>
      <div className="adhkar-progress" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>

      <div className="adhkar-list">
        {items.map((d) => {
          const c = counts[d.id] ?? 0;
          const complete = c >= d.count;
          return (
            <article key={d.id} className="adhkar-card" data-done={complete}>
              <button className="adhkar-tap" onClick={() => bump(d, 1)} type="button" aria-label={`عدّ ${d.id}`}>
                <span className="adhkar-text">{d.text}</span>
              </button>
              <div className="adhkar-foot">
                <span className="adhkar-count" data-done={complete}>
                  {complete ? 'تم ✓' : `${toArabicDigits(c)} / ${toArabicDigits(d.count)}`}
                </span>
                {d.count > 1 ? <span className="adhkar-repeat num">×{toArabicDigits(d.count)}</span> : null}
                {c > 0 && !complete ? (
                  <button className="adhkar-undo" onClick={() => bump(d, -1)} type="button" aria-label="ناقص واحد">−</button>
                ) : null}
                {d.source ? <span className="adhkar-source">{d.source}</span> : null}
              </div>
            </article>
          );
        })}
      </div>

      <p className="hint adhkar-credit">المصدر: {ADHKAR_SOURCE.name} — النص منقول زي ما هو.</p>

      <div className="adhkar-bar">
        <button className="btn btn-primary btn-block" onClick={onDone}>
          {doneCount === items.length ? doneLabel : 'خلصت'}
        </button>
      </div>
    </div>
  );
}
