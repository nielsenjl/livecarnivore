// World Carnivore Month sign-ups for livecarnivore.org
// Stored in Cloudflare D1 (binding name: DB), table cm_participants.
//
// GET  /api/carnivore -> {count, participants:[{id,name,cc,country,state,city,lat,lng,goal,joined,social}]}
//                        (email is never returned)
// POST /api/carnivore  JSON {name,email,cc,zip,showCity,state,city,lat,lng,goal,social_platform,social_handle,consent,website,turnstile}
//                       turnstile = Cloudflare Turnstile token, checked when the TURNSTILE_SECRET secret is set on the Worker
//                        -> {ok, participant} ; same email again updates that person's entry
//
// To remove someone: in the Cloudflare dashboard, D1 > your database > Console:
//   DELETE FROM cm_participants WHERE email = 'person@example.com';

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const GOALS = ["strict", "lion", "ketovore", "animal", "curious"];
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
  for (const col of ["social_platform TEXT", "social_handle TEXT", "show_city INTEGER NOT NULL DEFAULT 0"]) {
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

// OpenStreetMap files some territories under another country. A result for one of these must carry the
// parent's country code AND name the territory in its address. Keep this list identical to TERRITORIES in public/index.html.
const TERRITORIES = {
  PR: ["us", "Puerto Rico"], GU: ["us", "Guam"], VI: ["us", "Virgin Islands"], AS: ["us", "American Samoa"], MP: ["us", "Northern Mariana"],
  HK: ["cn", "Hong Kong"], MO: ["cn", "Maca[ou]"],
  GF: ["fr", "French Guiana"], GP: ["fr", "Guadeloupe"], MQ: ["fr", "Martinique"], RE: ["fr", "R[ée]union"], YT: ["fr", "Mayotte"],
  PM: ["fr", "Saint Pierre and Miquelon|Miquelon"], BL: ["fr", "Saint Barth"], MF: ["fr", "Saint Martin"], NC: ["fr", "New Caledonia"],
  PF: ["fr", "French Polynesia"], WF: ["fr", "Wallis"],
  AW: ["nl", "Aruba"], CW: ["nl", "Cura[cç]ao"], SX: ["nl", "Sint Maarten"], BQ: ["nl", "Bonaire|Saba|Sint Eustatius"],
};
// True when a lookup result lies in the country the person picked.
export function inCountry(g, cc) {
  if (!g || !g.cc) return false;
  const code = String(g.cc).toLowerCase();
  if (code === cc.toLowerCase()) return true;
  const t = TERRITORIES[cc];
  return !!t && code === t[0] && new RegExp(t[1], "i").test(g.label || "");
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
          cc: a.country_code || "", label: d[0].display_name || "" };
      }
    }
  } catch (e) {}
  return null;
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
// Staging sets TURNSTILE_HOSTNAMES = "any" because Cloudflare's test keys report the hostname "example.com".
// Ask Cloudflare whether the "are you human" token from the form is genuine (each token works once).
async function human(env, token, request) {
  if (!env.TURNSTILE_SECRET) return true; // not configured yet: don't block sign-ups
  if (!token || typeof token !== "string" || token.length > 2048) return false;
  const form = new FormData();
  form.append("secret", env.TURNSTILE_SECRET);
  form.append("response", token);
  const ip = request.headers.get("cf-connecting-ip");
  if (ip) form.append("remoteip", ip);
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const d = await r.json();
    const codes = d["error-codes"] || [];
    // If the problem is our own secret key (not the visitor), don't lock real people out. Log it so it gets fixed.
    if (codes.includes("invalid-input-secret") || codes.includes("missing-input-secret")) {
      console.error("Turnstile secret key is invalid: check TURNSTILE_SECRET on the Worker", codes);
      return true;
    }
    const anyHost = env.TURNSTILE_HOSTNAMES === "any";
    return d.success === true && (anyHost || !d.hostname || HOSTS.includes(d.hostname));
  } catch (e) {
    return false;
  }
}

async function ipHash(request) {
  const ip = request.headers.get("cf-connecting-ip") || "0";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cm-salt-" + ip));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Apply the same one-degree grid to legacy pins and new submissions.
const publicRow = (r) => ({
  id: r.id, name: r.name, cc: r.cc, country: r.country, state: r.state, city: r.show_city === 1 ? r.city : "",
  lat: Math.round(r.lat), lng: Math.round(r.lng), goal: r.goal, joined: r.created,
  social: r.social_platform && r.social_handle ? { platform: r.social_platform, handle: r.social_handle } : null,
});

export async function onRequest({ request, env }) {
  if (!env.DB) return json({ error: "not configured" }, 503);
  const db = env.DB;
  await schema(db);

  if (request.method === "GET") {
    const { results } = await db.prepare(
      "SELECT id,name,cc,country,state,city,show_city,lat,lng,goal,created,social_platform,social_handle FROM cm_participants ORDER BY id DESC LIMIT 20000"
    ).all();
    return json({ count: results.length, participants: results.map(publicRow) });
  }

  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);

  let b;
  try { b = await request.json(); } catch (e) { return json({ error: "Bad request." }, 400); }
  if (b.website) return json({ ok: true }); // honeypot: bots fill hidden fields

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

  if (!(await human(env, b.turnstile, request)))
    return json({ error: "We couldn't confirm you're human. Wait for the check above the button to finish, then try again." }, 403);

  // Rate limit: 5 sign-ups per hour per connection
  const ip = await ipHash(request);
  const now = Date.now();
  await db.prepare("DELETE FROM cm_rate WHERE ts < ?").bind(now - 3600e3).run();
  const rc = await db.prepare("SELECT COUNT(*) AS n FROM cm_rate WHERE ip = ?").bind(ip).first();
  if (rc && rc.n >= 5) return json({ error: "Too many sign-ups from this connection. Try again in an hour." }, 429);

  let geo = await geocode(cc, zip, clean(b.country, 60));
  if (!geo) {
    const lat = num(b.lat), lng = num(b.lng);
    if (isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) geo = { lat, lng, state: "", city: "" };
  }
  if (!geo) return json({ error: "We couldn't find that place. Check the postal code and country, or enter your town instead." }, 400);

  const state = clean(geo.state || b.state, 60);
  const city = clean(geo.city || b.city, 60);
  const country = clean(b.country, 60) || cc;
  const lat = Math.round(geo.lat * 1000) / 1000, lng = Math.round(geo.lng * 1000) / 1000;
  const ts = new Date().toISOString();

  const row = await db.prepare(
    `INSERT INTO cm_participants (email,name,cc,country,state,city,zip,lat,lng,goal,social_platform,social_handle,show_city,created,updated)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
     ON CONFLICT(email) DO UPDATE SET name=excluded.name, cc=excluded.cc, country=excluded.country, state=excluded.state,
       city=excluded.city, zip=excluded.zip, lat=excluded.lat, lng=excluded.lng, goal=excluded.goal,
       social_platform=excluded.social_platform, social_handle=excluded.social_handle, show_city=excluded.show_city, updated=excluded.updated
     RETURNING id,name,cc,country,state,city,show_city,lat,lng,goal,created,social_platform,social_handle`
  ).bind(email, name, cc, country, state, city, zip, lat, lng, goal, sp || null, sh || null, b.showCity === true ? 1 : 0, ts, ts).first();
  await db.prepare("INSERT INTO cm_rate (ip, ts) VALUES (?, ?)").bind(ip, now).run();

  return json({ ok: true, participant: publicRow(row) });
}
