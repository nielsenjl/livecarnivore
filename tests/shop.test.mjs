import test from 'node:test';
import assert from 'node:assert/strict';
import { toItem, onRequest, SHOP_URL } from '../src/api/shop.js';

const sample = {
  id: 'prod_abc123', name: 'Live Carnivore™ Signature Tee', slug: 'live-carnivoretm-signature-tee', state: 'AVAILABLE',
  type: 'PRODUCT', description: '<p>secret html</p>',
  images: [{ id: 'img1', url: 'https://cdn.example-fourthwall.test/tee.png', width: 800, height: 800, transformedUrl: '' }],
  variants: [
    { id: 'v2', unitPrice: { value: 24.69, currency: 'USD' }, stock: { type: 'UNLIMITED' } },
    { id: 'v1', unitPrice: { value: 22.69, currency: 'USD' }, compareAtPrice: { value: 29.99, currency: 'USD' }, stock: { type: 'UNLIMITED' } },
  ],
};

test('shop items carry only the public fields, with the lowest price and a store link', () => {
  const it = toItem(sample);
  assert.equal(it.price, 22.69);
  assert.equal(it.compareAt, 29.99);
  assert.equal(it.url, SHOP_URL + '/products/live-carnivoretm-signature-tee');
  assert.equal(it.soldOut, false);
  assert.ok(!('description' in it));
  assert.equal(toItem({ ...sample, slug: 'bad slug/../x' }), null);
});

test('/api/shop serves photos through this site and never exposes the token or Fourthwall photo URLs', async (t) => {
  const seen = [];
  t.mock.method(globalThis, 'fetch', async (url) => {
    seen.push(String(url));
    if (String(url).startsWith('https://storefront-api.fourthwall.com/')) return Response.json({ results: [sample], paging: {} });
    return new Response('png', { headers: { 'content-type': 'image/png' } });
  });
  const env = { FOURTHWALL_TOKEN: 'ptkn_test_token' };
  const res = await onRequest({ request: new Request('https://example.org/api/shop'), env, ctx: { waitUntil() {} } });
  const body = await res.text();
  assert.doesNotMatch(body, /ptkn_|cdn\.example-fourthwall|secret html/);
  const d = JSON.parse(body);
  assert.equal(d.products[0].image, '/api/shop/img/prod_abc123');
  const img = await onRequest({ request: new Request('https://example.org/api/shop/img/prod_abc123'), env, ctx: { waitUntil() {} } });
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/png');
  const miss = await onRequest({ request: new Request('https://example.org/api/shop/img/nope'), env, ctx: { waitUntil() {} } });
  assert.equal(miss.status, 404);
  assert.ok(seen.every((u) => /^https:\/\/(storefront-api\.fourthwall\.com|cdn\.example-fourthwall\.test)\//.test(u)));
});

test('the shop page arrives with the products in it, and unchanged if the store cannot be reached', async (t) => {
  const real = globalThis.fetch;
  t.after(() => { globalThis.fetch = real; });
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [{ id: 'prod_page', name: 'Steak <Tee>', slug: 'steak-tee', images: [{ url: 'https://img.example/a.jpg' }], variants: [{ unitPrice: { value: 25, currency: 'USD' } }] }] }));
  const html = '<div class="grid" id="grid" hidden></div>';
  const fresh = await import('../src/api/shop.js?page'); // no product list cached from the tests above
  const call = (env) => fresh.page({ request: new Request('https://example.org/shop/'), env: { ...env, ASSETS: { fetch: async () => new Response(html) } }, ctx: { waitUntil() {} } }).then((r) => r.text());
  assert.equal(await call({}), html);
  const out = await call({ FOURTHWALL_TOKEN: 'ptkn_test' });
  assert.match(out, /<div class="grid" id="grid"><a class="item" href="https:\/\/shop\.livecarnivore\.org\/products\/steak-tee"/);
  assert.match(out, /\$25\.00/);
  assert.ok(!out.includes('img.example'));
});
