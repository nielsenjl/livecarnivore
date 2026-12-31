// Lists every English string on the homepage and the resources page into public/i18n/en.json, and checks each language file against it.
//
//   npm install --no-save jsdom      (once; jsdom is only needed for this tool)
//   node tools/i18n-extract.mjs       writes public/i18n/en.json and prints what each language is missing
//
// Sources: static page text and attributes (found the same way the browser finds them, via LC.collect in public/i18n.js),
// T('...') calls in the page script, goal and place-type labels, and the error messages the sign-up API returns.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';

const root = new URL('../', import.meta.url);
const read = p => readFileSync(new URL(p, root), 'utf8');
const require = createRequire(process.env.JSDOM_FROM || import.meta.url);
const { JSDOM } = require('jsdom');

const html = read('public/index.html');
const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://livecarnivore.org/' });
dom.window.fetch = () => Promise.reject(new Error('offline'));
dom.window.eval(read('public/i18n.js'));
const keys = new Set(dom.window.LC.collect(dom.window.document).map(u => u.key).filter(Boolean));

// The resources page shares the same language files.
for (const u of (() => { const d = new JSDOM(read('public/resources/index.html'), { runScripts: 'outside-only', url: 'https://livecarnivore.org/resources/' }); d.window.eval(read('public/i18n.js')); return d.window.LC.collect(d.window.document); })()) if (u.key) keys.add(u.key);

// T('...') and T("...") in the page script; literals are evaluated so \u escapes become real characters.
const script = html.slice(html.indexOf('<script>\n(function'));
for (const m of script.matchAll(/\bT\(\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g)) keys.add(Function('return ' + m[1])().replace(/\s+/g, ' ').trim());
// err('...') takes English and translates it when drawn; fallback messages after || in the form code too.
for (const m of script.matchAll(/(?:\berr\(\s*|\|\|\s*)('(?:[^'\\]|\\.)*')/g)) { const v = Function('return ' + m[1])(); if (/[A-Za-z]+ [A-Za-z]+ [A-Za-z]+/.test(v)) keys.add(v.replace(/\s+/g, ' ').trim()); }
const labels = (name) => [...script.match(new RegExp(name + "\\s*=\\s*\\{([^}]*)\\}"))[1].matchAll(/:'([^']*)'/g)].map(m => m[1]);
labels('GOALS').forEach(k => keys.add(k));
[...script.match(/T\(\{country:'Country'[^}]*\}/)[0].matchAll(/:'([^']*)'/g)].forEach(m => keys.add(m[1]));
keys.add('Place');
keys.add('Language');
// The entrance animation's Skip button.
for (const m of read('public/forged-intro.js').matchAll(/LC\.t\('([^']+)'\)/g)) keys.add(m[1]);
for (const m of read('src/api/carnivore.js').matchAll(/error:\s*("(?:[^"\\]|\\.)*")/g)) keys.add(JSON.parse(m[1]));

// Names and brands that are the same in every language.
const SAME = new Set(['Live Carnivore', 'Revero', 'YouTube', 'X', 'Instagram', 'Facebook', 'TikTok', 'Threads', 'Reddit',
  'contact@livecarnivore.org', 'Email contact@livecarnivore.org', '@yourname', 'Sample Ranch Co.',
  'method not allowed', 'not configured']);
const list = [...keys].filter(k => k && !SAME.has(k)).sort();
const en = Object.fromEntries(list.map(k => [k, k]));
writeFileSync(new URL('public/i18n/en.json', root), JSON.stringify(en, null, 1) + '\n');
console.log(list.length, 'English strings written to public/i18n/en.json');

for (const f of readdirSync(new URL('public/i18n/', root)).filter(f => f.endsWith('.json') && f !== 'en.json')) {
  const d = JSON.parse(read('public/i18n/' + f));
  const missing = list.filter(k => !d[k]);
  const extra = Object.keys(d).filter(k => !en[k]);
  console.log(f.padEnd(12), 'missing', missing.length, 'unused', extra.length);
  if (process.argv.includes('--verbose')) missing.forEach(k => console.log('   - ' + k));
}
