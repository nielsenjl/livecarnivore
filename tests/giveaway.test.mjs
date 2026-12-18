import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { onRequest as handler, xHandle, socialHandle, postLink, status, purgeGiveaway, GIVEAWAY } from '../src/api/giveaway.js';

// Tests run with entries switched on, as they will be once Jason approves.
const onRequest = async (ctx) => { const was = GIVEAWAY.howToEnter; GIVEAWAY.howToEnter = true; try { return await handler(ctx); } finally { GIVEAWAY.howToEnter = was; } };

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
const entry = (x) => ({ email: 'Fan@Example.org', platform: 'x', handle: '@meat_fan', adult: true, rules: true, ...x });
async function post(env, x, ip = '1.1.1.1') {
  const r = await onRequest({ request: new Request('https://example.org/api/giveaway', { method: 'POST', body: JSON.stringify(entry(x)), headers: { 'cf-connecting-ip': ip } }), env });
  return { status: r.status, data: await r.json() };
}

test('X handles: accepts @name, name and profile links; refuses anything else', () => {
  assert.equal(xHandle('@meat_fan'), 'meat_fan');
  assert.equal(xHandle('https://x.com/meat_fan?s=20'), 'meat_fan');
  assert.equal(xHandle('twitter.com/meat_fan'), 'meat_fan');
  assert.equal(xHandle('https://twitter.com/Meat_Fan/status/1'), 'Meat_Fan');
  assert.equal(xHandle('way_too_long_for_x_handles'), '');
  assert.equal(xHandle('<script>'), '');
  assert.equal(socialHandle('instagram', 'https://www.instagram.com/meat.fan/'), 'meat.fan');
  assert.equal(socialHandle('instagram', '@meat.fan'), 'meat.fan');
  assert.equal(socialHandle('myspace', 'meat'), '');
});

test('entries open and close on the configured dates; staging can test any time', () => {
  const g = { starts: '2027-01-01T07:00:00Z', ends: '2027-02-01T06:59:59Z' };
  assert.equal(status(g, Date.parse('2026-12-31T23:00:00Z')), 'soon');
  assert.equal(status(g, Date.parse('2027-01-15T00:00:00Z')), 'open');
  assert.equal(status(g, Date.parse('2027-02-01T07:00:00Z')), 'closed');
  assert.equal(status(g, Date.parse('2026-12-31T23:00:00Z'), true), 'open');
});

test('an entry is stored privately, once per email, and the answer never reveals who is on the map', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const env = { DB, GIVEAWAY_TEST: '1' };
  const a = await post(env, {});
  assert.equal(a.status, 200);
  const b = await post(env, { handle: 'someone_else' }, '2.2.2.2');
  assert.deepEqual(a.data, b.data);
  const rows = db.prepare('SELECT * FROM cm_giveaway_entries').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, 'fan@example.org');
  assert.equal(rows[0].handle, 'meat_fan'); // a repeat entry can't swap the handle
  assert.equal(rows[0].platform, 'x');
  assert.equal(rows[0].giveaway, GIVEAWAY.id);
  // GET shows only the giveaway's settings, never entries.
  const g = await (await onRequest({ request: new Request('https://example.org/api/giveaway'), env })).json();
  assert.equal(g.open, true);
  assert.doesNotMatch(JSON.stringify(g), /fan@example|meat_fan/);
  assert.deepEqual(g.platforms, ['x', 'instagram', 'facebook', 'threads', 'tiktok']);
  assert.equal(g.post.platform, 'x');
  assert.equal(g.goal, 500);
  assert.equal(g.count, null); // no map table in this test database
  assert.equal(rows[0].post_url, null);
});

