import { useEffect, type ReactNode } from 'react';
import type { DayStat } from './lib/stats';
import { toArabicDigits } from './lib/quran';

export function Ring({ pct, done, total }: { pct: number; done: number; total: number }) {
  const complete = pct >= 1;
  const r = 45;
  const c = 2 * Math.PI * r;
  const filled = Math.max(0, Math.min(1, pct)) * c;
  return (
    <div className="ring" data-complete={complete} role="img" aria-label={`${done} من ${total} خلصوا`}>
      <svg width="104" height="104" viewBox="0 0 104 104">
        <defs>
          <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="var(--brand)" />
            <stop offset="100%" stopColor="var(--brand-2)" />
          </linearGradient>
        </defs>
        <circle cx="52" cy="52" r={r} fill="none" stroke="var(--surface-3)" strokeWidth="10" />
        {filled > 0 ? <circle
          cx="52"
          cy="52"
          r={r}
          fill="none"
          stroke="url(#ringGrad)"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={`${filled} ${c - filled}`}
          style={{ transition: 'stroke-dasharray 0.5s ease' }}
        /> : null}
      </svg>
      <div className="ring-label">
        <div>
          <div className="ring-pct num">{toArabicDigits(Math.round(pct * 100))}٪</div>
          <div className="ring-frac num">
            {toArabicDigits(done)} من {toArabicDigits(total)}
          </div>
        </div>
      </div>
    </div>
  );
}

function cellColor(pct: number): string {
  if (pct <= 0) return 'var(--surface-2)';
  if (pct < 0.35) return 'color-mix(in srgb, var(--brand) 26%, var(--surface-2))';
  if (pct < 0.7) return 'color-mix(in srgb, var(--brand) 52%, var(--surface-2))';
  if (pct < 1) return 'color-mix(in srgb, var(--brand) 76%, var(--surface-2))';
  return 'var(--brand)';
}

export function Heatmap({ days }: { days: DayStat[] }) {
  return (
    <>
      <div className="heat" role="img" aria-label="خريطة آخر ١٢ أسبوع">
        {days.map((d, i) => (
          <div
            key={d.date}
            className="heat-cell"
            data-today={i === days.length - 1}
            title={`${d.date} — ${Math.round(d.pct * 100)}%`}
            style={{ background: cellColor(d.pct) }}
          />
        ))}
      </div>
      <div className="heat-legend">
        <span>أقل</span>
        <i className="heat-cell" style={{ background: 'var(--surface-2)' }} />
        <i className="heat-cell" style={{ background: 'color-mix(in srgb, var(--brand) 26%, var(--surface-2))' }} />
        <i className="heat-cell" style={{ background: 'color-mix(in srgb, var(--brand) 52%, var(--surface-2))' }} />
        <i className="heat-cell" style={{ background: 'color-mix(in srgb, var(--brand) 76%, var(--surface-2))' }} />
        <i className="heat-cell" style={{ background: 'var(--brand)' }} />
        <span>كامل</span>
      </div>
    </>
  );
}

export function Bars({
  data,
  highlightBest = true
}: {
  data: { label: string; pct: number }[];
  highlightBest?: boolean;
}) {
  const best = Math.max(...data.map((d) => d.pct), 0);
  return (
    <div className="bars" role="img" aria-label="النسبة لكل فترة">
      {data.map((d) => (
        <div key={d.label} className="bar-col" data-best={highlightBest && best > 0 && d.pct === best}>
          <div className="bar-track">
            {d.pct > 0 ? <div className="bar-fill" style={{ height: `${Math.max(4, Math.round(d.pct * 100))}%` }} /> : null}
          </div>
          <span className="bar-label">{d.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Spark({ values }: { values: number[] }) {
  return (
    <div className="spark" aria-hidden="true">
      {values.map((v, i) => (
        <i key={i} data-on={v > 0} style={{ height: v > 0 ? '100%' : '55%' }} />
      ))}
    </div>
  );
}

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [onClose]);

  return (
    <div className="scrim" onClick={onClose} role="presentation">
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2 className="sheet-title">{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="إغلاق">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Toast({ message, actionLabel, onAction }: { message: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <div className="toast" role="status">
      <div className="toast-inner">
        <span>{message}</span>
        {actionLabel && onAction ? (
          <button onClick={onAction}>{actionLabel}</button>
        ) : null}
      </div>
    </div>
  );
}

export function Check({ on }: { on: boolean }) {
  return on ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 6 9 17l-5-5" />
    </svg>
  ) : null;
}

export function IconToday() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" />
      <path d="m8.5 12.5 2.5 2.5 4.5-5" />
    </svg>
  );
}

export function IconBook() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5ZM4 20.5A2.5 2.5 0 0 1 6.5 18H20M8 7h8M8 11h6" />
    </svg>
  );
}

export function IconChart() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
    </svg>
  );
}

export function IconList() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
    </svg>
  );
}

export function IconGear() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-1.87-.34 1.7 1.7 0 0 0-1 1.55V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 8.9 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 4.6 9a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.55V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.14.36.4.66.73.85H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.15Z" />
    </svg>
  );
}
