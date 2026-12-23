import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../src/api/carnivore.js';
import { HUMAN, TOKEN, mockFetch } from './helpers.mjs';

// Disposable database with the D1 method names the Worker uses.
function d1() {
  const db = new DatabaseSync(':memory:');
  return {
    db,
    DB: {
      batch: statements => Promise.all(statements.map(s => s.run())),
      prepare(sql) {
        let args = [];
        return {
          bind(...values) { args = values; return this; },
          first: () => db.prepare(sql).get(...args),
          all: () => ({ results: db.prepare(sql).all(...args) }),
          run: () => db.prepare(sql).run(...args)
        };
      }
    }
  };
}

// Synthetic lookup services: only the places listed here exist.
function services(t, calls) {
  const places = {
    'zippo:ar/1001': { 'place name': 'Example Barrio', state: 'Example Province', latitude: -34.6, longitude: -58.4 },
    'q:Example Town|ae': { lat: 25.1, lon: 55.2, display_name: 'Example Town, Example Emirate, United Arab Emirates',
      address: { city: 'Example Town', state: 'Example Emirate', country_code: 'ae' } },
    // OpenStreetMap files Hong Kong under China ("cn"); the territory's name is in the address.
    'q:Example Harbour, Hong Kong|': { lat: 22.3, lon: 114.2, display_name: 'Example Harbour, Example District, Hong Kong, China',
      address: { city: 'Example Harbour', state: 'Example District', 'ISO3166-2-lvl3': 'CN-HK', country_code: 'cn' } }
  };
  mockFetch(t, async url => {
    const u = new URL(String(url));
    calls.push(u.hostname + u.pathname + u.search);
    if (u.hostname === 'api.zippopotam.us') {
      const p = places['zippo:' + decodeURIComponent(u.pathname.slice(1))];
      return p ? Response.json({ places: [p] }) : new Response('{}', { status: 404 });
    }
    const q = u.searchParams.get('q');
    const p = q !== null ? places['q:' + q + '|' + (u.searchParams.get('countrycodes') || '')] : null;
    return Response.json(p ? [p] : []);
  });
}

async function signUp(DB, body) {
  const request = new Request('https://example.org/api/carnivore', {
    method: 'POST',
    body: JSON.stringify({ email: 'person' + Math.random() + '@example.org', consent: true, turnstile: TOKEN, ...body })
  });
  const response = await onRequest({ request, env: { ...HUMAN, DB } });
  return { status: response.status, body: await response.json() };
}

test('a town works where there is no postal code, and stays private', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  const calls = []; services(t, calls);
  const r = await signUp(DB, { cc: 'AE', country: 'United Arab Emirates', zip: 'Example Town' });
  assert.equal(r.status, 200);
  assert.equal(r.body.participant.state, 'Example Emirate');
  assert.equal(r.body.participant.city, '');
  assert.ok(!('zip' in r.body.participant));
  assert.deepEqual([r.body.participant.lat, r.body.participant.lng], [25, 55]);
});

test('territories are found with the country name added', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  const calls = []; services(t, calls);
  const r = await signUp(DB, { cc: 'HK', country: 'Hong Kong', zip: 'Example Harbour' });
  assert.equal(r.status, 200);
  assert.equal(r.body.participant.state, 'Example District');
  assert.ok(calls.some(c => c.includes('countrycodes=hk')), 'tries the territory code first');
});

test('full Argentine codes are looked up by their four digits', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  const calls = []; services(t, calls);
  for (const zip of ['C1001AAA', 'c1001aaa', '1001']) {
    const r = await signUp(DB, { cc: 'AR', country: 'Argentina', zip });
    assert.equal(r.status, 200, zip);
    assert.equal(r.body.participant.state, 'Example Province');
  }
});

test('unknown places fall back to the browser lookup, then explain what to do', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  const calls = []; services(t, calls);
  const ok = await signUp(DB, { cc: 'IL', country: 'Israel', zip: '6473925', lat: 32.08, lng: 34.78 });
  assert.equal(ok.status, 200);
  assert.deepEqual([ok.body.participant.lat, ok.body.participant.lng], [32, 35]);
  const bad = await signUp(DB, { cc: 'IL', country: 'Israel', zip: '0000000' });
  assert.equal(bad.status, 400);
  assert.match(bad.body.error, /town/);
  assert.ok(!calls.some(c => c.includes('q=0000000')), 'numbers alone are not searched as a town');
});

test('Canada still accepts only postal areas, never a town search', async t => {
  const { db, DB } = d1(); t.after(() => db.close());
  const calls = []; services(t, calls);
  const r = await signUp(DB, { cc: 'CA', country: 'Canada', zip: 'Example Town' });
  assert.equal(r.status, 400);
  assert.equal(calls.length, 0);
});
