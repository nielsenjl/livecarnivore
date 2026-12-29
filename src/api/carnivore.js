// World Carnivore Month sign-ups for livecarnivore.org
// Stored in Cloudflare D1 (binding name: DB), table cm_participants.
//
// GET  /api/carnivore -> {count, participants:[{id,name,cc,country,state,city,lat,lng,goal,joined,social}], giveaway:{goal,ends}}
//                        (email is never returned; giveaway is the current one's public target and end, for the homepage box)
// POST /api/carnivore  JSON {name,email,cc,zip,showCity,state,city,lat,lng,goal,social_platform,social_handle,consent,website,turnstile}
//                       turnstile = Cloudflare Turnstile token, always checked; needs the TURNSTILE_SECRET secret on the Worker
//                        -> {ok, participant, editCode}  (new sign-up: editCode is shown to the person once)
//                       Same email again changes that pin only with the right editCode in the body:
//                        -> {ok, participant, updated:true}, otherwise 403 {error, needCode:true}.
// POST /api/carnivore  JSON {action:"requestCode", email, turnstile} -> {ok, requested:true, message} (same answer for any email)
//                       With RESEND_API_KEY set, a new code is emailed to that address (see requestCode below).
//                       Only a SHA-256 hash of the code is stored (column edit_hash).
//
// In the Cloudflare dashboard, D1 > your database > Console:
//   Find a pin:      SELECT id, name, social_handle, email FROM cm_participants WHERE name LIKE '%word%';
//   Hide a pin:      UPDATE cm_participants SET hidden = 1 WHERE id = 123;   (off the map and list, not deleted)
//   Show it again:   UPDATE cm_participants SET hidden = 0 WHERE id = 123;
//   Remove someone:  DELETE FROM cm_participants WHERE email = 'person@example.com';

