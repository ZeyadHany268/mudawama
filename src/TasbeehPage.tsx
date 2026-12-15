import { useEffect, useState } from 'react';
import { loadCounts, nextCount, rounds, saveCounts, TASBEEH_PRESETS, TASBEEH_TARGETS, type Counts } from './lib/tasbeeh';
import { toArabicDigits } from './lib/quran';

export function TasbeehPage({ onBack }: { onBack: () => void }) {
  const [counts, setCounts] = useState<Counts>(() => loadCounts());
  const [presetId, setPresetId] = useState(TASBEEH_PRESETS[0].id);
  const [target, setTarget] = useState(33);
  const [askingReset, setAskingReset] = useState(false);

  const preset = TASBEEH_PRESETS.find((p) => p.id === presetId) ?? TASBEEH_PRESETS[0];
  const count = counts[presetId] ?? 0;
  const r = rounds(count, target);

  useEffect(() => {
    saveCounts(counts);
  }, [counts]);

  const tap = () => {
    const next = nextCount(count);
    setCounts((c) => ({ ...c, [presetId]: next }));
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(next % Math.max(1, target) === 0 ? 45 : 12);
    }
  };

  const reset = () => {
    if (!askingReset) {
      setAskingReset(true);
      return;
    }
    setCounts((c) => ({ ...c, [presetId]: 0 }));
    setAskingReset(false);
  };

  const R = 132;
  const C = 2 * Math.PI * R;

  return (
    <div className="tasbeeh">
      <div className="tasbeeh-head">
        <button className="icon-btn" onClick={onBack} aria-label="رجوع">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
        <h1>السبحة</h1>
        <button className={`tasbeeh-reset${askingReset ? ' is-asking' : ''}`} onClick={reset} onBlur={() => setAskingReset(false)}>
          {askingReset ? 'متأكد؟' : 'تصفير'}
        </button>
      </div>

      <div className="tasbeeh-presets" role="tablist" aria-label="الذكر">
        {TASBEEH_PRESETS.map((p) => (
          <button
            key={p.id}
            role="tab"
            aria-selected={p.id === presetId}
            className="tasbeeh-preset"
            onClick={() => {
              setPresetId(p.id);
              setAskingReset(false);
            }}
          >
            {p.text}
          </button>
        ))}
      </div>

      <button className="tasbeeh-dial" onClick={tap} aria-label={`عدّ ${preset.text}`}>
        <svg viewBox="0 0 300 300" className="tasbeeh-ring" aria-hidden="true">
          <circle cx="150" cy="150" r={R} className="tasbeeh-ring-track" />
          <circle
            cx="150"
            cy="150"
            r={R}
            className="tasbeeh-ring-fill"
            strokeDasharray={`${C * r.pct} ${C}`}
            transform="rotate(-90 150 150)"
          />
        </svg>
        <span className="tasbeeh-count num">{toArabicDigits(count)}</span>
        <span className="tasbeeh-of num">
          من {toArabicDigits(target)}
          {r.done > 0 ? ` · خلصت ${toArabicDigits(r.done)} لفة` : ''}
        </span>
      </button>

      <div className="tasbeeh-targets" role="group" aria-label="الهدف">
        {TASBEEH_TARGETS.map((t) => (
          <button key={t} className="seg-btn num" aria-pressed={target === t} onClick={() => setTarget(t)}>
            {toArabicDigits(t)}
          </button>
        ))}
      </div>

      <p className="tasbeeh-hint">دوس في النص وعدّ. العدد بيتحفظ على جهازك، وكل ذكر ليه عدّاده.</p>
    </div>
  );
}
