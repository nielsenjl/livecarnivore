// Builds the link preview images in the site's own colours and fonts: public/og.png, and public/og-giveaway.png (words and the photo of the prize box).
// Run from a folder with: npm i d3-geo world-atlas topojson-client playwright
//   node <repo>/tools/make-og.mjs            both
//   node <repo>/tools/make-og.mjs giveaway   only the giveaway one
// One pin only, in Utah (pin #1, the founder's), as on the first version. Never draw made-up members.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { join } from "node:path";

const require = createRequire(join(process.cwd(), "package.json"));
const load = (name) => import(pathToFileURL(require.resolve(name)).href);
const { geoOrthographic, geoPath, geoGraticule10 } = await load("d3-geo");
const { feature, mesh } = await load("topojson-client");
const { chromium } = require("playwright");

const pub = new URL("../public/", import.meta.url);
const font = (f) => `data:font/woff2;base64,${readFileSync(new URL("fonts/" + f, pub)).toString("base64")}`;
const logo = readFileSync(new URL("index.html", pub), "utf8").match(/<svg viewBox="60 228 996 660"[\s\S]*?<\/svg>/)[0];
const world = JSON.parse(readFileSync(require.resolve("world-atlas/countries-110m.json"), "utf8"));
const land = feature(world, world.objects.land);
const borders = mesh(world, world.objects.countries, (a, b) => a !== b);

const R = 268, cx = 905, cy = 322;
const proj = geoOrthographic().rotate([92, -26]).translate([cx, cy]).scale(R).clipAngle(90);
const path = geoPath(proj);
const dots = [[-111.85, 40.39]].map((p) => proj(p))
  .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="44" fill="url(#ember)"/><circle cx="${x}" cy="${y}" r="11" fill="#FFB56E" stroke="#FFE6C2" stroke-width="2"/>`).join("");

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:P;font-weight:400 900;src:url(${font("playfair-latin-normal.woff2")})}
@font-face{font-family:P;font-style:italic;font-weight:400 900;src:url(${font("playfair-latin-italic.woff2")})}
@font-face{font-family:I;font-weight:100 900;src:url(${font("inter-latin.woff2")})}
body{margin:0;width:1200px;height:630px;position:relative;overflow:hidden;color:#F5F1E8;font-family:I;background:radial-gradient(760px 560px at 78% 50%,#432414,transparent 72%),#090808}
svg.g{position:absolute;inset:0}
.b{position:absolute;left:64px;top:58px;display:flex;align-items:center;gap:16px;font-weight:800;font-size:30px}.b svg{width:70px;height:47px}
h1{position:absolute;left:62px;top:158px;margin:0;font:700 66px/1.08 P;letter-spacing:-.03em}h1 em{display:block;color:#FFAE67}
p{position:absolute;left:64px;top:396px;margin:0;font-size:28px;line-height:1.45;color:#D8C3AA}
a{position:absolute;left:64px;top:520px;padding:14px 26px;border-radius:7px;background:#FFAE67;color:#1E0E06;font-weight:700;font-size:26px}
</style><svg class="g" width="1200" height="630"><defs>
<radialGradient id="ember"><stop offset="0" stop-color="#E85D16" stop-opacity=".8"/><stop offset="1" stop-color="#E85D16" stop-opacity="0"/></radialGradient>
<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22"/></filter></defs>
<circle cx="${cx}" cy="${cy}" r="${R + 4}" fill="none" stroke="#E85D16" stroke-width="22" opacity=".7" filter="url(#blur)"/>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="#120E0C"/>
<path d="${path(geoGraticule10())}" fill="none" stroke="#C77B4C" stroke-opacity=".12"/>
<path d="${path(land)}" fill="#5C351F"/><path d="${path(borders)}" fill="none" stroke="#C77B4C" stroke-width=".8" stroke-opacity=".7"/>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#FFAE67" stroke-opacity=".7" stroke-width="1.5"/>${dots}</svg>
<div class="b">${logo}LIVE CARNIVORE™</div><h1>Join the worldwide<em>carnivore</em><em>community map.</em></h1>
<p>A free worldwide carnivore<br>community, open all year.</p><a>livecarnivore.org</a>`;

// The giveaway: keep the prize and the conditions the same as GIVEAWAY.prize and the Official Rules.
const giveaway = html.slice(0, html.indexOf("<h1>")) + `<style>h1{font-variant-numeric:lining-nums;top:134px;font-size:92px;line-height:1;text-transform:uppercase;letter-spacing:-.02em}
svg.g{opacity:.5}p.w{font-variant-numeric:lining-nums;top:352px;font:700 42px/1.15 P;color:#F5F1E8}p.d{top:418px;font-size:26px;line-height:1.3}.f{position:absolute;left:64px;top:528px;display:flex;gap:12px}
.f span{padding:11px 18px;border:1.5px solid #A8663F;border-radius:7px;background:#1A1310;font-weight:700;font-size:19px;letter-spacing:.07em;text-transform:uppercase}</style>
<h1>500 carnivores.<em style="font-style:normal">One winner.</em></h1><p class="w">Win a ThermoWorks RFX Starter Kit!</p>
<p class="d">Drawing if 500 people are on the map when entries close.<br>Open to residents of the 50 United States, 18 or older<br>(or the age of majority where you live, if higher).</p>
<div class="f"><span>Free to enter</span><span>No purchase necessary</span><span>Free U.S. shipping</span></div>
<div style="position:absolute;left:887px;top:98px;width:270px;height:434px;overflow:hidden;border-radius:6px;transform:rotate(4deg);box-shadow:6px 18px 36px #000c"><img src="data:image/webp;base64,${readFileSync(new URL("giveaway/rfx-box-800.webp", pub)).toString("base64")}" style="position:absolute;width:318px;left:-24px;top:-5px"></div>`;

const b = await chromium.launch();
const page = await b.newPage({ viewport: { width: 1200, height: 630 } });
for (const [name, body] of [["og.png", html], ["og-giveaway.png", giveaway]]) {
  if (process.argv[2] === "giveaway" && name === "og.png") continue;
  await page.setContent(body);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: fileURLToPath(new URL(name, pub)) });
}
await b.close();
