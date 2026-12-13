// يبني ملف صفحات المصحف (604 صفحة، 15 سطر) من quran.com مرة واحدة، ويتخزن جوه التطبيق
// عشان القراءة تشتغل أوفلاين. السطور جاية من الداتا نفسها مش من لفّ المتصفح.
import fs from 'node:fs';

const API = 'https://api.quran.com/api/v4';
const PAGES = 604;
const OUT = 'src/data/mushaf.json';

const chapters = await (await fetch(`${API}/chapters?language=ar`)).json();
const names = new Map(chapters.chapters.map((c) => [c.id, c.name_arabic]));

async function page(n) {
  const url = `${API}/verses/by_page/${n}?words=true&word_fields=line_number,text_uthmani&per_page=50&fields=juz_number,hizb_number,rub_el_hizb_number`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`page ${n}: ${res.status}`);
  return res.json();
}

const out = {};
const missing = [];

async function work(n) {
  const data = await page(n);
  const lines = Array.from({ length: 15 }, () => []);
  const headers = [];
  let juz = null, hizb = null, rub = null;

  for (const v of data.verses) {
    if (juz === null) { juz = v.juz_number; hizb = v.hizb_number; rub = v.rub_el_hizb_number; }
    for (const w of v.words) {
      const ln = w.line_number;
      if (!ln || ln < 1 || ln > 15) continue;
      if (w.char_type_name === 'end') lines[ln - 1].push(`۝${w.text_uthmani}`);
      else lines[ln - 1].push(w.text_uthmani);
    }
  }

  // عنوان السورة + البسملة: السطر اللي قبله بسطرين (إلا الفاتحة والتوبة)
  const firsts = new Map();
  for (const v of data.verses) {
    const [s, a] = v.verse_key.split(':').map(Number);
    if (a === 1 && !firsts.has(s)) firsts.set(s, v.words[0]?.line_number ?? 1);
  }
  for (const [s, line] of firsts) {
    const withBasmala = s !== 1 && s !== 9;
    headers.push({ s, n: names.get(s) ?? '', l: withBasmala ? line - 2 : line - 1, b: withBasmala ? line - 1 : 0 });
  }

  out[n] = {
    j: juz, z: hizb, r: rub,
    h: headers.sort((a, b) => a.l - b.l),
    L: lines.map((ws) => ws.join(' ').replace(/\s+/g, ' ').trim())
  };
  if (lines.every((l) => l.length === 0)) missing.push(n);
}

let cursor = 0;
const workers = Array.from({ length: 6 }, async () => {
  while (cursor < PAGES) {
    const n = ++cursor;
    await work(n);
    if (n % 50 === 0) process.stderr.write(`..${n}`);
  }
});
await Promise.all(workers);

fs.writeFileSync(OUT, JSON.stringify({ v: 1, names: Object.fromEntries(names), pages: out }));
const bytes = fs.statSync(OUT).size;
console.log(`\npages=${Object.keys(out).length} bytes=${bytes} empty=${missing.length} ${missing.slice(0, 10)}`);