import { GIVEAWAY } from "./giveaway.js";

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const GOALS = ["strict", "lion", "ketovore", "animal", "already", "curious"];
const SOCIAL = ["instagram", "x", "facebook", "tiktok", "youtube", "threads"];
// Accepts "@name", "name" or a pasted profile link; keeps only the handle.
function handle(v) {
  let h = String(v == null ? "" : v).trim();
  if (!h) return "";
  h = h.replace(/^https?:\/\/[^/]+\/?/i, "").split(/[/?#]/)[0].replace(/^@/, "");
  return /^[A-Za-z0-9._-]{1,50}$/.test(h) ? h : null;
}
// Countries that api.zippopotam.us can resolve by postal code
const ZIPPO = new Set(("AD AR AS AT AU BD BE BG BR CA CH CZ DE DK DO ES FI FO FR GB GF GG GL GP GT GU GY HR HU IM IN IS IT JE JP LI LK LT LU MC MD MH MK MP MQ MX MY NL NO NZ PH PK PL PM PR PT RE RU SE SI SJ SK SM TH TR US VA VI YT ZA").split(" "));
const BLOCK = /(fuck|shit|cunt|nigg|fag|retard|whore|slut|nazi|hitler|porn|https?:|www\.)/i;

const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const num = (v) => (typeof v === "number" ? v : parseFloat(v));

async function schema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cm_participants (
      id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE NOT NULL, name TEXT, cc TEXT, country TEXT,
      state TEXT, city TEXT, zip TEXT, lat REAL, lng REAL, goal TEXT, created TEXT, updated TEXT)`),
    db.prepare("CREATE TABLE IF NOT EXISTS cm_rate (ip TEXT, ts INTEGER)"),
  ]);
  for (const col of ["social_platform TEXT", "social_handle TEXT", "show_city INTEGER NOT NULL DEFAULT 0", "edit_hash TEXT", "hidden INTEGER NOT NULL DEFAULT 0", "fine INTEGER NOT NULL DEFAULT 0"]) {
    try { await db.prepare("ALTER TABLE cm_participants ADD COLUMN " + col).run(); } catch (e) {} // already there
  }
}

function canadianArea(value) {
  const code = value.trim().toUpperCase();
  return /^[ABCEGHJ-NPRSTVXY]\d[ABCEGHJ-NPRSTV-Z](?:[\s-]*\d[ABCEGHJ-NPRSTV-Z]\d)?$/.test(code)
    ? code.slice(0, 3) : '';
}

// Argentina's full codes (C1001AAA) aren't in the lookup services; the 4-digit part is.
function lookupCode(cc, zip) {
  if (cc === "AR") { const m = zip.toUpperCase().match(/^[A-Z]?\s*(\d{4})\s*[A-Z]{0,3}$/); if (m) return m[1]; }
  return zip;
}

// OpenStreetMap files some territories under another country (Hong Kong under China, Puerto Rico under the US...).
// A result for one of these must carry the parent's country code AND the territory's ISO 3166-2 code, or the
// territory's exact name in an administrative field (state, region, country). Street and place names never count,
// so "Rue de la Réunion, Paris" is not Réunion. Keep this list identical to TERRITORIES in public/index.html.
const TERRITORIES = {
  PR: ["us", ["US-PR"], "Puerto Rico"], GU: ["us", ["US-GU"], "Guam"], VI: ["us", ["US-VI"], "United States Virgin Islands|U\\.?S\\.? Virgin Islands"],
  AS: ["us", ["US-AS"], "American Samoa"], MP: ["us", ["US-MP"], "Northern Mariana Islands"],
  HK: ["cn", ["CN-HK"], "Hong Kong"], MO: ["cn", ["CN-MO"], "Maca[ou]"],
  GF: ["fr", ["FR-GF", "FR-973"], "French Guiana"], GP: ["fr", ["FR-GP", "FR-971"], "Guadeloupe"], MQ: ["fr", ["FR-MQ", "FR-972"], "Martinique"],
  RE: ["fr", ["FR-RE", "FR-974"], "R[ée]union"], YT: ["fr", ["FR-YT", "FR-976"], "Mayotte"], PM: ["fr", ["FR-PM"], "Saint Pierre and Miquelon"],
  BL: ["fr", ["FR-BL"], "Saint Barth[ée]lemy"], MF: ["fr", ["FR-MF"], "Saint Martin"], NC: ["fr", ["FR-NC"], "New Caledonia"],
  PF: ["fr", ["FR-PF"], "French Polynesia"], WF: ["fr", ["FR-WF"], "Wallis and Futuna"],
  AW: ["nl", ["NL-AW"], "Aruba"], CW: ["nl", ["NL-CW"], "Cura[cç]ao"], SX: ["nl", ["NL-SX"], "Sint Maarten"],
  BQ: ["nl", ["NL-BQ1", "NL-BQ2", "NL-BQ3", "BQ-BO", "BQ-SA", "BQ-SE"], "Bonaire|Saba|Sint Eustatius|Caribbean Netherlands"],
};
// True when a lookup result lies in the country the person picked.
export function inCountry(g, cc) {
  if (!g || !g.cc) return false;
  const code = String(g.cc).toLowerCase();
  if (code === cc.toLowerCase()) return true;
  const t = TERRITORIES[cc];
  if (!t || code !== t[0]) return false;
  const name = new RegExp("^(?:" + t[2] + ")$", "i");
  return (g.iso || []).some((v) => t[1].includes(v)) || (g.admin || []).some((v) => name.test(v));
}
// The parts of a Nominatim address the check above may use.
function where(a) {
  return {
    iso: Object.keys(a).filter((k) => k.startsWith("ISO3166-2")).map((k) => a[k]),
    admin: [a.state, a.region, a.country, a.archipelago, a.territory, a.province].filter(Boolean),
  };
}

// Scrambled IPs used for the sign-up rate limit are kept for one hour. This runs on every sign-up and from the
// scheduled job in src/worker.js (every 15 minutes), so none is kept longer than 75 minutes.
export async function purgeRateLimit(db) {
  try { await db.prepare("DELETE FROM cm_rate WHERE ts < ?").bind(Date.now() - 3600e3).run(); } catch (e) {} // table not created yet
}

// Pins are kept for 24 months after the sign-up or the person's last own update, whichever is later (Jason, 2026-12-27).
// Only a sign-up or an update with the edit code sets `updated`. Visits, code requests and hiding a pin don't, so they never extend it.
export const KEEP_MONTHS = 24;
export function retentionCutoff(now = Date.now()) {
  const d = new Date(now), day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - KEEP_MONTHS);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); // February 29
  return d.toISOString();
}
// Run by the cron trigger. Rows without any date are left alone, for a person to look at.
export async function purgeExpired(db, now = Date.now()) {
  try {
    const r = await db.prepare("DELETE FROM cm_participants WHERE COALESCE(NULLIF(updated, ''), NULLIF(created, '')) < ?").bind(retentionCutoff(now)).run();
    const n = r && (r.meta ? r.meta.changes : r.changes);
    if (n) console.log(`Retention: deleted ${n} pin(s) older than ${KEEP_MONTHS} months`);
    return Number(n) || 0;
  } catch (e) {
    if (!/no such table/i.test(String(e && e.message))) console.error("Retention cleanup failed", e && e.message);
    return 0;
  }
}

async function nominatim(params) {
  try {
    const r = await fetch("https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&" + params,
      { headers: { "user-agent": "livecarnivore.org sign-up", "accept-language": "en" } });
    if (r.ok) {
      const d = await r.json();
      if (d[0]) {
        const a = d[0].address || {};
        return { lat: +d[0].lat, lng: +d[0].lon, state: a.state || a.region || a.county || "", city: a.city || a.town || a.village || a.suburb || "",
          cc: a.country_code || "", ...where(a) };
      }
    }
  } catch (e) {}
  return null;
}

// Which country a point is in, for coordinates the browser looked up. One request, only on the fallback path.
// Returns null when OpenStreetMap can't be reached, so an outage doesn't block sign-ups.
async function countryAt(lat, lng) {
  try {
    const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&zoom=5&addressdetails=1&lat=${lat}&lon=${lng}`,
      { headers: { "user-agent": "livecarnivore.org sign-up", "accept-language": "en" } });
    if (!r.ok) return null;
    const d = await r.json();
    if (!d || !d.address) return d && d.error ? { cc: "", iso: [], admin: [] } : null; // open sea: no country
    return { cc: d.address.country_code || "", ...where(d.address) };
  } catch (e) {
    return null;
  }
}

