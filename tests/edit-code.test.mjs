import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest, newEditCode } from '../src/api/carnivore.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  return { db, DB: {
    batch: (st) => Promise.all(st.map((x) => x.run())),
    prepare(sql) { let a = []; return {
      bind(...v) { a = v; return this; },
      first: () => db.prepare(sql).get(...a),
      all: () => ({ results: db.prepare(sql).all(...a) }),
      run: () => db.prepare(sql).run(...a) }; },
  } };
}
const body = (x) => ({ email: 'a@example.org', zip: '84001', cc: 'US', consent: true, ...x });
async function post(DB, x, ip = '1.1.1.1') {
  const r = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST', body: JSON.stringify(body(x)), headers: { 'cf-connecting-ip': ip } }), env: { DB } });
  return { status: r.status, data: await r.json() };
}
const list = async (DB) => (await (await onRequest({ request: new Request('https://example.org/api/carnivore'), env: { DB } })).json());

test('a pin can only be changed with its edit code, and only a hash of the code is stored', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  t.mock.method(globalThis, 'fetch', async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
  const a = await post(DB, { name: 'First' });
  assert.equal(a.status, 200);
  const code = a.data.editCode;
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
  const row = db.prepare('SELECT * FROM cm_participants').get();
  assert.ok(row.edit_hash && row.edit_hash.length === 64 && !JSON.stringify(row).includes(code));

  const noCode = await post(DB, { name: 'Hijack' }, '2.2.2.2');
  assert.equal(noCode.status, 403); assert.equal(noCode.data.needCode, true); assert.ok(!noCode.data.participant);
  const wrong = await post(DB, { name: 'Hijack', editCode: 'AAAA-AAAA' }, '2.2.2.2');
  assert.equal(wrong.status, 403);
  assert.equal((await list(DB)).participants[0].name, 'First');

  const ok = await post(DB, { name: 'Renamed', editCode: ' ' + code.replace('-', '').toLowerCase() + ' ' });
  assert.equal(ok.status, 200); assert.equal(ok.data.updated, true); assert.ok(!('editCode' in ok.data));
  assert.equal((await list(DB)).participants[0].name, 'Renamed');
  assert.equal(db.prepare('SELECT edit_hash FROM cm_participants').get().edit_hash, row.edit_hash);
});

test('wrong codes count toward the per-connection limit', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  t.mock.method(globalThis, 'fetch', async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
  await post(DB, {}, '9.9.9.9');
  let last;
  for (let i = 0; i < 6; i++) last = await post(DB, { editCode: 'ZZZZ-ZZZZ' }, '8.8.8.8');
  assert.equal(last.status, 429);
});

test('hidden pins stay off the public list, also after their owner edits them', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  t.mock.method(globalThis, 'fetch', async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
  const a = await post(DB, { name: 'Rude' });
  await post(DB, { email: 'b@example.org', name: 'Fine' }, '3.3.3.3');
  db.exec("UPDATE cm_participants SET hidden = 1 WHERE email = 'a@example.org'");
  assert.deepEqual((await list(DB)).participants.map((p) => p.name), ['Fine']);
  const e = await post(DB, { name: 'Still rude', editCode: a.data.editCode });
  assert.equal(e.status, 200); assert.ok(!e.data.participant);
  assert.deepEqual((await list(DB)).participants.map((p) => p.name), ['Fine']);
});

test('edit codes are random and well formed', () => {
  const seen = new Set(Array.from({ length: 500 }, newEditCode));
  assert.equal(seen.size, 500);
  for (const c of seen) assert.match(c, /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);
});

test('tools/edit-code.mjs makes a code that the sign-up API accepts', async (t) => {
  const { execFileSync } = await import('node:child_process');
  const out = execFileSync('node', ['tools/edit-code.mjs', 'Old@Example.org'], { encoding: 'utf8', cwd: new URL('..', import.meta.url).pathname });
  const code = out.match(/Edit code for old@example\.org:\s+([A-Z2-9]{4}-[A-Z2-9]{4})/)[1];
  const update = out.match(/UPDATE cm_participants SET edit_hash = '[0-9a-f]{64}' WHERE email = 'old@example\.org';/)[0];
  const { db, DB } = d1(); t.after(() => db.close());
  t.mock.method(globalThis, 'fetch', async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
  await post(DB, { email: 'other@example.org' }, '5.5.5.5'); // creates the table
  db.exec("INSERT INTO cm_participants (email, name, cc, lat, lng, created) VALUES ('old@example.org', 'Before codes', 'US', 40.7, -111.9, '2026-12-12T00:00:00Z')");
  assert.equal((await post(DB, { email: 'old@example.org', name: 'X' })).status, 403);
  db.exec(update);
  const ok = await post(DB, { email: 'old@example.org', name: 'Changed', editCode: code });
  assert.equal(ok.status, 200); assert.equal(ok.data.participant.name, 'Changed');
  assert.throws(() => execFileSync('node', ['tools/edit-code.mjs', "x'@y.z"], { stdio: 'pipe' }));
});

test('every edit-code character is about equally likely', () => {
  const counts = {};
  for (let i = 0; i < 4000; i++) for (const ch of newEditCode().replace('-', '')) counts[ch] = (counts[ch] || 0) + 1;
  const n = Object.values(counts);
  assert.equal(n.length, 31);
  const mean = 32000 / 31;
  for (const v of n) assert.ok(Math.abs(v - mean) < mean * 0.2, 'skewed: ' + v);
});
