import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GIVEAWAY } from '../src/api/giveaway.js';
import { onRequest } from '../src/api/carnivore.js';

const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
const api = readFileSync(new URL('../src/api/carnivore.js', import.meta.url), 'utf8');

test('sign-up choices: neutral placeholder, "Already carnivore" first, and exactly the values the API stores', () => {
  const select = html.match(/<select id="f-goal"[\s\S]*?<\/select>/)[0];
  const values = [...select.matchAll(/<option value="([^"]*)"/g)].map((m) => m[1]);
  assert.equal(values[0], '');
  assert.equal(values[1], 'already');
  const stored = JSON.parse(api.match(/const GOALS = (\[[^\]]*\])/)[1]);
  assert.deepEqual(values.slice(1).sort(), stored.sort());
});

test('the homepage gets the giveaway target and end from the API, not from its own copy', async () => {
  const DB = { batch: async () => {}, prepare: () => ({ run: async () => {}, all: async () => ({ results: [] }) }) };
  const body = await (await onRequest({ request: new Request('https://example.org/api/carnivore'), env: { DB } })).json();
  assert.deepEqual(body.giveaway, { goal: GIVEAWAY.goal, ends: GIVEAWAY.ends });
  assert.doesNotMatch(html.split('<script>').at(-1), /20\d\d-\d\d-\d\d/);
});

test('approved search title and description are the same everywhere', () => {
  const title = 'Carnivore Diet Community & World Map | Live Carnivore';
  const text = 'Join the worldwide carnivore diet community. Put your pin on the map, discover resources and celebrate World Carnivore Month every January.';
  const plain = (s) => s.replaceAll('&amp;', '&');
  const meta = (k) => plain(html.match(new RegExp(`<meta (?:name|property)="${k}" content="([^"]*)"`))[1]);
  assert.equal(plain(html.match(/<title>(.*?)<\/title>/)[1]), title);
  for (const k of ['og:title', 'twitter:title']) assert.equal(meta(k), title);
  for (const k of ['description', 'og:description', 'twitter:description']) assert.equal(meta(k), text);
  const page = JSON.parse(html.match(/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'].find((x) => x['@type'] === 'WebPage');
  assert.deepEqual([page.name, page.description], [title, text]);
  assert.match(html, /<link rel="canonical" href="https:\/\/livecarnivore\.org\/">/);
});

test('the entrance stays off on the live site and only the test copy is kept out of search', () => {
  assert.match(html, /onLiveSite:false/);
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
  assert.match(headers, /\nhttps:\/\/livecarnivore-staging\.nielsenj\.workers\.dev\/\*\n  X-Robots-Tag: noindex/);
  assert.equal(headers.split('X-Robots-Tag').length, 2);
});

test('the 24-month notice, Privacy Policy and Terms give the same start date', () => {
  const page = (p) => readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8');
  assert.match(html, /id="keep-notice">.*From January 10, 2027, .*24 months.*href="\/privacy\/#keep"/);
  assert.match(page('privacy/index.html'), /id="keep">[\s\S]*From January 10, 2027:<\/b> your sign-up is kept for 24 months[\s\S]*Until January 10, 2027:/);
  assert.match(page('terms/index.html'), /after 24 months \(from January 10, 2027;/);
});