// Postal code first; then, for places without postal codes, the town typed in the same box.
// Territories (Hong Kong, Puerto Rico...) sit under another country in OpenStreetMap, so the last try adds the country's name.
async function geocode(cc, zip, countryName) {
  const code = lookupCode(cc, zip);
  if (ZIPPO.has(cc)) {
    try {
      const r = await fetch(`https://api.zippopotam.us/${cc.toLowerCase()}/${encodeURIComponent(cc === "GB" ? code.toUpperCase().split(" ")[0] : code)}`);
      if (r.ok) {
        const d = await r.json();
        const p = d.places && d.places[0];
        if (p) return { lat: +p.latitude, lng: +p.longitude, state: p.state || "", city: p["place name"] || "" };
      }
    } catch (e) {}
  }
  const c = cc.toLowerCase();
  // Every OpenStreetMap answer must lie in the chosen country (or be the chosen territory).
  const pick = (g) => (inCountry(g, cc) ? g : null);
  const town = cc !== "CA" && /\p{L}/u.test(zip);
  return pick(await nominatim(`postalcode=${encodeURIComponent(code)}&countrycodes=${c}`))
    || (town && pick(await nominatim(`q=${encodeURIComponent(zip)}&countrycodes=${c}`)))
    || (town && countryName && pick(await nominatim(`q=${encodeURIComponent(zip + ", " + countryName)}`)))
    || null;
}

const HOSTS = ["livecarnivore.org", "www.livecarnivore.org"];
// Staging sets TURNSTILE_HOSTNAMES = "any" because Cloudflare's test keys report a dummy hostname and action.
// Ask Cloudflare whether the "are you human" token from the form is genuine (each token works once).
// action = the name the form's widget was rendered with, so a token from one form can't be used on another.
// Anything unexpected, including a missing or wrong TURNSTILE_SECRET, refuses the submission (and is logged).
export async function human(env, token, request, action) {
  if (!env.TURNSTILE_SECRET) {
    console.error("TURNSTILE_SECRET is not set on the Worker: all form submissions are being refused");
    return false;
  }
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  const form = new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token });
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) form.set("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST", body: form, signal: AbortSignal.timeout(10000),
    });
    const d = await r.json();
    const codes = d["error-codes"] || [];
    if (codes.includes("invalid-input-secret") || codes.includes("missing-input-secret"))
      console.error("Turnstile secret key is invalid: check TURNSTILE_SECRET on the Worker", codes);
    if (!r.ok || d.success !== true) return false;
    return env.TURNSTILE_HOSTNAMES === "any" || (HOSTS.includes(d.hostname) && d.action === action);
  } catch (e) {
    console.error("Turnstile check failed", e && e.name);
    return false;
  }
}

