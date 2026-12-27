// Partner list: social links come out as a clean list, and an older table is upgraded in place.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequest } from '../src/api/sponsors.js';

test('partner social links are listed, filtered, and private fields stay out', async t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`CREATE TABLE cm_sponsors (
    id INTEGER PRIMARY KEY AUTOINCREMENT, business TEXT NOT NULL, website TEXT NOT NULL, contact TEXT, email TEXT NOT NULL,
    tier TEXT NOT NULL, blurb TEXT, logo TEXT, message TEXT, status TEXT NOT NULL DEFAULT 'pending', sort INTEGER DEFAULT 100,
    created TEXT, updated TEXT);
    INSERT INTO cm_sponsors (business,website,email,tier,status) VALUES
      ('Example Ranch','https://example.com/','owner@example.com','featured','approved'),
      ('Example Butcher','https://example.org/','owner@example.org','partner','approved')`);
  const DB = {
    batch: statements => Promise.all(statements.map(s => s.run())),
    prepare: sql => ({
      all: async () => ({ results: db.prepare(sql).all() }),
      run: async () => db.prepare(sql).run()
    })
  };
  const get = async () => (await (await onRequest({ request: new Request('https://example.com/api/sponsors'), env: { DB } })).json()).sponsors;

  assert.deepEqual((await get()).map(s => s.social), [[], []]);
  db.exec(`UPDATE cm_sponsors SET social='https://www.facebook.com/Example  https://www.youtube.com/@Ex_ample javascript:alert(1) https://example.net/x http://x.com/example' WHERE id=1`);
  const [ranch, butcher] = await get();
  assert.deepEqual(ranch.social, ['https://www.facebook.com/Example', 'https://www.youtube.com/@Ex_ample']);
  assert.deepEqual(butcher.social, []);
  assert.equal('email' in ranch, false);
});