test('other platforms: entrants give a link to their own post on that site', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const env = { DB, GIVEAWAY_TEST: '1' };
  assert.equal((await post(env, { platform: 'instagram', handle: 'instagram.com/meat.fan' })).status, 400);
  assert.equal((await post(env, { platform: 'instagram', handle: 'meat.fan', post_url: 'https://evil.example/p/1' })).status, 400);
  assert.equal((await post(env, { platform: 'instagram', handle: 'instagram.com/meat.fan', post_url: 'https://www.instagram.com/p/AbC123/' })).status, 200);
  assert.deepEqual({ ...db.prepare('SELECT platform, handle, post_url FROM cm_giveaway_entries').get() }, { platform: 'instagram', handle: 'meat.fan', post_url: 'https://www.instagram.com/p/AbC123/' });
  assert.equal(postLink('facebook', 'https://www.facebook.com/share/p/1abc/'), 'https://www.facebook.com/share/p/1abc/');
  assert.equal(postLink('x', 'javascript:alert(1)'), '');
});

test('entries need an email, a platform from the list, a valid handle and both boxes ticked', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const env = { DB, GIVEAWAY_TEST: '1' };
  for (const bad of [{ email: 'nope' }, { handle: '' }, { handle: 'bad handle!' }, { platform: 'myspace' }, { adult: false }, { rules: 'true' }])
    assert.equal((await post(env, bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post(env, { website: 'bot' })).status, 200);
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name = 'cm_giveaway_entries'").get(), undefined);
});

test('no entries before or after the giveaway on production', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-20T00:00:00Z') });
  assert.equal((await post({ DB }, {})).status, 403);
});

test('5 entries an hour per connection, and entries are deleted 90 days after the giveaway ends', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const env = { DB, GIVEAWAY_TEST: '1' };
  for (let i = 0; i < 5; i++) assert.equal((await post(env, { email: `p${i}@example.org` })).status, 200);
  assert.equal((await post(env, { email: 'p6@example.org' })).status, 429);
  db.exec("UPDATE cm_giveaway_entries SET expires = '2000-01-01T00:00:00Z' WHERE email = 'p0@example.org'");
  await purgeGiveaway(DB);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cm_giveaway_entries').get().n, 4);
  const kept = db.prepare("SELECT expires FROM cm_giveaway_entries LIMIT 1").get().expires;
  assert.equal(Date.parse(kept) - Date.parse(GIVEAWAY.ends), 90 * 864e5);
});

test('giveaway page: no purchase necessary, links to the rules, LLC and not-affiliated-with-X wording', () => {
  const page = readFileSync(new URL('../public/giveaway/index.html', import.meta.url), 'utf8');
  const rules = readFileSync(new URL('../public/giveaway/rules/index.html', import.meta.url), 'utf8');
  for (const s of [page, rules]) {
    assert.match(s, /No purchase necessary/i);
    assert.match(s, /500 people/);
    assert.match(s, /Live Carnivore LLC/);
    assert.match(s, /sponsored, endorsed/i);
    assert.match(s, /Instagram/);
    assert.match(s, /LIVE CARNIVORE™/);
    assert.doesNotMatch(s, /®/);
  }
  assert.match(page, /href="\/giveaway\/rules\/"/);
  assert.match(readFileSync(new URL('../public/privacy/index.html', import.meta.url), 'utf8'), /Giveaway entries are deleted automatically 90 days/);
});

test('until How to enter is switched on, the page says coming soon and no entries are taken', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  assert.equal(GIVEAWAY.howToEnter, false);
  const r = await handler({ request: new Request('https://example.org/api/giveaway', { method: 'POST', body: JSON.stringify(entry({})) }), env: { DB, GIVEAWAY_TEST: '1' } });
  assert.equal(r.status, 403);
  const g = await (await handler({ request: new Request('https://example.org/api/giveaway'), env: { DB } })).json();
  assert.equal(g.howToEnter, false);
  const page = readFileSync(new URL('../public/giveaway/index.html', import.meta.url), 'utf8');
  assert.match(page, /<div id="enter-area" hidden>/);
  assert.match(page, /Coming soon!/);
});
