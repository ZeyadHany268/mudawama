// Isolation test for the مُداومة schema. Synthetic rows only.
// Usage: SUPABASE_URL=... SUPABASE_KEY=sb_publishable_... node supabase/isolation-test.mjs
// Needs two signed-in users (A and B). If SUPABASE_A_EMAIL/A_PASSWORD or B_* are omitted,
// it tries to sign up isolation-a@example.com / isolation-b@example.com (needs email
// confirmation disabled in the project, otherwise signup returns no session).
const URL_ = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const KEY = process.env.SUPABASE_KEY || '';
if (!URL_ || !KEY) {
  console.error('set SUPABASE_URL and SUPABASE_KEY');
  process.exit(2);
}

const H = (token) => ({ apikey: KEY, 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) });
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`); };

async function auth(path, body) {
  const r = await fetch(`${URL_}/auth/v1/${path}`, { method: 'POST', headers: H(), body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}

async function user(prefix) {
  const email = process.env[`${prefix}_EMAIL`] || `isolation-${prefix.toLowerCase()}@example.com`;
  const password = process.env[`${prefix}_PASSWORD`] || `Test-${prefix}-${Date.now()}-Aa1!`;
  let res = await auth('token?grant_type=password', { email, password });
  if (!res.ok) res = await auth('signup', { email, password });
  const token = res.j?.access_token;
  const id = res.j?.user?.id;
  if (!token) throw new Error(`${prefix}: no session (${res.status} ${JSON.stringify(res.j).slice(0, 200)})`);
  return { email, token, id };
}

async function insert(token, row) {
  const r = await fetch(`${URL_}/rest/v1/habits?on_conflict=id`, {
    method: 'POST',
    headers: { ...H(token), Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify([row])
  });
  return { status: r.status, body: await r.text() };
}

async function selectRows(token, id) {
  const r = await fetch(`${URL_}/rest/v1/habits?id=eq.${encodeURIComponent(id)}&select=*`, { headers: H(token) });
  const body = await r.text();
  let rows = [];
  try { rows = JSON.parse(body); } catch { /* not json */ }
  return { status: r.status, rows: Array.isArray(rows) ? rows : [], body };
}

async function updateRow(token, id, patch) {
  const r = await fetch(`${URL_}/rest/v1/habits?id=eq.${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { ...H(token), Prefer: 'return=representation' },
    body: JSON.stringify(patch)
  });
  const body = await r.text();
  let rows = [];
  try { rows = JSON.parse(body); } catch { /* not json */ }
  return { status: r.status, rows: Array.isArray(rows) ? rows : [], body };
}

const A = await user('A');
const B = await user('B');
const rowId = `iso-${Date.now()}`;
const now = new Date().toISOString();

// 1. same account, two sessions
const a2 = await auth('token?grant_type=password', { email: A.email, password: process.env.A_PASSWORD || '' });
const sessionTwo = a2.j?.access_token || A.token;

const w = await insert(A.token, { id: rowId, user_id: A.id, name: 'isolation row', kind: 'custom', icon: 'target', color: '#34d399', target: 1, sort: 99, archived: false, deleted: false, created_at: now, updated_at: now });
check('A can insert own row', w.status >= 200 && w.status < 300, `HTTP ${w.status}`);

const r1 = await selectRows(A.token, rowId);
check('A reads it back in session 1', r1.rows.length === 1);

const r2 = await selectRows(sessionTwo, rowId);
check('A reads it in a second session (same account)', r2.rows.length === 1);

// 2. signed out
const anonRead = await selectRows(null, rowId);
check('signed-out session reads nothing', anonRead.rows.length === 0, `HTTP ${anonRead.status}`);
const anonWrite = await insert(null, { id: `${rowId}-anon`, user_id: A.id, name: 'anon write', kind: 'custom', icon: 'target', color: '#34d399', target: 1, sort: 100, archived: false, deleted: false, created_at: now, updated_at: now });
check('signed-out session writes nothing', anonWrite.status >= 400, `HTTP ${anonWrite.status}`);

// 3. second account
const bRead = await selectRows(B.token, rowId);
check("B cannot read A's row", bRead.rows.length === 0, `HTTP ${bRead.status}`);
const bWrite = await updateRow(B.token, rowId, { name: 'hijacked', updated_at: new Date().toISOString() });
check("B cannot modify A's row", bWrite.rows.length === 0, `HTTP ${bWrite.status}`);
const still = await selectRows(A.token, rowId);
check("A's row is unchanged after B's attempt", still.rows[0]?.name === 'isolation row', still.rows[0]?.name ?? 'gone');

// cleanup as A
const del = await fetch(`${URL_}/rest/v1/habits?id=eq.${encodeURIComponent(rowId)}`, { method: 'DELETE', headers: H(A.token) });
check('A can delete its own test row', del.status >= 200 && del.status < 300, `HTTP ${del.status}`);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed`);
process.exit(failed.length ? 1 : 0);
