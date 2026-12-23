import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { DatabaseSync } from 'node:sqlite';
import { onRequest, inCountry } from '../src/api/carnivore.js';
import { HUMAN, TOKEN, mockFetch } from './helpers.mjs';

const page = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const worker = readFileSync(new URL('../src/api/carnivore.js', import.meta.url), 'utf8');
const list = src => src.match(/TERRITORIES = (\{[\s\S]*?\n\});/)[1];
// The page's copy of the check, run on its own.
const pageCheck = runInNewContext(list(page).replace(/^/, '(function(){var TERRITORIES=') + ';' +
  page.match(/function inCountry\(g,cc\)\{[\s\S]*?\n\}/)[0] + ';return inCountry;})()');

// Address fields as OpenStreetMap Nominatim returns them (checked live on Dec 12, 2026), cut to what the check reads.
const at = (cc, address) => ({ cc, iso: Object.keys(address).filter(k => k.startsWith('ISO3166-2')).map(k => address[k]),
  admin: [address.state, address.region, address.country, address.archipelago, address.territory, address.province].filter(Boolean) });
const cases = [
  // [picked country, result, accepted?, note]
  ['AE', at('ae', { state: 'Dubai Emirate', country: 'United Arab Emirates' }), true, 'Dubai'],
  ['AE', at('om', { state: 'Muscat Governorate', country: 'Oman' }), false, 'Oman for the UAE'],
  ['US', at('mx', { state: 'Baja California', country: 'Mexico' }), false, 'Mexico for the US'],
  ['US', at('us', { state: 'Puerto Rico', 'ISO3166-2-lvl4': 'US-PR', country: 'United States' }), true, 'Puerto Rico is in the US'],
  ['PR', at('us', { county: 'San Juan', state: 'Puerto Rico', 'ISO3166-2-lvl4': 'US-PR', country: 'United States' }), true, 'San Juan'],
  ['PR', at('us', { state: 'Texas', 'ISO3166-2-lvl4': 'US-TX', country: 'United States' }), false, 'Austin is not Puerto Rico'],
  ['GU', at('us', { state: 'Guam', 'ISO3166-2-lvl4': 'US-GU', country: 'United States' }), true, 'Hagatna'],
  // ChatGPT's review cases: a street named after the territory must not count.
  ['GU', at('us', { road: 'Guam Street', city: 'San Diego', state: 'California', 'ISO3166-2-lvl4': 'US-CA', country: 'United States' }), false, 'Guam Street, California'],
  ['RE', at('fr', { road: 'Rue de la Réunion', city: 'Paris', state: 'Ile-de-France', 'ISO3166-2-lvl4': 'FR-IDF', region: 'Metropolitan France', country: 'France' }), false, 'Rue de la Réunion, Paris'],
  ['RE', at('fr', { town: 'Saint-Pierre', state: 'Réunion', 'ISO3166-2-lvl4': 'FR-RE', 'ISO3166-2-lvl3': 'FR-974', country: 'France' }), true, 'Saint-Pierre, Réunion'],
  ['GP', at('fr', { state: 'Guadeloupe', 'ISO3166-2-lvl4': 'FR-971', country: 'France' }), true, 'Pointe-à-Pitre'],
  ['HK', at('cn', { region: 'Kowloon', city: 'Hong Kong', 'ISO3166-2-lvl3': 'CN-HK', country: 'China' }), true, 'Mong Kok'],
  ['HK', at('cn', { state: 'Beijing', 'ISO3166-2-lvl4': 'CN-BJ', country: 'China' }), false, 'Beijing for Hong Kong'],
  ['MO', at('cn', { state: 'Macau', 'ISO3166-2-lvl3': 'CN-MO', country: 'China' }), true, 'Taipa'],
  ['NC', at('fr', { archipelago: 'New Caledonia', 'ISO3166-2-lvl3': 'FR-NC', country: 'France' }), true, 'Nouméa'],
  ['CW', at('nl', { country: 'Curacao', 'ISO3166-2-lvl3': 'NL-CW' }), true, 'Willemstad'],
  ['BQ', at('nl', { 'ISO3166-2-lvl8': 'BQ-BO', region: 'Netherlands', country: 'Netherlands' }), true, 'Kralendijk, Bonaire'],
  ['CW', at('nl', { state: 'North Holland', 'ISO3166-2-lvl4': 'NL-NH', country: 'Netherlands' }), false, 'Amsterdam for Curaçao'],
  ['GL', at('gl', { country: 'Greenland' }), true, 'Nuuk'],
  ['DE', { cc: '', iso: [], admin: [] }, false, 'no country code'],
];

