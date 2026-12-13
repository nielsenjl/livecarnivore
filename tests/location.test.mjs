import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { onRequest, inCountry } from '../src/api/carnivore.js';

const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../src/api/carnivore.js', import.meta.url), 'utf8');
const list = src => src.match(/TERRITORIES = (\{[\s\S]*?\n\});/)[1];
// The page's copy of the check, run on its own.
const pageCheck = runInNewContext(list(page).replace(/^/, '(function(){var TERRITORIES=') + ';' +
  page.match(/function inCountry\(g,cc\)\{[\s\S]*?\n\}/)[0] + ';return inCountry;})()');

const cases = [
  // [picked country, OpenStreetMap country code, address, accepted?]
  ['AE', 'ae', 'Dubai, United Arab Emirates', true],
  ['AE', 'om', 'Muscat, Oman', false],
  ['US', 'mx', 'Tijuana, Baja California, Mexico', false],
  ['US', 'us', 'San Juan, Puerto Rico, United States', true],
  ['PR', 'us', 'San Juan, Puerto Rico, United States', true],
  ['PR', 'us', 'Austin, Texas, United States', false],
  ['HK', 'cn', 'Mong Kok, Kowloon, Hong Kong, China', true],
  ['HK', 'cn', 'Beijing, China', false],
  ['MO', 'cn', 'Taipa, Macao, China', true],
  ['RE', 'fr', 'Saint-Pierre, Réunion, France', true],
  ['RE', 'fr', 'Paris, Île-de-France, France', false],
  ['CW', 'nl', 'Willemstad, Curaçao, Netherlands', true],
  ['GL', 'gl', 'Nuuk, Greenland', true],
  ['DE', '', 'Berlin, Germany', false],
];

test('lookup results must lie in the chosen country, with territories handled, on server and page alike', () => {
  for (const [cc, code, label, ok] of cases) {
    assert.equal(inCountry({ cc: code, label }, cc), ok, `server: ${cc} / ${label}`);
    assert.equal(pageCheck({ cc: code, label }, cc), ok, `page: ${cc} / ${label}`);
  }
});

test('page and server share the same territory list', () => {
  assert.equal(list(page), list(worker));
});

test('a town found in another country is refused, and nothing is stored', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const DB = {
    batch: statements => Promise.all(statements.map(s => s.run())),
    prepare(sql) { let a = []; return { bind(...v) { a = v; return this; }, first: () => db.prepare(sql).get(...a),
      all: () => ({ results: db.prepare(sql).all(...a) }), run: () => db.prepare(sql).run(...a) }; }
  };
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => {
    const u = new URL(String(url)); calls.push(u.search);
    // Only the search without a country filter answers, and it answers with a place in Oman.
    if (u.searchParams.get('q') && !u.searchParams.get('countrycodes'))
      return Response.json([{ lat: 23.6, lon: 58.4, display_name: 'Example Town, Muscat, Oman', address: { country_code: 'om', city: 'Example Town' } }]);
    return Response.json([]);
  });
  const res = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST',
    body: JSON.stringify({ email: 'x@example.org', cc: 'AE', country: 'United Arab Emirates', zip: 'Example Town', consent: true }) }), env: { DB } });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /town/);
  assert.ok(calls.some(q => q.includes('United+Arab+Emirates') || q.includes('United%20Arab%20Emirates')), 'searched with the English country name');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cm_participants').get().n, 0);
});

test('the sign-up form sends the English country name, whatever language the page is in', () => {
  assert.match(page, /country:cnameEn\(cc\)/);
  assert.match(page, /cnameEn\(cc\)\)\)\.then\(pick\)/);
});
