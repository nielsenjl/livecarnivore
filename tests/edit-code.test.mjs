import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest, newEditCode } from '../src/api/carnivore.js';
import { HUMAN, TOKEN, mockFetch } from './helpers.mjs';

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
const body = (x) => ({ email: 'a@example.org', zip: '84001', cc: 'US', consent: true, turnstile: TOKEN, ...x });
async function post(DB, x, ip = '1.1.1.1') {
  const r = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST', body: JSON.stringify(body(x)), headers: { 'cf-connecting-ip': ip } }), env: { ...HUMAN, DB } });
  return { status: r.status, data: await r.json() };
}
const list = async (DB) => (await (await onRequest({ request: new Request('https://example.org/api/carnivore'), env: { ...HUMAN, DB } })).json());

test('a pin can only be changed with its edit code, and only a hash of the code is stored', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  mockFetch(t, async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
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
  mockFetch(t, async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
  await post(DB, {}, '9.9.9.9');
  let last;
  for (let i = 0; i < 6; i++) last = await post(DB, { editCode: 'ZZZZ-ZZZZ' }, '8.8.8.8');
  assert.equal(last.status, 429);
});

test('hidden pins stay off the public list, also after their owner edits them', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  mockFetch(t, async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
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
  mockFetch(t, async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'X' }] }));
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

test('Discord alerts: public details for sign-ups, never an email, none without a webhook', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const sent = [];
  mockFetch(t, async (url, init) => {
    if (String(url).startsWith('https://discord.test/')) { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); }
    return Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'Lehi' }] });
  });
  const waits = [];
  const call = async (x, ip, env) => {
    const r = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST', body: JSON.stringify(body(x)), headers: { 'cf-connecting-ip': ip } }), env, ctx: { waitUntil: (p) => waits.push(p) } });
    await Promise.all(waits); return { status: r.status, data: await r.json() };
  };
  const env = { ...HUMAN, DB, DISCORD_WEBHOOK: 'https://discord.test/hook' };
  const a = await call({ name: 'Pat @everyone', social_platform: 'x', social_handle: 'pat' }, '1.1.1.1', env);
  assert.equal(sent.length, 1);
  assert.match(sent[0].content, /^🥩 \*\*New pin:\*\* Pat \\@everyone · Utah, US · Strict carnivore · @pat on X$/);
  assert.deepEqual(sent[0].allowed_mentions, { parse: [] });
  assert.doesNotMatch(sent[0].content, /a@example\.org|84001/);
  await call({ name: 'X' }, '2.2.2.2', env);
  assert.match(sent[1].content, /Edit code needed\*\* for pin #\d+ \(no code entered\)/);
  assert.doesNotMatch(sent[1].content, /@example/);
  await call({ name: 'Pat 2', editCode: a.data.editCode }, '1.1.1.1', env);
  assert.match(sent[2].content, /^✏️ \*\*Pin updated:\*\* Pat 2 /);
  await call({ email: 'quiet@example.org' }, '3.3.3.3', { ...HUMAN, DB });
  assert.equal(sent.length, 3);
});

test('Request a new code: alerts only for pins on the map, same answer for any email, rate limited', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const sent = [];
  mockFetch(t, async (url, init) => {
    if (String(url).startsWith('https://discord.test/')) { sent.push(JSON.parse(init.body)); return new Response(null, { status: 204 }); }
    return Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'Lehi' }] });
  });
  const waits = [];
  const env = { ...HUMAN, DB, DISCORD_WEBHOOK: 'https://discord.test/hook' };
  const call = async (x, ip) => {
    const r = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST', body: JSON.stringify(x), headers: { 'cf-connecting-ip': ip } }), env, ctx: { waitUntil: (p) => waits.push(p) } });
    await Promise.all(waits); return { status: r.status, data: await r.json() };
  };
  await call(body({ email: 'have@example.org' }), '9.9.9.9');
  sent.length = 0;
  const yes = await call({ action: 'requestCode', turnstile: TOKEN, email: 'Have@Example.org' }, '1.1.1.1');
  const no = await call({ action: 'requestCode', turnstile: TOKEN, email: 'nobody@example.org' }, '1.1.1.1');
  assert.equal(yes.status, 200);
  assert.deepEqual(yes.data, no.data); // can't be used to check whether someone is on the map
  assert.equal(sent.length, 1);
  assert.match(sent[0].content, /^🔁 \*\*New edit code requested\*\* for pin #\d+ \(asked for a new code\)/);
  assert.doesNotMatch(sent[0].content, /@example/);
  assert.equal((await call({ action: 'requestCode', turnstile: TOKEN, email: 'nope' }, '1.1.1.1')).status, 400);
  for (let i = 0; i < 3; i++) await call({ action: 'requestCode', turnstile: TOKEN, email: 'have@example.org' }, '1.1.1.1');
  assert.equal((await call({ action: 'requestCode', turnstile: TOKEN, email: 'have@example.org' }, '1.1.1.1')).status, 429);
  db.prepare('UPDATE cm_participants SET hidden = 1').run();
  sent.length = 0;
  await call({ action: 'requestCode', turnstile: TOKEN, email: 'have@example.org' }, '4.4.4.4');
  assert.equal(sent.length, 0); // hidden pins: no alert
});

test('"Already carnivore" is a goal the sign-up API keeps', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  mockFetch(t, async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'Lehi' }] }));
  const r = await post(DB, { email: 'vet@example.org', goal: 'already' });
  assert.equal(r.data.participant.goal, 'already');
});

