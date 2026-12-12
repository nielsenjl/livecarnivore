// Builds public/og.png (the link preview image). Run from a folder with: npm i d3-geo world-atlas topojson-client @resvg/resvg-js
// plus Big Shoulders Display (800, 900) and Source Serif 4 (400, 600) converted to TTF in ./fonts.
import { geoOrthographic, geoPath, geoGraticule10 } from "d3-geo";
import { feature, mesh } from "topojson-client";
import { Resvg } from "@resvg/resvg-js";
import { readFileSync, writeFileSync } from "node:fs";

const world = JSON.parse(readFileSync("node_modules/world-atlas/countries-110m.json", "utf8"));
const land = feature(world, world.objects.land);
const borders = mesh(world, world.objects.countries, (a, b) => a !== b);

const W = 1200, H = 630;
const C = { paper: "#E6D5BC", deep: "#D4BC98", fat: "#F3E9DC", ink: "#2A1D17", soft: "#5A4636", blood: "#7A1F1A", water: "#B9A58A", twine: "#9C7B5B" };

// Globe on the right, centred on North America so Utah's pin is front and centre
const R = 285, cx = 968, cy = 322;
const proj = geoOrthographic().rotate([100, -28]).translate([cx, cy]).scale(R).clipAngle(90);
const path = geoPath(proj);
const pin = proj([-111.85, 40.39]); // Lehi, Utah: pin #1

// subtle paper speckle
let dots = "";
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 900; i++) dots += `<circle cx="${(rnd() * W).toFixed(1)}" cy="${(rnd() * H).toFixed(1)}" r="${(0.6 + rnd()).toFixed(2)}" fill="${rnd() > 0.5 ? C.blood : C.ink}" opacity="0.06"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <radialGradient id="shade" cx="38%" cy="32%" r="75%">
    <stop offset="0" stop-color="#ffffff" stop-opacity="0.28"/>
    <stop offset="0.55" stop-color="#ffffff" stop-opacity="0"/>
    <stop offset="1" stop-color="#2A1D17" stop-opacity="0.28"/>
  </radialGradient>
  <clipPath id="disc"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
</defs>
<rect width="${W}" height="${H}" fill="${C.paper}"/>
${dots}
<!-- globe -->
<circle cx="${cx + 6}" cy="${cy + 14}" r="${R}" fill="${C.ink}" opacity="0.18"/>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="${C.water}"/>
<g clip-path="url(#disc)">
  <path d="${path(geoGraticule10())}" fill="none" stroke="${C.fat}" stroke-opacity="0.25" stroke-width="1"/>
  <path d="${path(land)}" fill="${C.fat}"/>
  <path d="${path(borders)}" fill="none" stroke="${C.twine}" stroke-width="0.9" stroke-opacity="0.7"/>
  <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#shade)"/>
</g>
<circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="${C.ink}" stroke-width="3"/>
<!-- pin #1 -->
<circle cx="${pin[0]}" cy="${pin[1]}" r="26" fill="${C.blood}" opacity="0.18"/>
<circle cx="${pin[0]}" cy="${pin[1]}" r="13" fill="${C.blood}" stroke="${C.fat}" stroke-width="4"/>
<!-- text -->
<g font-family="Big Shoulders Display Thin Black">
  <text x="64" y="100" font-size="38" font-family="Big Shoulders Display Thin ExtraBold" fill="${C.ink}">World Carnivore Month</text>
  <text x="60" y="258" font-size="158" fill="${C.ink}">31 days.</text>
  <text x="60" y="396" font-size="158" fill="${C.blood}">Just meat.</text>
</g>
<text x="64" y="462" font-family="Source Serif 4" font-size="32" fill="${C.soft}">Put your pin on the world map.</text>
<text x="64" y="504" font-family="Source Serif 4" font-size="32" fill="${C.soft}">January 1–31, 2027.</text>
<rect x="64" y="540" width="322" height="58" rx="29" fill="${C.blood}"/>
<text x="225" y="580" text-anchor="middle" font-family="Big Shoulders Display Thin ExtraBold" font-size="34" fill="${C.fat}">livecarnivore.org</text>
</svg>`;

writeFileSync("og.svg", svg);
const r = new Resvg(svg, {
  font: { fontFiles: ["fonts/BSD900.ttf", "fonts/BSD800.ttf", "fonts/SS400.ttf", "fonts/SS600.ttf"], loadSystemFonts: false, defaultFontFamily: "Source Serif 4" },
  fitTo: { mode: "width", value: W },
});
const png = r.render().asPng();
writeFileSync("og.png", png);
console.log("og.png", png.length, "bytes; pin at", pin.map((v) => v.toFixed(0)).join(","));