test('lookup results must lie in the chosen country, with territories handled, on server and page alike', () => {
  for (const [cc, g, ok, note] of cases) {
    assert.equal(inCountry(g, cc), ok, `server: ${cc} / ${note}`);
    assert.equal(pageCheck(g, cc), ok, `page: ${cc} / ${note}`);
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
  mockFetch(t, async url => {
    const u = new URL(String(url)); calls.push(u.search);
    // Only the search without a country filter answers, and it answers with a place in Oman.
    if (u.searchParams.get('q') && !u.searchParams.get('countrycodes'))
      return Response.json([{ lat: 23.6, lon: 58.4, display_name: 'Example Town, Muscat, Oman', address: { country_code: 'om', city: 'Example Town' } }]);
    return Response.json([]);
  });
  const res = await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST',
    body: JSON.stringify({ email: 'x@example.org', cc: 'AE', country: 'United Arab Emirates', zip: 'Example Town', consent: true, turnstile: TOKEN }) }), env: { ...HUMAN, DB } });
  assert.equal(res.status, 400);
  assert.match((await res.json()).error, /town/);
  assert.ok(calls.some(q => q.includes('United+Arab+Emirates') || q.includes('United%20Arab%20Emirates')), 'searched with the English country name');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cm_participants').get().n, 0);
});

test('the sign-up form sends the English country name, whatever language the page is in', () => {
  assert.match(page, /country:cnameEn\(cc\)/);
  assert.match(page, /cnameEn\(cc\)\)\)\.then\(pick\)/);
});

test('coordinates from the browser are checked against the chosen country when OpenStreetMap answers', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const DB = {
    batch: statements => Promise.all(statements.map(s => s.run())),
    prepare(sql) { let a = []; return { bind(...v) { a = v; return this; }, first: () => db.prepare(sql).get(...a),
      all: () => ({ results: db.prepare(sql).all(...a) }), run: () => db.prepare(sql).run(...a) }; }
  };
  let reverse = null; // what the reverse lookup answers: an address, 'down', or 'sea'
  mockFetch(t, async url => {
    const u = new URL(String(url));
    if (u.pathname === '/reverse') {
      if (reverse === 'down') return new Response('busy', { status: 503 });
      if (reverse === 'sea') return Response.json({ error: 'Unable to geocode' });
      return Response.json({ address: reverse });
    }
    return Response.json([]); // the server's own searches find nothing, so the browser's coordinates are used
  });
  const signUp = async (n) => (await onRequest({ request: new Request('https://example.org/api/carnivore', { method: 'POST',
    body: JSON.stringify({ email: `c${n}@example.org`, cc: 'AE', country: 'United Arab Emirates', zip: 'Example Town', lat: 25.2, lng: 55.3, consent: true, turnstile: TOKEN }) }), env: { ...HUMAN, DB } })).status;
  reverse = { state: 'Muscat Governorate', 'ISO3166-2-lvl4': 'OM-MA', country: 'Oman', country_code: 'om' };
  assert.equal(await signUp(1), 400, 'coordinates in Oman are refused for the UAE');
  reverse = 'sea';
  assert.equal(await signUp(2), 400, 'coordinates in the sea are refused');
  reverse = { state: 'Dubai Emirate', 'ISO3166-2-lvl4': 'AE-DU', country: 'United Arab Emirates', country_code: 'ae' };
  assert.equal(await signUp(3), 200, 'coordinates in the UAE are accepted');
  reverse = 'down';
  assert.equal(await signUp(4), 200, 'when OpenStreetMap is unreachable, the browser check stands');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM cm_participants').get().n, 2);
});

test('every territory the check knows can be picked in the sign-up form', () => {
  const codes = page.match(/var CODES='([^']*)'/)[1].split(' ');
  for (const cc of Object.keys(runInNewContext('(' + list(page) + ')'))) assert.ok(codes.includes(cc), cc + ' is missing from the country list');
});
