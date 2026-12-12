import { getAll, put, STORE_CACHE } from './db';

const DOOR = 'https://www.hisnmuslim.com/api/ar/27.json';
const DAY = 30 * 86400000;

export interface Dhikr {
  id: number;
  text: string;
  repeat: number;
}

interface CacheRow {
  key: string;
  value: Dhikr[];
  at: number;
}

export async function adhkar(): Promise<Dhikr[]> {
  const key = 'adhkar:door27';
  let hit: CacheRow | undefined;
  try {
    hit = (await getAll<CacheRow>(STORE_CACHE)).find((r) => r.key === key);
  } catch {
    hit = undefined;
  }
  if (hit && Date.now() - hit.at < DAY) return hit.value;

  try {
    const res = await fetch(DOOR);
    if (!res.ok) throw new Error(`Adhkar API ${res.status}`);
    const text = (await res.text()).replace(/^\uFEFF/, '');
    const json = JSON.parse(text) as Record<string, { ID: number; ARABIC_TEXT: string; REPEAT: number }[]>;
    const rows = Object.values(json)[0] ?? [];
    const value: Dhikr[] = rows.map((r) => ({ id: r.ID, text: r.ARABIC_TEXT, repeat: Math.max(1, r.REPEAT || 1) }));
    await put(STORE_CACHE, { key, value, at: Date.now() });
    return value;
  } catch (e) {
    if (hit) return hit.value;
    throw e;
  }
}
