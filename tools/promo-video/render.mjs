// Renders the "Forged in Fire" promotional video from the website itself, one frame at a time.
//
//   node tools/promo-video/render.mjs [landscape|portrait|square ...] [--out folder] [--fps 60] [--no-pins] [--still 7.5]
//
// Needs Node 22, ffmpeg, Playwright with Chromium, and internet access to the live map API and the globe's map service.
// How it works, settings and troubleshooting: docs/forged-in-fire/LC-Promotional-Video-Export.md
//
// It serves this copy of public/ on this computer only, plays the real entrance on a clock that the script moves by hand, and
// keeps a picture of every frame. It never opens, changes or publishes the live site. It only reads the public list of pins.
import http from 'node:http';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

// ---------- settings ----------
const SHAPES = {
  // width and height of the page in CSS pixels, how many video pixels each one becomes, and the globe's zoom
  landscape: { width: 1536, height: 864, scale: 1.25, zoom: 2.1, name: 'LC-Forged-In-Fire-Landscape' },
  portrait: { width: 540, height: 960, scale: 2, zoom: 1.6, name: 'LC-Forged-In-Fire-Portrait' },
  square: { width: 1000, height: 1000, scale: 1.08, zoom: 2.15, name: 'LC-Forged-In-Fire-Square' },
};
const SECONDS = 15;         // whole video
const HOLD = { at: 4.45, extra: 0.4 };   // everything stands still here for a moment, so the slogan can be read
const END_CARD = 12.9;      // when the closing card starts to appear
const END_FADE = 0.6;
const CTA = { first: 'Put your pin', second: 'on the map.', address: 'LiveCarnivore.org' };
const CREDIT = 'Map data © OpenStreetMap contributors, OpenMapTiles';     // the map's licence asks for this credit
const PINS_API = 'https://livecarnivore.org/api/carnivore';

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'promo-video-out' }, fps: { type: 'string', default: '60' },
    still: { type: 'string', multiple: true },            // save single pictures at these seconds instead of a video
    'no-pins': { type: 'boolean', default: false },       // clean globe without markers or member numbers
    network: { type: 'string' },                          // optional module that answers outside requests, for offline tests
  },
});
const shapes = positionals.length ? positionals : Object.keys(SHAPES);
for (const s of shapes) if (!SHAPES[s]) throw new Error(`Unknown shape "${s}". Use: ${Object.keys(SHAPES).join(', ')}`);
const fps = Number(opt.fps);
if (fps !== 30 && fps !== 60) throw new Error('--fps must be 30 or 60');
// The page's clock redraws every 16 ms, so each frame moves it by a whole number of redraws. Anything else makes movement judder.
// 32 ms shown for 33.3 ms plays the page 4% slower than live, which can't be seen.
const STEP = fps === 30 ? 32 : 16;

const here = fileURLToPath(new URL('.', import.meta.url));
const pub = resolve(here, '../../public');
const out = resolve(opt.out);
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function playwright() {
  const found = (m) => m.chromium ? m : m.default;
  for (const from of [join(process.cwd(), 'package.json'), import.meta.url]) {
    try { return found(await import(pathToFileURL(createRequire(from).resolve('playwright')).href)); } catch {}
  }
  throw new Error('Playwright is missing. Run: npm i --no-save playwright && npx playwright install chromium');
}

