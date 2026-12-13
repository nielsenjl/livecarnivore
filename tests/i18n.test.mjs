import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

// public/i18n/en.json lists every English string (run tools/i18n-extract.mjs after changing page text).
// Each language file maps those strings to translations; these checks keep links, tags and {placeholders} intact.
const dir = new URL('../public/i18n/', import.meta.url);
const en = JSON.parse(readFileSync(new URL('en.json', dir), 'utf8'));
const langs = readdirSync(dir).filter(f => f.endsWith('.json') && f !== 'en.json');
const tags = s => (s.match(/<\/?[a-z]+\b[^>]*>/g) || []).sort();
const holes = s => (s.match(/\{\w+\}/g) || []).sort();

test('all 11 translations are present', () => {
  assert.deepEqual(langs.map(f => f.replace('.json', '')).sort(), ['de', 'es', 'fr', 'it', 'ja', 'ko', 'nl', 'pl', 'pt', 'sv', 'zh-Hans']);
});

for (const file of langs) {
  test(`${file} covers every string and keeps tags, links and placeholders`, () => {
    const tr = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    for (const key of Object.keys(en)) {
      assert.ok(tr[key] && tr[key].trim(), `${file} is missing: ${key}`);
      assert.deepEqual(tags(tr[key]), tags(key), `${file} changed the tags or links in: ${key}`);
      assert.deepEqual(holes(tr[key]), holes(key), `${file} changed the placeholders in: ${key}`);
      assert.doesNotMatch(tr[key], /<script|javascript:|on\w+=/i, `${file} has unsafe markup in: ${key}`);
    }
    assert.deepEqual(Object.keys(tr).filter(k => !(k in en)), [], `${file} has strings the page no longer uses`);
  });
}
