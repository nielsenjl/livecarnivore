import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { human } from '../src/api/carnivore.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const request = new Request('https://livecarnivore.org/api/carnivore', { method: 'POST', headers: { 'cf-connecting-ip': '1.1.1.1' } });
const env = { TURNSTILE_SECRET: 'secret' };
const good = { success: true, hostname: 'livecarnivore.org', action: 'signup' };
function answer(t, reply) {
  t.mock.method(console, 'error', () => {});
  return t.mock.method(globalThis, 'fetch', async () => { if (reply instanceof Error) throw reply; return reply instanceof Response ? reply : Response.json(reply); });
}

test('a genuine token passes, and Cloudflare is asked with the secret, token and address', async (t) => {
  const f = answer(t, good);
  assert.equal(await human(env, 'tok', request, 'signup'), true);
  assert.equal(f.mock.callCount(), 1);
  assert.equal(String(f.mock.calls[0].arguments[1].body), 'secret=secret&response=tok&remoteip=1.1.1.1');
});

test('missing or malformed tokens are refused without asking Cloudflare', async (t) => {
  const f = answer(t, good);
  for (const bad of [undefined, '', 5, 'x'.repeat(2049)]) assert.equal(await human(env, bad, request, 'signup'), false);
  assert.equal(f.mock.callCount(), 0);
});

test('a missing secret key refuses everyone and logs it', async (t) => {
  const f = answer(t, good);
  assert.equal(await human({}, 'tok', request, 'signup'), false);
  assert.equal(f.mock.callCount(), 0);
  assert.equal(console.error.mock.callCount(), 1);
});

for (const [name, reply] of Object.entries({
  'a wrong secret key': { success: false, 'error-codes': ['invalid-input-secret'] },
  'a used or expired token': { success: false, 'error-codes': ['timeout-or-duplicate'] },
  'a token from another site': { ...good, hostname: 'evil.example' },
  'a token with no hostname': { success: true, action: 'signup' },
  'a token from another form': { ...good, action: 'giveaway' },
  'an error status': Response.json(good, { status: 500 }),
  'an unreadable answer': new Response('oops'),
  'Cloudflare being unreachable': new Error('down'),
})) test(name + ' is refused', async (t) => {
  answer(t, reply);
  assert.equal(await human(env, 'tok', request, 'signup'), false);
});

test("staging accepts Cloudflare's test keys, which report a dummy hostname and action", async (t) => {
  answer(t, { success: true, hostname: 'example.com', action: 'test' });
  assert.equal(await human({ ...env, TURNSTILE_HOSTNAMES: 'any' }, 'tok', request, 'signup'), true);
});

test('each page names its form the way the Worker expects', () => {
  assert.match(read('public/index.html'), /turnstile\.render\([^)]*action:'signup'/);
  assert.match(read('public/giveaway/index.html'), /turnstile\.render\([^)]*action:'giveaway'/);
  assert.equal(read('src/api/carnivore.js').match(/human\(env, b\.turnstile, request, "signup"\)/g).length, 2);
  assert.match(read('src/api/giveaway.js'), /human\(env, b\.turnstile, request, "giveaway"\)/);
});