// Real pins only, and only what the globe draws: names, handles, dates and cities are dropped before the page sees them.
async function realPins() {
  if (opt['no-pins']) return [];
  const r = await fetch(PINS_API);
  if (!r.ok) throw new Error(`The live map answered ${r.status}. Try again, or use --no-pins for a clean globe.`);
  const { participants } = await r.json();
  if (!participants?.length) throw new Error('The live map returned no pins. Use --no-pins for a clean globe.');
  return participants.map((p, id) => ({ id, name: '', cc: p.cc, country: '', state: p.state, city: '', lat: p.lat, lng: p.lng, goal: '', joined: '', social: null }));
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
function serve(pins) {
  const server = http.createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (path.startsWith('/api/')) {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify(path === '/api/carnivore' && req.method === 'GET' ? { count: pins.length, participants: pins } : {}));
    }
    // The entrance is held back here and started by hand once the globe is ready, so loading never shows in the film.
    if (path === '/forged-intro.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(''); }
    const file = resolve(pub, '.' + path + (path.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(pub + sep) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

function encoder(file, { width, height, scale }) {
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
    '-vf', `scale=${Math.round(width * scale)}:${Math.round(height * scale)}:flags=lanczos+accurate_rnd+full_chroma_int:in_color_matrix=bt601:in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p,setsar=1`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-aq-mode', '3', '-profile:v', 'high', '-g', String(fps * 2),
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-an', '-map_metadata', '-1', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise((ok, no) => ff.on('error', no).on('close', (c) => (c ? no(new Error('ffmpeg stopped with code ' + c)) : ok())));
  closed.catch(() => {});
  return {
    async frame(jpeg) { if (!ff.stdin.write(jpeg)) await Promise.race([once(ff.stdin, 'drain'), closed]); },
    finish() { ff.stdin.end(); return closed; },
  };
}

async function film(browser, port, shape, mock) {
  const s = SHAPES[shape];
  const context = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.scale, locale: 'en-US', reducedMotion: 'no-preference' });
  if (mock) await mock(context);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.warn(`${shape}: page error: ${e.message}`));
  await page.clock.install();
  await page.goto(`http://127.0.0.1:${port}/?intro=1`, { waitUntil: 'load' });
  await page.clock.pauseAt(Date.now() + 1000);           // from here time moves only when this script says so
  await page.addStyleTag({ path: join(here, 'promo.css') });

  // Get everything ready behind the curtain: fonts, pins and the globe with all its labels.
  await page.evaluate(async ({ shape, zoom, cta, credit, clean }) => {
    if (!LC_INTRO.playing) throw new Error('The entrance did not start. Check LC_INTRO in public/index.html.');
    clearTimeout(LC_INTRO.timer); clearTimeout(LC_INTRO.late);   // these would end the entrance while the globe loads
    LC_INTRO.phone = false;                               // always the full-length version, also in portrait
    document.documentElement.dataset.film = shape;
    if (clean) document.documentElement.dataset.clean = '';
    const end = document.createElement('div'), b = document.createElement('b'), i = document.createElement('i'), a = document.createElement('span'), c = document.createElement('small');
    end.id = 'promo-end'; i.textContent = cta.second; b.append(cta.first, i); a.textContent = cta.address; c.textContent = credit; end.append(b, a, c);
    document.body.append(end);
    await document.fonts.ready;
    // The page keeps its globe to itself, so this keeps a handle on it as it is made, and sets the size for this shape.
    const Globe = maplibregl.Map;
    maplibregl.Map = class extends Globe { constructor(o) { super({ ...o, zoom }); window.__globe = this; }
      // The globe turns in one-second steps. 63 whole redraws instead of 62.5 keeps the turning perfectly even.
      easeTo(o, e) { return super.easeTo(o.duration === 1000 ? { ...o, duration: 1008 } : o, e); } };
    LC_INTRO.startMap();
  }, { shape, zoom: s.zoom, cta: CTA, credit: CREDIT, clean: opt['no-pins'] });
  const settled = () => page.evaluate(() => !!(window.__globe?.isStyleLoaded() && __globe.areTilesLoaded() && document.getElementById('globe').classList.contains('ready')));
  for (let i = 0, calm = 0; calm < 8; i++) {
    if (i === 600) throw new Error('The globe did not finish loading. Check the internet connection to the map service.');
    await page.clock.runFor(100); await sleep(50);
    calm = i > 25 && await settled() ? calm + 1 : 0;
  }
  // English place names only: the map library can't draw Arabic script correctly without an add-on, and small double names are hard to read.
  await page.evaluate(() => {
    for (const l of __globe.getStyle().layers) if (l.type === 'symbol' && l.source !== 'people' && l.layout?.['text-field'])
      __globe.setLayoutProperty(l.id, 'text-field', ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name:latin'], ['get', 'name']]);
  });
  for (let i = 0; i < 12 || !(await settled()); i++) { if (i === 400) throw new Error('The place names did not load.'); await page.clock.runFor(100); await sleep(50); }
  if (await page.evaluate(() => document.getElementById('globe').classList.contains('no-map'))) throw new Error('This browser could not draw the globe.');
  await page.addScriptTag({ path: join(pub, 'forged-intro.js') });
  // The logo is measured in short slices before the first frame.
  await page.waitForFunction(() => document.getElementById('lc-forge'), null, { polling: 50 });

  const stills = opt.still?.map(Number), total = SECONDS * fps;
  const video = stills ? null : encoder(join(out, s.name + '.mp4'), s);
  const wanted = stills && new Set(stills.map((t) => Math.round(t * fps)));
  const last = stills ? Math.max(...wanted) : total - 1;
  const began = Date.now();
  for (let n = 0, now = 0; n <= last; n++) {
    if (n / fps < HOLD.at || n / fps >= HOLD.at + HOLD.extra) { now += STEP; await page.clock.runFor(STEP); }
    // CSS movement has its own clock in the browser, so it is set by hand too.
    await page.evaluate(({ now, fade }) => {
      const seen = (window.__seen ??= new Map());
      for (const a of document.getAnimations()) { if (a.timeline !== document.timeline) continue; if (!seen.has(a)) { a.pause(); seen.set(a, now); } a.currentTime = now - seen.get(a); }
      const x = Math.min(1, Math.max(0, fade)); document.documentElement.style.setProperty('--card', x * x * (3 - 2 * x));
    }, { now, fade: (n / fps - END_CARD) / END_FADE });
    for (let i = 0; i < 100 && !(await page.evaluate(() => __globe.areTilesLoaded())); i++) await sleep(20);
    if (wanted && !wanted.has(n)) continue;
    const shot = await page.screenshot({ type: 'jpeg', quality: 98, ...(stills && { path: join(out, `${shape}-${(n / fps).toFixed(2)}s.jpg`) }) });
    if (video) await video.frame(shot);
    if (video && n % fps === 0) console.log(`${shape}: ${n / fps} of ${SECONDS} seconds (${Math.round((Date.now() - began) / 1000)} s so far)`);
  }
  if (video) await video.finish();
  await context.close();
  console.log(`${shape}: done, ${video ? join(out, s.name + '.mp4') : 'stills saved in ' + out}`);
}

const { chromium } = await playwright();
const pins = await realPins();
console.log(pins.length ? `${pins.length} real pins from the live map (positions only)` : 'Clean globe, no pins');
const mock = opt.network ? (await import(pathToFileURL(resolve(opt.network)).href)).default : null;
const server = await serve(pins);
// Software drawing gives the same picture on every computer.
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--hide-scrollbars', '--force-color-profile=srgb'] });
try { for (const s of shapes) await film(browser, server.address().port, s, mock); }
finally { await browser.close(); server.close(); }
