import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

// Runs the entrance's real settings and gate from public/index.html in a stand-in browser.
const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const gate = html.match(/<script>\s*(\/\* "Forged in Fire" entrance[\s\S]*?)<\/script>/)[1];
const KEY = 'livecarnivore.intro';

function visit({ url = 'https://livecarnivore.org/', referrer = '', type = 'navigate', hidden = false, reduce = false, saveData = false,
  store = {}, blocked = false, mode } = {}) {
  const at = new URL(url), listeners = {}, writes = [], scroll = [];
  const document = {
    referrer, hidden, head: { appendChild() {} }, getElementById: () => null,
    documentElement: { classList: { add() {}, remove() {} } },
    createElement: (t) => t === 'canvas' ? { getContext: () => ({}) } : {},
    addEventListener: (n, f) => { (listeners[n] ||= new Set()).add(f); }, removeEventListener: (n, f) => listeners[n]?.delete(f),
  };
  const storage = {
    getItem: (k) => store[k] ?? null, removeItem: (k) => { delete store[k]; }, setItem: (k, v) => { writes.push(k); store[k] = v; },
  };
  const window = {
    document, URL, innerWidth: 1280, innerHeight: 800, setTimeout: () => 0, clearTimeout() {}, Image: class {},
    location: { hostname: at.hostname, origin: at.origin, search: at.search, hash: at.hash },
    history: { set scrollRestoration(v) { scroll.push(v); } },
    performance: { getEntriesByType: () => [{ type }] }, navigator: { connection: { saveData } },
    matchMedia: () => ({ matches: reduce }),
  };
  Object.defineProperty(window, 'localStorage', { get() { if (blocked) throw new Error('denied'); return storage; } });
  window.window = window;
  vm.runInNewContext(mode ? gate.replace('playbackMode:"every-visit"', `playbackMode:"${mode}"`) : gate, window);
  return {
    c: window.LC_INTRO, store, writes, scroll,
    get plays() { return !!window.LC_INTRO.playing; },
    look() { document.hidden = false; for (const f of [...(listeners.visibilitychange || [])]) f(); },
  };
}

test('the entrance is set to play on every visit', () => assert.equal(visit().c.playbackMode, 'every-visit'));

test('it plays on every fresh homepage visit, with the short version', () => {
  const store = {};
  for (let i = 0; i < 3; i++) { const v = visit({ store }); assert.ok(v.plays); assert.equal(v.c.full, false); }
  assert.ok(visit({ referrer: 'https://www.instagram.com/' }).plays, 'from social media');
  assert.ok(visit({ referrer: 'https://www.google.com/' }).plays, 'from a search');
  assert.ok(visit({ referrer: 'https://shop.livecarnivore.org/' }).plays, 'from another website of ours');
  assert.ok(visit({ url: 'https://livecarnivore.org/?utm_source=x' }).plays, 'with a campaign address');
});

test('it plays on a refresh, also when the visitor first came from another page here', () => {
  const v = visit({ type: 'reload', referrer: 'https://livecarnivore.org/about/' });
  assert.ok(v.plays);
  assert.deepEqual(v.scroll, ['manual'], 'a refresh opens at the top');
  v.c.stop();
  assert.deepEqual(v.scroll, ['manual', 'auto'], 'and normal scrolling memory comes back');
  assert.deepEqual(visit().scroll, [], 'other visits leave it alone');
});

test('opened in a background tab, it waits until the visitor looks, and plays once', () => {
  const v = visit({ hidden: true });
  assert.ok(!v.plays);
  v.look(); assert.ok(v.plays);
  v.c.stop(); v.look(); assert.ok(!v.plays);
  const quiet = visit({ hidden: true, reduce: true }); quiet.look(); assert.ok(!quiet.plays);
});

test('it is bypassed for internal links, back and forward, and links to a section', () => {
  assert.ok(!visit({ referrer: 'https://livecarnivore.org/about/' }).plays);
  assert.ok(!visit({ type: 'back_forward' }).plays);
  for (const h of ['#join', '#faq', '#community']) {
    assert.ok(!visit({ url: 'https://livecarnivore.org/' + h }).plays, h);
    assert.ok(!visit({ url: 'https://livecarnivore.org/' + h, type: 'reload' }).plays, h + ' refreshed');
  }
});

test('reduced motion and data saver keep it off', () => {
  assert.ok(!visit({ reduce: true }).plays);
  assert.ok(!visit({ saveData: true }).plays);
});

test('nothing is saved in the browser, the old note is removed and the language choice stays', () => {
  const v = visit({ store: { [KEY]: '1', lc_lang: 'de' } });
  assert.ok(v.plays);
  assert.deepEqual(v.writes, []);
  assert.deepEqual(v.store, { lc_lang: 'de' });
  assert.ok(visit({ blocked: true }).plays, 'works where storage is blocked');
  const policy = readFileSync(new URL('../public/privacy/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(policy, /opening animation/);
  assert.match(policy, /your language choice/);
});

test('the once-per-browser mode still works if it is ever chosen again', () => {
  const store = {}, mode = 'once-per-browser';
  assert.ok(visit({ store, mode }).plays);
  assert.equal(store[KEY], '1');
  assert.ok(!visit({ store, mode }).plays);
});
