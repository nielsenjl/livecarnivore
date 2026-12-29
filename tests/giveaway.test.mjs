import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { onRequest as handler, xHandle, status, purgeGiveaway, GIVEAWAY } from '../src/api/giveaway.js';
import { HUMAN, TOKEN, mockFetch } from './helpers.mjs';

// Most tests run with entries switched on, as they will be once Jason approves.
const onRequest = async (ctx) => { const was = GIVEAWAY.howToEnter; GIVEAWAY.howToEnter = true; try { return await handler(ctx); } finally { GIVEAWAY.howToEnter = was; } };
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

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
const entry = (x) => ({ email: 'Fan@Example.org', handle: '@meat_fan', adult: true, rules: true, turnstile: TOKEN, ...x });
async function post(env, x, ip = '1.1.1.1', h = onRequest) {
  const r = await h({ request: new Request('https://example.org/api/giveaway', { method: 'POST', body: JSON.stringify(entry(x)), headers: { 'cf-connecting-ip': ip } }), env });
  return { status: r.status, data: await r.json() };
}

test('X handles: accepts @name, name and profile links; refuses anything else', () => {
  assert.equal(xHandle('@meat_fan'), 'meat_fan');
  assert.equal(xHandle('https://x.com/meat_fan?s=20'), 'meat_fan');
  assert.equal(xHandle('twitter.com/meat_fan'), 'meat_fan');
  assert.equal(xHandle('way_too_long_for_x_handles'), '');
  assert.equal(xHandle('<script>'), '');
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
  mockFetch(t);
  const env = { ...HUMAN, DB, GIVEAWAY_TEST: '1' };
  const a = await post(env, {});
  assert.equal(a.status, 200);
  const b = await post(env, { handle: 'someone_else' }, '2.2.2.2');
  assert.deepEqual(a.data, b.data);
  const rows = db.prepare('SELECT * FROM cm_giveaway_signups').all();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].email, 'fan@example.org');
  assert.equal(rows[0].x_handle, 'meat_fan'); // a repeat entry can't swap the handle
  assert.equal(rows[0].giveaway, GIVEAWAY.id);
  const g = await (await onRequest({ request: new Request('https://example.org/api/giveaway'), env })).json();
  assert.equal(g.open, true);
  assert.equal(g.goal, 500);
  assert.equal(g.count, null); // no map table in this test database
  assert.doesNotMatch(JSON.stringify(g), /fan@example|meat_fan/);
});

test('entry happens on the site: no social account, post or tag is needed', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  mockFetch(t);
  assert.equal((await post({ ...HUMAN, DB, GIVEAWAY_TEST: '1' }, { handle: '' })).status, 200);
  assert.equal(db.prepare('SELECT x_handle FROM cm_giveaway_signups').get().x_handle, null);
});

test('entries need an email, both boxes ticked, and a valid X handle if one is given', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  const env = { ...HUMAN, DB, GIVEAWAY_TEST: '1' };
  for (const bad of [{ email: 'nope' }, { handle: 'bad handle!' }, { adult: false }, { rules: 'true' }])
    assert.equal((await post(env, bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post(env, { website: 'bot' })).status, 200);
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name = 'cm_giveaway_signups'").get(), undefined);
});

test('no entries before or after the giveaway on production', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-01T00:00:00Z') });
  assert.equal((await post({ ...HUMAN, DB }, {})).status, 403);
});

test('5 entries an hour per connection, and entries are deleted 90 days after the giveaway ends', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  mockFetch(t);
  const env = { ...HUMAN, DB, GIVEAWAY_TEST: '1' };
  for (let i = 0; i < 5; i++) assert.equal((await post(env, { email: `p${i}@example.org` })).status, 200);
  assert.equal((await post(env, { email: 'p6@example.org' })).status, 429);
  db.exec("UPDATE cm_giveaway_signups SET expires = '2000-01-01T00:00:00Z' WHERE email = 'p0@example.org'");
  await purgeGiveaway(DB);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cm_giveaway_signups').get().n, 4);
  const kept = db.prepare('SELECT expires FROM cm_giveaway_signups LIMIT 1').get().expires;
  assert.equal(Date.parse(kept) - Date.parse(GIVEAWAY.ends), 90 * 864e5);
});

test('How to enter switch: off = coming soon and no entries; on = entries only during the dates', async (t) => {
  const { db, DB } = d1(); t.after(() => db.close());
  mockFetch(t);
  assert.equal(GIVEAWAY.howToEnter, true); // opened by Jason on 2026-12-18
  const was = GIVEAWAY.howToEnter; t.after(() => { GIVEAWAY.howToEnter = was; });
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2027-01-15T00:00:00Z') });
  GIVEAWAY.howToEnter = false;
  assert.equal((await post({ ...HUMAN, DB }, {}, '1.1.1.1', handler)).status, 403);
  assert.equal((await (await handler({ request: new Request('https://example.org/api/giveaway'), env: { ...HUMAN, DB } })).json()).howToEnter, false);
  const s = await (await handler({ request: new Request('https://example.org/api/giveaway'), env: { ...HUMAN, DB, GIVEAWAY_TEST: '1' } })).json();
  assert.equal(s.howToEnter, true); // staging always previews the steps
  GIVEAWAY.howToEnter = true;
  assert.equal((await post({ ...HUMAN, DB }, {}, '1.1.1.1', handler)).status, 200);
  const page = read('public/giveaway/index.html');
  assert.match(page, /<div id="enter-area">/); // shown even if the status check fails
  assert.match(page, /<div class="soon" id="soon" hidden>/);
});

