import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { onRequest, purgeRateLimit } from '../src/api/carnivore.js';
import worker from '../src/worker.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const DB = {
    batch: statements => Promise.all(statements.map(s => s.run())),
    prepare(sql) { let a = []; return { bind(...v) { a = v; return this; }, first: () => db.prepare(sql).get(...a),
      all: () => ({ results: db.prepare(sql).all(...a) }), run: () => db.prepare(sql).run(...a) }; }
  };
  return { db, DB };
}

test('the public list shows only the join date, newest first', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  await onRequest({ request: new Request('https://example.org/api/carnivore'), env: { DB } }); // creates the tables
  db.exec(`INSERT INTO cm_participants (email,name,cc,country,state,city,zip,lat,lng,goal,created,updated) VALUES
    ('a@example.org','Older','US','United States','Utah','','84001',40.4,-111.9,'strict','2026-12-11T23:59:59.000Z','x'),
    ('b@example.org','Newer','JP','Japan','Tokyo','','100-0001',35.7,139.8,'strict','2026-12-12T00:00:01.000Z','x')`);
  const res = await onRequest({ request: new Request('https://example.org/api/carnivore'), env: { DB } });
  const { participants } = await res.json();
  assert.deepEqual(participants.map(p => [p.name, p.joined]), [['Newer', '2026-12-12'], ['Older', '2026-12-11']]);
  for (const p of participants) assert.match(p.joined, /^\d{4}-\d{2}-\d{2}$/, 'no time of day in the public response');
  // The full timestamp is still stored privately.
  assert.equal(db.prepare("SELECT created FROM cm_participants WHERE name='Newer'").get().created, '2026-12-12T00:00:01.000Z');
});

test('the page shows the join date the same in every time zone', () => {
  const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(page, /slice\(0,10\)\+'T00:00:00Z'\)\.toLocaleDateString\(LOC\(\),\{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'\}\)/);
  const show = (joined, lang) => new Date(String(joined).slice(0, 10) + 'T00:00:00Z').toLocaleDateString(lang, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  assert.equal(show('2026-12-12', 'en'), 'Dec 12, 2026');
  assert.equal(show('2026-12-12', 'de'), '12. Dez. 2026');
});

test('scrambled IPs older than an hour are deleted by the scheduled job', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  db.exec('CREATE TABLE cm_rate (ip TEXT, ts INTEGER)');
  const now = Date.now();
  db.prepare('INSERT INTO cm_rate VALUES (?,?),(?,?)').run('old', now - 3600e3 - 1000, 'new', now - 60e3);
  const waits = [];
  await worker.scheduled({}, { DB }, { waitUntil: p => waits.push(p) });
  await Promise.all(waits);
  assert.deepEqual(db.prepare('SELECT ip FROM cm_rate').all().map(r => r.ip), ['new']);
});

test('the cleanup is safe before the table exists', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  await purgeRateLimit(DB);
});

test('the cron trigger is configured for production and staging', () => {
  const cfg = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8');
  assert.equal((cfg.match(/"triggers": \{ "crons": \["\*\/15 \* \* \* \*"\] \}/g) || []).length, 2);
});