// Edit codes: 8 characters from an alphabet without look-alikes (no 0/O, 1/I/L), shown as XXXX-XXXX.
const CODE_ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export function newEditCode() {
  // Rejection sampling: only bytes below 248 (= 31 * 8) are used, so every letter is equally likely.
  const limit = 256 - (256 % CODE_ABC.length);
  let c = "";
  while (c.length < 8) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) {
      if (b < limit && c.length < 8) c += CODE_ABC[b % CODE_ABC.length];
    }
  }
  return c.slice(0, 4) + "-" + c.slice(4);
}
const normCode = (v) => String(v == null ? "" : v).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16);
export async function editHash(email, code) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cm-edit:" + email + ":" + normCode(code)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function ipHash(request) {
  const ip = request.headers.get("cf-connecting-ip") || "0";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cm-salt-" + ip));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Public pins are snapped to a grid; the exact point is never sent out. Pins saved through a form that says
// "within about 5 miles" (fine = 1) use a 0.1-degree grid: never more than 5 mi / 8 km from the looked-up point.
// Everyone else signed up to a broad area and stays on the half-degree grid (up to about 25 mi / 40 km)
// until they save their pin again (Jason, 2026-12-28).
const half = (v) => Math.round(v * 2) / 2;
const tenth = (v) => Math.round(v * 10) / 10;
const publicRow = (r) => ({
  id: r.id, name: r.name, cc: r.cc, country: r.country, state: r.state, city: r.show_city === 1 ? r.city : "",
  // Only the date is public (YYYY-MM-DD, UTC); the full timestamp stays private.
  lat: (r.fine === 1 ? tenth : half)(r.lat), lng: (r.fine === 1 ? tenth : half)(r.lng), goal: r.goal, joined: String(r.created || "").slice(0, 10),
  social: r.social_platform && r.social_handle ? { platform: r.social_platform, handle: r.social_handle } : null,
});

// Discord alerts (Worker secret DISCORD_WEBHOOK; unset = no alerts). Sent in the background, so a Discord
// outage never slows or breaks a sign-up. Alerts carry only what the public map shows, or a pin number. Never an email.
const PLATFORM_LABEL = { instagram: "Instagram", x: "X", facebook: "Facebook", tiktok: "TikTok", youtube: "YouTube", threads: "Threads" };
const GOAL_LABEL = { strict: "Strict carnivore", lion: "Lion diet", ketovore: "Ketovore", animal: "Animal-based", already: "Already carnivore", curious: "Just curious" };
const md = (v) => String(v == null ? "" : v).replace(/[\\*_~`|>#\[\]()@<:]/g, "\\$&").slice(0, 80);
export function alertText(kind, p) {
  if (kind === "code" || kind === "request") {
    return `${kind === "request" ? "🔁 **New edit code requested**" : "🔑 **Edit code needed**"} for pin #${p.id} (${p.reason}).\n` +
      `Find the address in D1: \`SELECT email FROM cm_participants WHERE id = ${Number(p.id)};\` Only send a code TO that address.`;
  }
  if (kind === "removed") return `🗑️ **Pin removed by its owner:** #${Number(p.id)}.`;
  const r = publicRow(p);
  const where = [r.city, r.state].filter(Boolean).join(", ");
  const social = r.social ? ` · @${md(r.social.handle)} on ${PLATFORM_LABEL[r.social.platform] || md(r.social.platform)}` : "";
  return `${kind === "update" ? "✏️ **Pin updated:**" : "🥩 **New pin:**"} ${md(r.name)} · ${md([where, r.country].filter(Boolean).join(", "))}` +
    ` · ${GOAL_LABEL[r.goal] || r.goal}${social}`;
}
function notify(env, ctx, content) {
  if (!env.DISCORD_WEBHOOK) return;
  const send = fetch(env.DISCORD_WEBHOOK, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
  }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(send);
}

