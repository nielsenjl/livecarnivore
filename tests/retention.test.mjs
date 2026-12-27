// Pins are kept 24 months from the sign-up or the person's last own update. Runs on a throwaway database with made-up people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest, purgeExpired, retentionCutoff } from '../src/api/carnivore.js';
import worker from '../src/worker.js';
import { HUMAN, TOKEN, mockFetch } from './helpers.mjs';

function setup(t, now) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
  mockFetch(t, async () => Response.json({ places: [{ latitude: '40.76', longitude: '-111.89', state: 'Utah', 'place name': 'Salt Lake City' }] }));
  const DB = {
    batch: (s) => Promise.all(s.map((x) => x.run())),
    prepare(sql) {
      let a = [];
      return { bind(...v) { a = v; return this; }, first: async () => db.prepare(sql).get(...a) ?? null,
        all: async () => ({ results: db.prepare(sql).all(...a) }),
        run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...a).changes) } }) };
    },
  };
  const env = { ...HUMAN, DB };
  const post = async (body) => (await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST', body: JSON.stringify({ turnstile: TOKEN, ...body }) }), env })).json();
  const join = (email, extra) => post({ email, zip: '84101', cc: 'US', goal: 'already', consent: true, ...extra });
  const list = async () => (await (await onRequest({ request: new Request('https://example.org/api/carnivore'), env })).json());
  const cron = async () => { const jobs = []; await worker.scheduled({}, env, { waitUntil: (p) => jobs.push(p) }); await Promise.all(jobs); };
  const at = (iso) => t.mock.timers.setTime(Date.parse(iso));
  return { db, DB, env, post, join, list, cron, at };
}

test('cut-off is 24 calendar months back, including leap days', () => {
  assert.equal(retentionCutoff(Date.parse('2028-12-27T10:00:00.000Z')), '2026-12-27T10:00:00.000Z');
  assert.equal(retentionCutoff(Date.parse('2028-02-29T00:00:00.000Z')), '2026-02-28T00:00:00.000Z');
  assert.equal(retentionCutoff(Date.parse('2030-02-28T00:00:00.000Z')), '2028-02-28T00:00:00.000Z');
});

test('a new sign-up is kept for 24 months and then deleted by the scheduled job', async (t) => {
  const s = setup(t, '2027-03-10T12:00:00Z');
  await s.join('a@example.org');
  s.at('2029-03-10T11:59:00Z'); await s.cron();
  assert.equal((await s.list()).count, 1, 'one minute before: still there');
  s.at('2029-03-10T12:01:00Z'); await s.cron();
  assert.equal(s.db.prepare('SELECT COUNT(*) n FROM cm_participants').get().n, 0, 'the whole row is gone, not hidden');
  const again = await s.join('a@example.org');
  assert.ok(again.editCode, 'the same person can join again as new');
});

test('only an update with the edit code restarts the 24 months', async (t) => {
  const s = setup(t, '2027-03-10T12:00:00Z');
  const { editCode } = await s.join('updated@example.org');
  await s.join('visitor@example.org');
  const before = s.db.prepare('SELECT updated FROM cm_participants WHERE email = ?').get('visitor@example.org').updated;
  s.at('2028-06-01T00:00:00Z');
  await s.list();                                                                    // an ordinary visit
  assert.equal((await s.join('visitor@example.org', { editCode: 'AAAA-AAAA' })).needCode, true); // a wrong code
  await s.post({ action: 'requestCode', email: 'visitor@example.org' });              // asking for a new code
  s.db.exec("UPDATE cm_participants SET hidden = 0");                                 // Jason hiding or showing a pin
  assert.equal(s.db.prepare('SELECT updated FROM cm_participants WHERE email = ?').get('visitor@example.org').updated, before);
  s.db.exec('DELETE FROM cm_rate');
  assert.equal((await s.join('updated@example.org', { editCode })).updated, true);
  s.at('2029-03-11T00:00:00Z'); await s.cron();
  assert.deepEqual(s.db.prepare('SELECT email FROM cm_participants').all().map((r) => r.email), ['updated@example.org']);
  s.at('2030-06-02T00:00:00Z'); await s.cron();
  assert.equal((await s.list()).count, 0);
});

test('people already on the map: nobody is deleted early or kept longer than the earlier policy allowed', async (t) => {
  const s = setup(t, '2026-12-27T12:00:00Z');
  await s.list();                                                                    // creates the table
  const add = s.db.prepare('INSERT INTO cm_participants (email, name, created, updated) VALUES (?,?,?,?)');
  add.run('first@example.org', 'First', '2026-12-12T00:00:00.000Z', '2026-12-12T00:00:00.000Z');
  add.run('january@example.org', 'January', '2027-01-31T23:59:59.000Z', '2027-01-31T23:59:59.000Z');
  add.run('noupdate@example.org', 'Old row', '2026-12-12T00:00:00.000Z', null);
  add.run('nodates@example.org', 'No dates', null, null);
  await s.cron();
  assert.equal((await s.list()).count, 4, 'nobody is due at release');
  // Earlier policy: at most two years after the World Carnivore Month signed up for, so until the end of January 2029.
  s.at('2029-02-01T00:00:00Z'); await s.cron();
  assert.deepEqual((await s.list()).participants.map((p) => p.name), ['No dates'], 'a row without dates is left for a person to check');
});

test('a requested removal takes the pin off the map at once', async (t) => {
  const s = setup(t, '2027-03-10T12:00:00Z');
  await s.join('stay@example.org'); await s.join('go@example.org');
  s.db.prepare('DELETE FROM cm_participants WHERE email = ?').run('go@example.org');  // the command in the README
  assert.equal((await s.list()).count, 1);
});

test('a missing table is not an error', async () => {
  const DB = { prepare() { return { bind() { return this; }, run: async () => { throw new Error('no such table: cm_participants'); } }; } };
  assert.equal(await purgeExpired(DB), 0);
});

test('the Privacy Policy says what the code does', async () => {
  const { readFileSync } = await import('node:fs');
  const text = readFileSync(new URL('../public/privacy/index.html', import.meta.url), 'utf8');
  assert.match(text, /kept for 24 months from the day you join, or from the last time you update your pin yourself/);
  // The earlier two-year rule is mentioned once, as the one that ends on January 10, 2027.
  assert.equal(text.split('two years').length, 2);
  assert.match(text, /<b>Until January 10, 2027:<\/b> our earlier rule applies\.[^<]*two years/);
});