test('Request a new code with Resend: emails a new code only to the address on the pin, then the code works', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const mails = [], alerts = [];
  let resendOk = true;
  mockFetch(t, async (url, init) => {
    if (String(url) === 'https://api.resend.com/emails') { mails.push({ auth: init.headers.authorization, ua: init.headers['user-agent'], ...JSON.parse(init.body) }); return new Response('{}', { status: resendOk ? 200 : 500 }); }
    if (String(url).startsWith('https://discord.test/')) { alerts.push(JSON.parse(init.body).content); return new Response(null, { status: 204 }); }
    return Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'Lehi' }] });
  });
  const env = { ...HUMAN, DB, DISCORD_WEBHOOK: 'https://discord.test/hook', RESEND_API_KEY: 're_test' };
  const call = async (x, ip) => {
    const waits = [];
    const r = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST', body: JSON.stringify(x), headers: { 'cf-connecting-ip': ip } }), env, ctx: { waitUntil: (p) => waits.push(p) } });
    await Promise.all(waits); return { status: r.status, data: await r.json() };
  };
  const first = await call(body({ email: 'have@example.org' }), '9.9.9.9');
  const oldHash = db.prepare('SELECT edit_hash FROM cm_participants').get().edit_hash;
  alerts.length = 0;

  const yes = await call({ action: 'requestCode', turnstile: TOKEN, email: 'Have@Example.org' }, '1.1.1.1');
  const no = await call({ action: 'requestCode', turnstile: TOKEN, email: 'nobody@example.org' }, '2.2.2.2');
  assert.deepEqual(yes.data, no.data);
  assert.equal(mails.length, 1);
  assert.deepEqual(mails[0].to, ['have@example.org']);
  assert.equal(mails[0].auth, 'Bearer re_test');
  assert.ok(mails[0].ua); // Resend rejects requests without a User-Agent
  assert.match(mails[0].from, /<contact@livecarnivore\.org>$/);
  const code = mails[0].text.match(/([A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4})/)[1];
  assert.notEqual(db.prepare('SELECT edit_hash FROM cm_participants').get().edit_hash, oldHash);
  assert.ok(alerts.every((a) => !a.includes('have@example.org'))); // the success alert carries no email

  const old = await call(body({ email: 'have@example.org', name: 'X', editCode: first.data.editCode }), '3.3.3.3');
  assert.equal(old.status, 403); // the old code stopped working
  const ok = await call(body({ email: 'have@example.org', name: 'New name', editCode: code }), '3.3.3.3');
  assert.equal(ok.status, 200); assert.equal(ok.data.updated, true);

  // At most 3 code emails per address per hour, whichever connection asks.
  await call({ action: 'requestCode', turnstile: TOKEN, email: 'have@example.org' }, '4.4.4.4');
  await call({ action: 'requestCode', turnstile: TOKEN, email: 'have@example.org' }, '5.5.5.5');
  await call({ action: 'requestCode', turnstile: TOKEN, email: 'have@example.org' }, '6.6.6.6');
  assert.equal(mails.length, 3);
  assert.ok(!JSON.stringify(db.prepare('SELECT ip FROM cm_rate').all()).includes('have@'));

  // If Resend fails, the old code keeps working and Jason gets the Discord alert instead.
  db.prepare('DELETE FROM cm_rate').run();
  const before = db.prepare('SELECT edit_hash FROM cm_participants').get().edit_hash;
  resendOk = false; alerts.length = 0;
  await call({ action: 'requestCode', turnstile: TOKEN, email: 'have@example.org' }, '7.7.7.7');
  assert.equal(db.prepare('SELECT edit_hash FROM cm_participants').get().edit_hash, before);
  assert.equal(alerts.length, 1); assert.match(alerts[0], /pin #\d+.*automatic email failed, HTTP 500/);
  assert.doesNotMatch(alerts[0], /@example/);
});

test('owners can load and delete their own pin with the email and code, and nobody else can', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  mockFetch(t, async () => Response.json({ places: [{ latitude: 40.7, longitude: -111.9, state: 'Utah', 'place name': 'Lehi' }] }));
  const call = async (x, ip) => {
    const r = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST', body: JSON.stringify(x), headers: { 'cf-connecting-ip': ip } }), env: { ...HUMAN, DB } });
    return { status: r.status, data: await r.json() };
  };
  const made = await call(body({ name: 'Pat', social_platform: 'x', social_handle: 'pat' }), '1.1.1.1');
  const own = (action, x) => ({ action, email: 'a@example.org', editCode: made.data.editCode, turnstile: TOKEN, ...x });
  const loaded = await call(own('load'), '2.2.2.2');
  assert.deepEqual(loaded.data.details, { name: 'Pat', cc: 'US', zip: '84001', goal: 'strict', social_platform: 'x', social_handle: 'pat', showCity: false });
  const wrong = await call(own('delete', { editCode: 'AAAA-AAAA' }), '3.3.3.3');
  const unknown = await call(own('delete', { email: 'no@example.org' }), '3.3.3.3');
  assert.equal(wrong.status, 403); assert.deepEqual(wrong.data, unknown.data);
  assert.equal((await call(own('load', { turnstile: 'bad' }), '4.4.4.4')).status, 403);
  db.exec('UPDATE cm_participants SET hidden = 1');
  assert.equal((await call(own('delete'), '5.5.5.5')).status, 403);
  db.exec('UPDATE cm_participants SET hidden = 0');
  assert.equal((await call(own('delete'), '5.5.5.5')).data.deleted, true);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cm_participants').get().n, 0);
  for (let i = 0; i < 5; i++) await call(own('load'), '6.6.6.6');
  assert.equal((await call(own('load'), '6.6.6.6')).status, 429);
});
