/**
 * أيقونات الشريط العلوي: سبحة كاملة (حلقة حبات + حبة إمام + خيط متدلّي) وقبلة
 * (الكعبة بسهم رايح ناحيتها). مرسومة بالمسارات بدل الإيموجي عشان تفضل واضحة
 * على أي مقاس، ومرسومة تاني بعد ما كانت حبات صغيرة مبقتش تتقرا على الموبايل.
 */

const BEADS: [number, number][] = Array.from({ length: 13 }, (_, i) => {
  const a = (-90 + i * (360 / 13)) * (Math.PI / 180);
  return [Number((12 + 6.9 * Math.cos(a)).toFixed(2)), Number((9.6 + 6.9 * Math.sin(a)).toFixed(2))];
});

export function TasbeehIcon({ size = 19, color }: { size?: number; color?: string }) {
  const c = color ?? 'currentColor';
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={c} aria-hidden="true" style={{ display: 'block' }}>
      {BEADS.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r={1.05} />
      ))}
      {/* حبة الإمام في الآخر، أكبر شوية، والخيط اللي نازل منها */}
      <circle cx="12" cy="16.7" r="2" />
      <path d="M12 18.9v1.6" stroke={c} strokeWidth="1.3" strokeLinecap="round" />
      <path
        d="M12 20.6c0 1-1.6 1.4-2.4 2M12 20.6c0 1 1.6 1.4 2.4 2M12 20.6V23"
        stroke={c}
        strokeWidth="1.2"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

export function QiblaIcon({ size = 19, color }: { size?: number; color?: string }) {
  const c = color ?? 'currentColor';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={c}
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      {/* الكعبة بكسرتها */}
      <rect x="9.8" y="3" width="10" height="9.2" rx="0.8" />
      <path d="M9.8 6h10" />
      {/* سهم رايح ناحيتها */}
      <path d="M4 20.4 8.8 15.6" />
      <path d="M5.6 15.6h3.2v3.2" />
    </svg>
  );
}
