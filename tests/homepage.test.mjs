import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GIVEAWAY } from '../src/api/giveaway.js';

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

test('the homepage giveaway box closes at the same moment as the giveaway', () => {
  assert.equal(Date.parse(html.match(/\$\('goal'\)\.hidden=Date\.now\(\)>Date\.parse\('([^']+)'\)/)[1]), Date.parse(GIVEAWAY.ends));
});
