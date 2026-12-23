// Shared by the API tests: every form submission needs a token that Cloudflare Turnstile accepts.
// Spread HUMAN into the Worker env, send TOKEN as `turnstile`, and mock fetch with mockFetch.
export const TOKEN = 'test-token';
export const HUMAN = { TURNSTILE_SECRET: 'test-secret', TURNSTILE_HOSTNAMES: 'any' };
export const isSiteverify = (url) => String(url) === 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export function mockFetch(t, other = async (url) => { throw new Error('unexpected fetch: ' + url); }) {
  return t.mock.method(globalThis, 'fetch', async (url, init) =>
    isSiteverify(url) ? Response.json({ success: init.body.get('response') === TOKEN }) : other(url, init));
}