test('giveaway pages: free, no social requirement, run independently, rules linked', () => {
  const page = read('public/giveaway/index.html'), rules = read('public/giveaway/rules/index.html');
  for (const s of [page, rules]) {
    assert.match(s, /No purchase necessary/i);
    assert.match(s, /500 people/);
    assert.match(s, /Live Carnivore LLC/);
    assert.match(s, /sponsored, endorsed/i);
    assert.match(s, /LIVE CARNIVORE™/);
    assert.doesNotMatch(s, /®/);
  }
  assert.match(rules, /No social media account, post, repost, like, follow or tag is needed/);
  assert.doesNotMatch(page, /name="platform"|name="post_url"/);
  assert.match(page, /href="\/giveaway\/rules\/"/);
  assert.match(read('public/privacy/index.html'), /Giveaway entries are deleted automatically 90 days/);
});

// ---------- the prize (V2.3) ----------
const text = (h) => (h.includes('<main') ? h.slice(h.indexOf('<main'), h.lastIndexOf('</main>')) : h).split('<').map((x) => x.slice(x.indexOf('>') + 1)).join(' ').replace(/\s+/g, ' ');
const LANGS = ['en', 'de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'sv', 'zh-Hans'];

test('the prize has the same name on the API, giveaway page, Official Rules, homepage and in all 12 languages', () => {
  assert.equal(GIVEAWAY.prize, 'ThermoWorks RFX Starter Kit');
  for (const p of ['public/giveaway/index.html', 'public/giveaway/rules/index.html', 'public/index.html', 'public/llms.txt'])
    assert.ok(text(read(p)).includes(GIVEAWAY.prize), p);
  for (const l of LANGS) {
    const goal = Object.entries(JSON.parse(read(`public/i18n/${l}.json`))).filter(([k]) => k.includes('RFX'));
    assert.equal(goal.length, 3, l);
    for (const [k, v] of goal) assert.ok(v.includes(GIVEAWAY.prize), `${l}: ${k}`);
  }
});

test('no placeholder prize, old value or internal purchase cost anywhere', () => {
  const files = ['public/giveaway/index.html', 'public/giveaway/rules/index.html', 'public/index.html', 'public/llms.txt', 'src/api/giveaway.js', ...LANGS.map((l) => `public/i18n/${l}.json`)];
  for (const p of files) {
    const s = read(p);
    assert.doesNotMatch(s, /\$1[0-5]\d\b|100 (a|à|bis|tot|do|till|to|至) 150|100[〜~]150/, p);
    assert.doesNotMatch(s, /Prize announced soon|prize that we will name/, p);
  }
});

test('value, shipping and eligibility read the same on the giveaway page and in the Official Rules', () => {
  const page = text(read('public/giveaway/index.html')), rules = text(read('public/giveaway/rules/index.html'));
  for (const s of [page, rules]) {
    assert.match(s, /Approximate retail value:? \$179/i);
    assert.match(s, /50 United States/);
    assert.match(s, /18 (and|or) older/);
    assert.match(s, /January 31, 2027/);
    assert.match(s, /ThermoWorks/);
  }
  assert.match(page, /Free U\.S\. shipping/i);
  assert.match(rules, /ship the prize to the winner at no charge/);
  assert.match(rules, /not?\b[^.]*sponsored, endorsed or administered by[^.]*X Corp[\s\S]*ThermoWorks \(the maker of the prize\)/);
  assert.match(page, /ThermoWorks doesn't sponsor, endorse or administer it/);
  assert.doesNotMatch(page + rules, /\b(one|two|four|six|[1246])[- ]probes?\b/i); // probe count isn't confirmed
});

test('reaching 500 early never reads as the prize being awarded', () => {
  const page = read('public/giveaway/index.html'), en = JSON.parse(read('public/i18n/en.json'));
  assert.doesNotMatch(page + JSON.stringify(en), /The giveaway is on|unlocks a giveaway/);
  for (const k of Object.keys(en).filter((x) => x.includes('RFX'))) assert.match(k, /when entries close/);
  assert.match(page, /We reached '\+T\+'! The drawing happens if at least/);
  assert.match(text(page), /Joining the map doesn't enter you in the giveaway/);
});

test('sharing previews name the prize and use an image that exists', () => {
  const page = read('public/giveaway/index.html');
  assert.match(page, /<title>[^<]*ThermoWorks RFX Starter Kit/);
  assert.match(page, /og:title" content="[^"]*ThermoWorks RFX Starter Kit/);
  assert.match(page, /og:image" content="https:\/\/livecarnivore\.org\/og-giveaway\.png(\?v=\d+)?"/);
  const png = readFileSync(new URL('../public/og-giveaway.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
});

test('the count at closing is saved once, and only after closing', async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const { closingCount, GIVEAWAY } = await import('../src/api/giveaway.js');
  const sql = new DatabaseSync(':memory:'); t.after(() => sql.close());
  sql.exec('CREATE TABLE cm_participants (id INTEGER PRIMARY KEY, hidden INTEGER DEFAULT 0)');
  sql.exec('INSERT INTO cm_participants (hidden) VALUES (0),(0),(1)');
  const db = { prepare: (q) => { let a = []; const s = { bind: (...x) => (a = x, s), run: async () => sql.prepare(q).run(...a), first: async () => sql.prepare(q).get(...a) }; return s; } };
  const end = Date.parse(GIVEAWAY.ends);
  assert.equal(await closingCount(db, GIVEAWAY, end - 1000), null);
  assert.equal(await closingCount(db, GIVEAWAY, end + 1000), 2);
  sql.exec('INSERT INTO cm_participants (hidden) VALUES (0)');
  assert.equal(await closingCount(db, GIVEAWAY, end + 9e5), 2);
});