// "Request a new code" button. With the RESEND_API_KEY secret set, the Worker makes a new code and emails it
// (via Resend, from contact@livecarnivore.org) to the address already on that pin, and only then replaces the
// old code. Without the key, or if Resend fails, it falls back to the Discord alert so Jason can send one by hand.
// The answer is the same whether or not the email is on the map, and the email is sent in the background,
// so neither the reply nor its timing can be used to look people up. At most 3 code emails per address per hour.
const REQUESTED = "Request sent. If that email is on the map, a new code is on its way from contact@livecarnivore.org. It usually arrives within a few minutes. Check your spam folder too.";
const FROM = "Live Carnivore <contact@livecarnivore.org>";
export function codeEmail(code) {
  const text = `Here is your new Live Carnivore edit code:\n\n    ${code}\n\n` +
    `To change your pin, go to https://livecarnivore.org/#join, sign up again with this email address, ` +
    `and type the code in the Edit code box. Your old code no longer works.\n\n` +
    `If you didn't ask for this, you can ignore this email. Your pin hasn't changed, and only someone with access ` +
    `to this inbox can use the code.\n\nLive Carnivore\nhttps://livecarnivore.org`;
  return { subject: "Your Live Carnivore edit code", text };
}
async function sendCode(db, env, ctx, id, email) {
  const code = newEditCode();
  const { subject, text } = codeEmail(code);
  let ok = false, why = "no answer";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      // Resend refuses requests without a User-Agent (403), and Workers fetch sends none by default.
      headers: { authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json", "user-agent": "livecarnivore.org/1.0" },
      body: JSON.stringify({ from: FROM, to: [email], reply_to: "contact@livecarnivore.org", subject, text }),
    });
    ok = r.ok; why = "HTTP " + r.status;
  } catch (e) {}
  if (ok) {
    await db.prepare("UPDATE cm_participants SET edit_hash = ? WHERE id = ?").bind(await editHash(email, code), id).run();
    notify(env, ctx, `📧 **New edit code emailed** for pin #${id}.`);
  } else {
    notify(env, ctx, alertText("request", { id, reason: `asked for a new code; the automatic email failed, ${why}` }));
  }
}
async function requestCode(db, env, ctx, request, b) {
  const email = clean(b.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter a valid email." }, 400);
  if (!(await human(env, b.turnstile, request, "signup")))
    return json({ error: "We couldn't confirm you're human. Wait for the check above the button to finish, then try again." }, 403);
  const ip = await ipHash(request);
  await purgeRateLimit(db);
  const rc = await db.prepare("SELECT COUNT(*) AS n FROM cm_rate WHERE ip = ?").bind(ip).first();
  if (rc && rc.n >= 5) return json({ error: "Too many requests from this connection. Try again in an hour." }, 429);
  const now = Date.now();
  await db.prepare("INSERT INTO cm_rate (ip, ts) VALUES (?, ?)").bind(ip, now).run();
  const row = await db.prepare("SELECT id, hidden FROM cm_participants WHERE email = ?").bind(email).first();
  if (row && !row.hidden) {
    if (!env.RESEND_API_KEY) {
      notify(env, ctx, alertText("request", { id: row.id, reason: "asked for a new code" }));
    } else {
      // Per-address limit, kept in the same one-hour table under a scrambled key (never the email itself).
      const key = "mail:" + (await editHash(email, "")).slice(0, 24);
      const mc = await db.prepare("SELECT COUNT(*) AS n FROM cm_rate WHERE ip = ?").bind(key).first();
      if (!mc || mc.n < 3) {
        await db.prepare("INSERT INTO cm_rate (ip, ts) VALUES (?, ?)").bind(key, now).run();
        const job = sendCode(db, env, ctx, row.id, email).catch(() => {});
        if (ctx && ctx.waitUntil) ctx.waitUntil(job); else await job;
      }
    }
  }
  return json({ ok: true, requested: true, message: REQUESTED });
}

// Owner actions, proved with the same email and edit code as a change:
//   {action:"load"}   -> the details saved for the form, so changing one field keeps the rest
//   {action:"delete"} -> removes the pin
// One answer for an unknown email and a wrong code, and wrong tries count toward the hourly limit.
// Hidden pins can't be loaded or deleted here, so hiding can't be undone by deleting and signing up again.
async function ownPin(db, env, ctx, request, b) {
  const email = clean(b.email, 120).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter a valid email." }, 400);
  if (!(await human(env, b.turnstile, request, "signup")))
    return json({ error: "We couldn't confirm you're human. Wait for the check above the button to finish, then try again." }, 403);
  const ip = await ipHash(request);
  await purgeRateLimit(db);
  const rc = await db.prepare("SELECT COUNT(*) AS n FROM cm_rate WHERE ip = ?").bind(ip).first();
  if (rc && rc.n >= 5) return json({ error: "Too many requests from this connection. Try again in an hour." }, 429);
  const row = await db.prepare("SELECT id, edit_hash, hidden, name, cc, zip, goal, social_platform, social_handle, show_city FROM cm_participants WHERE email = ?").bind(email).first();
  if (!row || !row.edit_hash || !normCode(b.editCode) || (await editHash(email, b.editCode)) !== row.edit_hash) {
    await db.prepare("INSERT INTO cm_rate (ip, ts) VALUES (?, ?)").bind(ip, Date.now()).run();
    return json({ error: "That email and edit code don't match. Check both, or press “Request a new code”." }, 403);
  }
  if (row.hidden) return json({ error: "This pin can't be changed here. Email contact@livecarnivore.org." }, 403);
  if (b.action === "delete") {
    await db.prepare("DELETE FROM cm_participants WHERE id = ?").bind(row.id).run();
    notify(env, ctx, alertText("removed", { id: row.id }));
    return json({ ok: true, deleted: true, id: row.id });
  }
  return json({ ok: true, details: { name: row.name, cc: row.cc, zip: row.zip, goal: row.goal,
    social_platform: row.social_platform || "", social_handle: row.social_handle || "", showCity: row.show_city === 1 } });
}

export async function onRequest({ request, env, ctx }) {
  if (!env.DB) return json({ error: "not configured" }, 503);
  const db = env.DB;
  await schema(db);

  if (request.method === "GET") {
    const { results } = await db.prepare(
      "SELECT id,name,cc,country,state,city,show_city,fine,lat,lng,goal,created,social_platform,social_handle FROM cm_participants WHERE hidden = 0 ORDER BY id DESC LIMIT 20000"
    ).all();
    return json({ count: results.length, participants: results.map(publicRow), giveaway: { goal: GIVEAWAY.goal, ends: GIVEAWAY.ends } });
  }

  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);

  let b;
  try { b = await request.json(); } catch (e) { return json({ error: "Bad request." }, 400); }
  if (b.website) return json({ ok: true }); // honeypot: bots fill hidden fields
  if (b.action === "requestCode") return requestCode(db, env, ctx, request, b);
  if (b.action === "load" || b.action === "delete") return ownPin(db, env, ctx, request, b);

  const email = clean(b.email, 120).toLowerCase();
  const cc = clean(b.cc, 2).toUpperCase();
  const zip = cc === "CA" ? canadianArea(String(b.zip ?? "")) : clean(b.zip, 60);
  if (cc === "CA" && !zip) return json({ error: "Enter a Canadian postal code or its first three characters." }, 400);
  let name = clean(b.name, 40);
  const goal = GOALS.includes(b.goal) ? b.goal : "strict";

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter a valid email." }, 400);
  if (!/^[A-Z]{2}$/.test(cc)) return json({ error: "Please choose your country." }, 400);
  if (!zip) return json({ error: "Please enter your ZIP or postal code, or your town if you don't have one." }, 400);
  if (b.consent !== true) return json({ error: "Please tick the box to show your pin on the map." }, 400);
  if (BLOCK.test(name)) return json({ error: "Please choose a different display name." }, 400);
  if (!name) name = "Anonymous carnivore";
  let sp = SOCIAL.includes(b.social_platform) ? b.social_platform : "";
  let sh = sp ? handle(b.social_handle) : "";
  if (sh === null) return json({ error: "That social handle doesn't look right. Enter just the name, like @yourname." }, 400);
  if (sh && BLOCK.test(sh)) return json({ error: "Please use a different social handle." }, 400);
  if (!sh) sp = "";

  if (!(await human(env, b.turnstile, request, "signup")))
    return json({ error: "We couldn't confirm you're human. Wait for the check above the button to finish, then try again." }, 403);

  // Rate limit: 5 sign-ups per hour per connection
  const ip = await ipHash(request);
  const now = Date.now();
  await purgeRateLimit(db);
  const rc = await db.prepare("SELECT COUNT(*) AS n FROM cm_rate WHERE ip = ?").bind(ip).first();
  if (rc && rc.n >= 5) return json({ error: "Too many sign-ups from this connection. Try again in an hour." }, 429);

  // An email that's already on the map can only be changed with its edit code.
  const existing = await db.prepare("SELECT id, edit_hash, hidden FROM cm_participants WHERE email = ?").bind(email).first();
  let editCode = "";
  if (existing) {
    const ok = existing.edit_hash && normCode(b.editCode) && (await editHash(email, b.editCode)) === existing.edit_hash;
    if (!ok) {
      await db.prepare("INSERT INTO cm_rate (ip, ts) VALUES (?, ?)").bind(ip, now).run(); // wrong guesses count toward the limit
      notify(env, ctx, alertText("code", { id: existing.id, reason: !existing.edit_hash ? "signed up before edit codes" : normCode(b.editCode) ? "wrong code entered" : "no code entered" }));
      return json({ needCode: true, error: "This email is already on the map. To change your pin, type your edit code in the Edit code box, then press the button again. No code? Press “Request a new code” under that box." }, 403);
    }
  } else {
    editCode = newEditCode();
  }

  let geo = await geocode(cc, zip, clean(b.country, 60));
  if (!geo) {
    const lat = num(b.lat), lng = num(b.lng);
    if (isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
      // The browser's lookup applies the same country check; confirm it here when OpenStreetMap answers.
      const at = await countryAt(lat, lng);
      if (!at || inCountry(at, cc)) geo = { lat, lng, state: "", city: "" };
    }
  }
  if (!geo) return json({ error: "We couldn't find that place. Check the postal code and country, or enter your town instead." }, 400);

  const state = clean(geo.state || b.state, 60);
  const city = clean(geo.city || b.city, 60);
  const country = clean(b.country, 60) || cc;
  const lat = Math.round(geo.lat * 1000) / 1000, lng = Math.round(geo.lng * 1000) / 1000;
  const ts = new Date().toISOString();

  const row = await db.prepare(
    `INSERT INTO cm_participants (email,name,cc,country,state,city,zip,lat,lng,goal,social_platform,social_handle,show_city,created,updated,edit_hash,fine)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(email) DO UPDATE SET name=excluded.name, cc=excluded.cc, country=excluded.country, state=excluded.state,
       city=excluded.city, zip=excluded.zip, lat=excluded.lat, lng=excluded.lng, goal=excluded.goal,
       social_platform=excluded.social_platform, social_handle=excluded.social_handle, show_city=excluded.show_city, updated=excluded.updated, fine=excluded.fine
     RETURNING id,name,cc,country,state,city,show_city,fine,lat,lng,goal,created,social_platform,social_handle,hidden`
  ).bind(email, name, cc, country, state, city, zip, lat, lng, goal, sp || null, sh || null, b.showCity === true ? 1 : 0, ts, ts,
    editCode ? await editHash(email, editCode) : null, b.area === "near" ? 1 : 0).first();
  await db.prepare("INSERT INTO cm_rate (ip, ts) VALUES (?, ?)").bind(ip, now).run();

  if (row.hidden) return json({ ok: true }); // hidden pins stay off the page (and out of alerts)
  notify(env, ctx, alertText(existing ? "update" : "new", row));
  return existing ? json({ ok: true, participant: publicRow(row), updated: true })
                  : json({ ok: true, participant: publicRow(row), editCode });
}
