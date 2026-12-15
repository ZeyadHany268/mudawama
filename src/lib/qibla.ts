// اتجاه القبلة: زاوية من الشمال الحقيقي ناحية الكعبة، بحساب الدايرة العظمى.
export const KAABA = { lat: 21.4225, lon: 39.8262 };

const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;

/** الزاوية من الشمال الحقيقي (٠-٣٦٠) */
export function qiblaBearing(lat: number, lon: number): number {
  const la1 = rad(lat);
  const la2 = rad(KAABA.lat);
  const dLon = rad(KAABA.lon - lon);
  const y = Math.sin(dLon) * Math.cos(la2);
  const x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLon);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/** المسافة للكعبة بالكيلومتر */
export function distanceKm(lat: number, lon: number): number {
  const la1 = rad(lat);
  const la2 = rad(KAABA.lat);
  const dLa = la2 - la1;
  const dLon = rad(KAABA.lon - lon);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** أقصر فرق بين زاويتين، من -١٨٠ لـ ١٨٠ */
export function shortestTurn(from: number, to: number): number {
  const d = ((to - from + 540) % 360) - 180;
  return d === -180 ? 180 : d;
}

/** هدوء البوصلة: بنقبل ±٥ درجات، وأقل من كده بنقول إنه في الاتجاه */
export const QIBLA_TOLERANCE = 5;

export function isAligned(heading: number, bearing: number): boolean {
  return Math.abs(shortestTurn(heading, bearing)) <= QIBLA_TOLERANCE;
}

/** اتجاه الجهاز من حدث البوصلة. آيفون بيدي webkitCompassHeading، وأندرويد بيدي alpha */
export function headingFrom(e: {
  absolute?: boolean | null;
  alpha?: number | null;
  webkitCompassHeading?: number | null;
}): number | null {
  const wk = e.webkitCompassHeading;
  if (typeof wk === 'number' && Number.isFinite(wk)) return ((wk % 360) + 360) % 360;
  if (e.absolute && typeof e.alpha === 'number' && Number.isFinite(e.alpha)) return ((360 - e.alpha) % 360 + 360) % 360;
  return null;
}

/** عقرب الشمال على القرص: بيلف عكس اتجاه الجهاز */
export function roseRotation(heading: number): number {
  return -heading;
}
