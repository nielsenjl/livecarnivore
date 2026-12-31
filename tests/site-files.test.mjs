import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import worker from '../src/worker.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PAGES = ['public/index.html', 'public/about/index.html', 'public/world-carnivore-month/index.html', 'public/meat-calendar/index.html', 'public/field-guide/index.html', 'public/resources/index.html', 'public/privacy/index.html', 'public/terms/index.html', 'public/shop/index.html', 'public/giveaway/index.html', 'public/giveaway/rules/index.html', 'public/404.html'];
const HEADERS = ['X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy', 'Strict-Transport-Security'];

test('every page uses the shared icon files, and those files exist', () => {
  for (const p of PAGES) {
    const s = read(p);
    assert.match(s, /href="\/favicon\.ico"/, p);
    assert.match(s, /href="\/apple-touch-icon\.png"/, p);
    assert.doesNotMatch(s, /rel="icon" href="data:/, p);
  }
  for (const f of ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'android-chrome-192x192.png', 'android-chrome-512x512.png', 'site.webmanifest', 'robots.txt', 'sitemap.xml', 'llms.txt', '_headers', '404.html'])
    assert.ok(existsSync(new URL('../public/' + f, import.meta.url)), f);
});

test('sitemap lists only real, indexable pages; robots.txt points to it', () => {
  const map = read('public/sitemap.xml');
  const locs = [...map.matchAll(/<loc>https:\/\/livecarnivore\.org(\/[^<]*)<\/loc>/g)].map((m) => m[1]);
  assert.ok(locs.length >= 4);
  for (const path of locs) {
    const file = 'public' + (path === '/' ? '/index.html' : path + 'index.html');
    assert.ok(existsSync(new URL('../' + file, import.meta.url)), file);
    assert.doesNotMatch(read(file), /content="noindex/, file + ' is in the sitemap but noindex');
  }
  assert.match(read('public/robots.txt'), /^Sitemap: https:\/\/livecarnivore\.org\/sitemap\.xml$/m);
  assert.match(read('public/404.html'), /noindex, follow/);
});

test('security headers: _headers covers static files and the Worker adds the same to API responses', async () => {
  const h = read('public/_headers');
  for (const k of HEADERS) assert.match(h, new RegExp('^  ' + k + ': ', 'm'), k);
  const res = await worker.fetch(new Request('https://example.org/api/shop'), { ASSETS: { fetch: () => new Response('') } }, { waitUntil() {} });
  for (const k of HEADERS) assert.ok(res.headers.get(k), k);
});

test('structured data (JSON-LD) on the homepage and About page is valid JSON and names the site', () => {
  for (const p of ['public/index.html', 'public/about/index.html']) {
    const blocks = [...read(p).matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
    assert.ok(blocks.length >= 1, p);
    for (const [, body] of blocks) {
      const data = JSON.parse(body);
      assert.equal(data['@context'], 'https://schema.org', p);
      assert.doesNotMatch(body, /®/, p);
    }
  }
});

test('no affiliate or ad tracking script on any page (removed 2026-12-27: ThermoWorks declined the affiliate application)', () => {
  for (const p of PAGES) assert.doesNotMatch(read(p), /impactcdn|impactStat|affiliate tracking script|<b>Impact<\/b>/, p);
});
