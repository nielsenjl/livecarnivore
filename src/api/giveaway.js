// Giveaway entries for livecarnivore.org/giveaway/
// Stored in Cloudflare D1 (binding DB), table cm_giveaway. Nothing here is ever shown publicly.
//
// GET  /api/giveaway -> {id, open, status, starts, ends, prize, postUrl, account}   (no entries, no counts)
// POST /api/giveaway  JSON {email, x_handle, adult, rules, website, turnstile} -> {ok, message}
//      The answer is the same for a new entry and a repeat one, and doesn't say whether the email is on the map,
//      so it can't be used to look people up.
//
// To run a giveaway, fill in GIVEAWAY below (Jason supplies the prize, dates and the X post link) and push.
// On staging the Worker var GIVEAWAY_TEST = "1" keeps entries open whatever the dates say.
//
// Picking a winner (D1 > livecarnivore > Console). Only entries whose email is also a pin on the map count:
//   SELECT g.id, g.x_handle FROM cm_giveaway g JOIN cm_participants p ON p.email = g.email AND p.hidden = 0
//    WHERE g.giveaway = 'wcm-2027' ORDER BY RANDOM() LIMIT 1;
// Then check on X that this account reposted the post and tagged a friend in a reply. If not, run it again.
// Contact the winner on X, or email them (SELECT email FROM cm_giveaway WHERE id = 123;).
// Entries are deleted automatically 90 days after the giveaway ends (purgeGiveaway, run by the cron trigger).
import { human, ipHash, purgeRateLimit } from "./carnivore.js";

export const GIVEAWAY = {
  id: "wcm-2027",
  // Midnight to 11:59 PM Mountain Time (Utah), January 1 to 31, 2027. Stored in UTC.
  starts: "2027-01-01T07:00:00Z",
  ends: "2027-02-01T06:59:59Z",
  prize: "",     // e.g. "A Live Carnivore™ shirt and a $50 gift card". Empty = "Prize announced soon".
  postUrl: "",   // the X post to repost, e.g. "https://x.com/jthecarnivore/status/123". Empty = "Post coming soon".
  account: "jthecarnivore", // the X account the post comes from
};
const KEEP_DAYS = 90;

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

// X handles: 1 to 15 letters, numbers or underscores. Accepts "@name", "name" or a pasted profile link.
export function xHandle(v) {
  let h = String(v == null ? "" : v).trim();
  h = h.replace(/^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\//i, "").split(/[/?#]/)[0].replace(/^@/, "");
  return /^[A-Za-z0-9_]{1,15}$/.test(h) ? h : "";
}

export function status(g = GIVEAWAY, now = Date.now(), test = false) {
  if (test) return "open";
  if (now < Date.parse(g.starts)) return "soon";
  if (now > Date.parse(g.ends)) return "closed";
  return "open";
}

async function schema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS cm_giveaway (
    id INTEGER PRIMARY KEY AUTOINCREMENT, giveaway TEXT NOT NULL, email TEXT NOT NULL, x_handle TEXT NOT NULL,
    created TEXT, expires TEXT, UNIQUE (giveaway, email))`).run();
  await db.prepare("CREATE TABLE IF NOT EXISTS cm_rate (ip TEXT, ts INTEGER)").run();
}

// Run by the cron trigger: entries go 90 days after their giveaway ends.
export async function purgeGiveaway(db) {
  try { await db.prepare("DELETE FROM cm_giveaway WHERE expires < ?").bind(new Date().toISOString()).run(); } catch (e) {} // no table yet
}

function notify(env, ctx, content) {
  if (!env.DISCORD_WEBHOOK) return;
  const send = fetch(env.DISCORD_WEBHOOK, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
  }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(send);
}

export const ENTERED = "You're entered! Make sure you've also reposted the post on X and tagged a carnivore friend in a reply. Your entry only counts if this email is on the map.";

export async function onRequest({ request, env, ctx }) {
  const g = GIVEAWAY;
  const st = status(g, Date.now(), env.GIVEAWAY_TEST === "1");
  if (request.method === "GET")
    return json({ id: g.id, open: st === "open", status: st, starts: g.starts, ends: g.ends, prize: g.prize, postUrl: g.postUrl, account: g.account });
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!env.DB) return json({ error: "not configured" }, 503);

  let b;
  try { b = await request.json(); } catch (e) { return json({ error: "Bad request." }, 400); }
  if (b.website) return json({ ok: true, message: ENTERED }); // honeypot
  if (st !== "open") return json({ error: st === "soon" ? "The giveaway hasn't started yet." : "This giveaway has ended. Thanks for taking part!" }, 403);

  const email = clean(b.email, 120).toLowerCase();
  const x = xHandle(b.x_handle);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter the email you used to join the map." }, 400);
  if (!x) return json({ error: "Please enter your X handle, like @yourname." }, 400);
  if (b.adult !== true) return json({ error: "Please confirm you're 18 or older and live where the giveaway is open." }, 400);
  if (b.rules !== true) return json({ error: "Please tick the box to agree to the Official Rules." }, 400);
  if (!(await human(env, b.turnstile, request)))
    return json({ error: "We couldn't confirm you're human. Wait for the check above the button to finish, then try again." }, 403);

  const db = env.DB;
  await schema(db);
  const ip = await ipHash(request), now = Date.now();
  await purgeRateLimit(db);
  const rc = await db.prepare("SELECT COUNT(*) AS n FROM cm_rate WHERE ip = ?").bind(ip).first();
  if (rc && rc.n >= 5) return json({ error: "Too many entries from this connection. Try again in an hour." }, 429);
  await db.prepare("INSERT INTO cm_rate (ip, ts) VALUES (?, ?)").bind(ip, now).run();

  const expires = new Date(Date.parse(g.ends) + KEEP_DAYS * 864e5).toISOString();
  // One entry per email. A repeat entry changes nothing (so nobody can swap someone else's X handle).
  const r = await db.prepare("INSERT INTO cm_giveaway (giveaway, email, x_handle, created, expires) VALUES (?,?,?,?,?) ON CONFLICT (giveaway, email) DO NOTHING")
    .bind(g.id, email, x, new Date(now).toISOString(), expires).run();
  const added = r && (r.meta ? r.meta.changes : r.changes);
  if (added) notify(env, ctx, "🎁 **New giveaway entry.**");
  return json({ ok: true, message: ENTERED });
}
