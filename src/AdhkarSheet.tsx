import { useEffect, useState } from 'react';
import { adhkar, type Dhikr } from './lib/adhkar';
import { Sheet } from './components';

export function AdhkarSheet({ title, onClose, onDone }: { title: string; onClose: () => void; onDone: () => void }) {
  const [items, setItems] = useState<Dhikr[] | null>(null);
  const [error, setError] = useState('');
  const [counts, setCounts] = useState<Record<number, number>>({});

  useEffect(() => {
    let alive = true;
    adhkar()
      .then((d) => alive && setItems(d))
      .catch(() => alive && setError('مش قادر أجيب الأذكار دلوقتي. محتاج نت'));
    return () => {
      alive = false;
    };
  }, []);

  const total = items?.length ?? 0;
  const done = items?.filter((d) => (counts[d.id] ?? 0) >= d.repeat).length ?? 0;

  return (
    <Sheet title={title} onClose={onClose}>
      {error ? <div className="callout" data-tone="warn"><span>{error}</span></div> : null}
      {!items && !error ? <p className="hint">بجيب الأذكار…</p> : null}
      {items ? (
        <>
          <p className="hint" style={{ marginBottom: 12 }}>
            {done} من {total} خلصوا · المصدر: حصن المسلم (باب أذكار الصباح والمساء)
          </p>
          <div className="stack-3">
            {items.map((d) => {
              const c = counts[d.id] ?? 0;
              const complete = c >= d.repeat;
              return (
                <button
                  key={d.id}
                  type="button"
                  className="dhikr"
                  data-done={complete}
                  onClick={() => setCounts((prev) => ({ ...prev, [d.id]: Math.min(d.repeat, (prev[d.id] ?? 0) + 1) }))}
                >
                  <span className="dhikr-text">{d.text}</span>
                  <span className="dhikr-count num" data-done={complete}>
                    {complete ? '✓' : `${c}/${d.repeat}`}
                  </span>
                </button>
              );
            })}
          </div>
          <button className="btn btn-primary btn-block mt-4" onClick={() => { onDone(); onClose(); }}>
            خلصت الورد
          </button>
        </>
      ) : null}
    </Sheet>
  );
}
