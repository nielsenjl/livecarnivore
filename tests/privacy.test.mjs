import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../src/api/carnivore.js';
import { HUMAN, TOKEN, mockFetch } from './helpers.mjs';

test('legacy and updated pins share only the chosen location details', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE cm_participants (
    id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT, cc TEXT, country TEXT,
    state TEXT, city TEXT, zip TEXT, lat REAL, lng REAL, goal TEXT, created TEXT, updated TEXT);
    INSERT INTO cm_participants(email,city,state,zip,lat,lng) VALUES
    ('pin@example.org','Example City','Utah','84001',40.724,-111.893)`);
  // Run the Worker's SQL against a disposable database with the D1 method names.
  const DB = {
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
  };
  mockFetch(t, async url => {
    assert.match(String(url), /^https:\/\/api\.zippopotam\.us\//);
    return Response.json({places:[{latitude:40.724, longitude:-111.893,
      state:'Utah', 'place name':'Example City'}]});
  });
  async function call(body) {
    const request = new Request('https://example.org/api/carnivore',
      body ? {method:'POST', body: JSON.stringify(body)} : {});
    const response = await onRequest({request, env:{ ...HUMAN, DB}});
    assert.equal(response.status, 200);
    return response.json();
  }
  function check(pin, city = '') {
    assert.equal(pin.city, city);
    assert.equal(pin.state, 'Utah');
    assert.deepEqual([pin.lat, pin.lng], [40.5, -112]);
    for (const field of ['zip','email','show_city']) assert.ok(!(field in pin));
    assert.doesNotMatch(JSON.stringify(pin), /84001|pin@example|40\.724|111\.893/);
  }
  check((await call()).participants[0]);
  // Pins from before edit codes can't be changed by email alone.
  const legacy = await onRequest({request:new Request('https://example.org/api/carnivore',
    {method:'POST', body: JSON.stringify({email:'pin@example.org', zip:'84001', cc:'US', consent:true, turnstile:TOKEN})}), env:{ ...HUMAN, DB}});
  assert.equal(legacy.status, 403);
  const first = await call({email:'mine@example.org', zip:'84001', cc:'US', consent:true, turnstile:TOKEN});
  assert.match(first.editCode, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  db.exec("DELETE FROM cm_participants WHERE email = 'pin@example.org'; DELETE FROM cm_rate");
  for (const showCity of [true, false, 'true', undefined]) {
    const data = await call({email:'mine@example.org', editCode:first.editCode.toLowerCase(), zip:'84001', cc:'US', consent:true, turnstile:TOKEN, showCity});
    assert.equal(data.updated, true);
    db.exec("DELETE FROM cm_rate"); // one connection here; the hourly limit isn't what this test checks
    assert.ok(!('editCode' in data));
    const city = showCity === true ? 'Example City' : '';
    check(data.participant, city);
    const list = await call();
    assert.equal(list.count, 1);
    check(list.participants[0], city);
  }
  db.exec("DROP TABLE cm_participants");
  check((await call({email:'new@example.org', zip:'84001', cc:'US', consent:true, turnstile:TOKEN})).participant);
});

test('participant list, filter and popup do not publish postal codes', async () => {
  const {readFileSync} = await import('node:fs');
  const {Script, runInNewContext} = await import('node:vm');
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const js = html.split('<script>').at(-1).split('</script>')[0];
  new Script(js);
  assert.doesNotMatch(html.match(/<input[^>]+id="f-city"[^>]*>/)[0], /checked|required/);
  const pin = {id:1, name:'Test', cc:'US', city:'', state:'Utah', zip:'84001'};
  const fields = {};
  const $ = id => fields[id] ??= {value:''};
  const context = {people:[pin], shown:10, loadFailed:false, $, social:()=>'', flag:()=>''};
  for (const [start, end] of [['cname','social'], ['filtered','bars'], ['card','showPop']]) {
    const from = js.indexOf('function '+start+'(');
    const to = js.indexOf('function '+end+'(', from);
    assert.ok(from >= 0 && to > from);
    runInNewContext(js.slice(from, to), context);
  }
  context.ledger();
  assert.match($('ledger').innerHTML, /Utah/);
  assert.doesNotMatch($('ledger').innerHTML + context.card(pin), /84001/);
  $('l-q').value = pin.zip;
  assert.equal(context.filtered().length, 0);
});

test('Canadian form and Worker accept area or full code and reject partial suffixes', async () => {
  const {readFileSync} = await import('node:fs');
  const {runInNewContext} = await import('node:vm');
  for (const file of ['../public/index.html', '../src/api/carnivore.js']) {
    const source = readFileSync(new URL(file, import.meta.url), 'utf8');
    const area = runInNewContext('(' + source.match(/function canadianArea[^]*?\n}/)[0] + ')');
    for (const code of ['K1A', 'k1a0b1', ' K1A 0B1 ', 'K1A-0B1']) assert.equal(area(code), 'K1A');
    for (const code of ['12345', 'K1A 0B', 'K1A 0B11', 'D1A']) assert.equal(area(code), '');
  }
});
