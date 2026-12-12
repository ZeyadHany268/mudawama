const PATHS: Record<string, string> = {
  sunrise: 'M12 3v3M5.6 6.6l2.1 2.1M2 13h3M19 13h3M16.3 8.7l2.1-2.1M8 17a4 4 0 0 1 8 0M3 17h18M3 21h18',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 1v3M12 20v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M1 12h3M20 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1',
  sunset: 'M12 3v3M5.6 6.6l2.1 2.1M2 13h3M19 13h3M16.3 8.7l2.1-2.1M8 17a4 4 0 0 1 8 0M3 17h18M12 17v4M9 21h6',
  cloudsun: 'M12 4V2M6.3 5.3 4.9 3.9M4 11H2M18.9 5.3l1.4-1.4M12 8a3 3 0 1 0 0 6M17 19H7a4 4 0 0 1 .6-8 5 5 0 0 1 9.4 1.4A3.3 3.3 0 0 1 17 19Z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z',
  book: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5V5.5ZM4 20.5A2.5 2.5 0 0 1 6.5 18H20M8 7h8M8 11h6',
  beads: 'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM5 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM19 8a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM8 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM16 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4ZM12 19v2',
  drop: 'M12 3s6 6.5 6 10.5a6 6 0 0 1-12 0C6 9.5 12 3 12 3Z',
  run: 'M13 5a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM9 21l2.5-5-3-3 1-4 3 2 3 1M7 13l-2 3M14.5 16l2.5 5',
  dumbbell: 'M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10',
  salad: 'M4 12h16a8 8 0 0 1-16 0ZM8 8c0-2 2-3 4-3s4 1 4 3M9 5c1-1 2-1.5 3-1.5',
  sleep: 'M3 18v-6h18v6M3 18h18M6 12V8h5v4M14 12V7h4v5',
  pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z',
  target: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 11a1 1 0 1 0 0 2 1 1 0 0 0 0-2Z',
  heart: 'M12 20s-7-4.6-7-9.3A4 4 0 0 1 12 8a4 4 0 0 1 7 2.7C19 15.4 12 20 12 20Z',
  flame: 'M12 22c3.9 0 6-2.4 6-5.6 0-3.4-3-5.2-3.6-8.4-2 1.4-2.7 3-2.7 4.6-1-.6-1.6-1.8-1.6-3.2C8.4 11 6 12.9 6 16.4 6 19.6 8.1 22 12 22Z',
  mosque: 'M12 3c2.5 2 4 3.6 4 5.5H8C8 6.6 9.5 5 12 3ZM5 21v-8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v8M3 21h18M10 21v-4h4v4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7v5l3 2',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8V16a3 3 0 0 0 4 2.8M15 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8V16a3 3 0 0 1-4 2.8M12 4v16',
  trophy: 'M8 4h8v5a4 4 0 0 1-8 0V4ZM8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 13v4M9 21h6M10 21c0-2 1-4 2-4s2 2 2 4',
  warning: 'M12 3 2.5 20h19L12 3ZM12 9v5M12 17.5v.5',
  chevron: 'M15 6l-6 6 6 6'
};

export const GLYPH_KEYS = [
  'sunrise', 'sun', 'cloudsun', 'sunset', 'moon', 'book', 'beads', 'drop',
  'run', 'dumbbell', 'salad', 'sleep', 'pen', 'target', 'heart', 'flame',
  'mosque', 'clock', 'brain'
];

export function Glyph({ name, size = 20, color }: { name: string; size?: number; color?: string }) {
  const path = PATHS[name];
  if (!path) return <span style={{ fontSize: size * 0.9, lineHeight: 1 }}>{name}</span>;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? 'currentColor'}
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ display: 'block' }}
    >
      <path d={path} />
    </svg>
  );
}
