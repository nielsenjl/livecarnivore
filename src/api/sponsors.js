// Sponsors for World Carnivore Month, stored in Cloudflare D1 (binding name: DB), table cm_sponsors.
//
// GET /api/sponsors -> {sponsors:[{id,business,website,tier,blurb,logo,social:[urls]}]}  (approved sponsors only)
//
// Sponsors contact you by email. Once Jason approves one, add them in the Cloudflare dashboard:
// D1 > your database > Console
//   Add a sponsor:
//     INSERT INTO cm_sponsors (business, website, email, tier, blurb, logo, status, created)
//     VALUES ('Example Ranch', 'https://example.com', 'owner@example.com', 'partner',
//             'Grass-fed beef shipped from our ranch', 'https://example.com/logo.png', 'approved', datetime('now'));
//     tier is featured | partner | sponsor | supporter ; logo can be '' for none
//     (the page calls featured/partner "Partners"; sponsor = gives products or prizes, never money)
//   See everyone:      SELECT id,status,tier,business,website,email FROM cm_sponsors ORDER BY id DESC;
//   Change level:      UPDATE cm_sponsors SET tier='featured' WHERE id=1;
//   Take one down:     UPDATE cm_sponsors SET status='ended' WHERE id=1;
//   Order within a level (lower shows first): UPDATE cm_sponsors SET sort=1 WHERE id=1;
//   Social links (full https addresses with a space between; check each account is real first):
//     UPDATE cm_sponsors SET social='https://www.facebook.com/Example https://www.instagram.com/example/' WHERE id=1;
//     Shown for Facebook, Instagram, TikTok, YouTube and X. Anything else is ignored.
//   (Visit /api/sponsors once first so the table and its columns get created.)

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });

const TIERS = ["featured", "partner", "sponsor", "supporter"];
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);
const url = (v) => {
  let s = clean(v, 300);
  if (!s) return "";
  if (!/^https?:\/\//i.test(s)) s = "https://" + s;
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && u.hostname.includes(".") ? u.href : null;
  } catch (e) {
    return null;
  }
};

const SOCIAL_HOST = /^https:\/\/(www\.)?(facebook|instagram|tiktok|youtube|x)\.com\/[^\s"'<>]+$/i;
const socialLinks = (v) => String(v || "").split(/\s+/).filter((u) => SOCIAL_HOST.test(u));

async function schema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cm_sponsors (
      id INTEGER PRIMARY KEY AUTOINCREMENT, business TEXT NOT NULL, website TEXT NOT NULL, contact TEXT, email TEXT NOT NULL,
      tier TEXT NOT NULL, blurb TEXT, logo TEXT, message TEXT, status TEXT NOT NULL DEFAULT 'pending', sort INTEGER DEFAULT 100,
      created TEXT, updated TEXT)`),
    db.prepare("CREATE TABLE IF NOT EXISTS cm_rate (ip TEXT, ts INTEGER)"),
  ]);
  try { await db.prepare("ALTER TABLE cm_sponsors ADD COLUMN social TEXT").run(); } catch (e) {} // already there
}

async function ipHash(request) {
  const ip = request.headers.get("cf-connecting-ip") || "0";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("cm-sponsor-" + ip));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function onRequest({ request, env }) {
  if (!env.DB) return json({ error: "not configured", sponsors: [] }, 503);
  const db = env.DB;
  await schema(db);

  if (request.method === "GET") {
    const { results } = await db.prepare(
      `SELECT id,business,website,tier,blurb,logo,social FROM cm_sponsors WHERE status='approved'
       ORDER BY CASE tier WHEN 'featured' THEN 0 WHEN 'partner' THEN 1 WHEN 'sponsor' THEN 2 ELSE 3 END, sort, id`
    ).all();
    return json({ sponsors: results.map((s) => ({ ...s, social: socialLinks(s.social) })) });
  }

  return json({ error: "method not allowed" }, 405);
}
