// Giveaway entries for livecarnivore.org/giveaway/
// Stored in Cloudflare D1 (binding DB), table cm_giveaway. Nothing here is ever shown publicly.
//
// GET  /api/giveaway -> {id, open, status, starts, ends, prize, post:{platform, account, url}, platforms:[...], goal, count}
//      goal = people needed on the map for the giveaway to happen; count = people on the map now (the same public
//      number the homepage shows). No entries and no entry counts are ever returned.
// POST /api/giveaway  JSON {email, platform, handle, post_url, adult, rules, website, turnstile} -> {ok, message}
//      X: repost Jason's giveaway post (post_url not needed). Other platforms: the entrant makes their own public post
//      sharing livecarnivore.org/giveaway and tagging a friend, and gives its link (post_url), so Jason can check it.
//      The answer is the same for a new entry and a repeat one, and doesn't say whether the email is on the map,
//      so it can't be used to look people up.
//
// To run a giveaway, fill in GIVEAWAY below (Jason supplies the prize, dates and his X post link) and push.
// Entrants pick the platform they shared on; only platforms listed in GIVEAWAY.platforms can be picked.
// On staging the Worker var GIVEAWAY_TEST = "1" keeps entries open whatever the dates say.
//
// Picking a winner (D1 > livecarnivore > Console). Only entries whose email is also a pin on the map count:
//   SELECT g.id, g.platform, g.handle, g.post_url FROM cm_giveaway_entries g JOIN cm_participants p ON p.email = g.email AND p.hidden = 0
//    WHERE g.giveaway = 'wcm-2027' ORDER BY RANDOM() LIMIT 1;
// Then check: on X, that this account reposted the post and tagged a friend in a reply; elsewhere, open post_url and check
// it's their public post sharing the giveaway with a friend tagged.
// If not, run it again. Contact the winner there, or email them (SELECT email FROM cm_giveaway_entries WHERE id = 123;).
// Entries are deleted automatically 90 days after the giveaway ends (purgeGiveaway, run by the cron trigger).
import { human, ipHash, purgeRateLimit } from "./carnivore.js";

export const GIVEAWAY = {
  id: "wcm-2027",
  // Midnight to 11:59 PM Mountain Time (Utah), January 1 to 31, 2027. Stored in UTC.
  starts: "2027-01-01T07:00:00Z",
  ends: "2027-02-01T06:59:59Z",
  prize: "",     // e.g. "A Live Carnivore™ shirt and a $50 gift card". Empty = "Prize announced soon".
  // Jason's giveaway post on X, e.g. https://x.com/jthecarnivore/status/123. url empty = "post coming soon".
  post: { platform: "x", account: "jthecarnivore", url: "" },
  // Where people can enter from. X = repost the post above; the rest = share the giveaway in their own post.
  platforms: ["x", "instagram", "facebook", "threads", "tiktok"],
  // The giveaway only happens if the map has at least this many people when entries close (Jason, 2026-12-18).
  goal: 500,
  // false = the page shows "How to enter: coming soon" and no entries are accepted (Jason, 2026-12-18).
  // Set to true once Jason approves the steps, prize and rules.
  howToEnter: false,
};
export const PLATFORMS = {
  x: { name: "X", re: /^[A-Za-z0-9_]{1,15}$/, host: /^(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\//i },
  instagram: { name: "Instagram", re: /^[A-Za-z0-9._]{1,30}$/, host: /^(?:https?:\/\/)?(?:www\.)?instagram\.com\//i },
  threads: { name: "Threads", re: /^[A-Za-z0-9._]{1,30}$/, host: /^(?:https?:\/\/)?(?:www\.)?threads\.(?:net|com)\/@?/i },
  tiktok: { name: "TikTok", re: /^[A-Za-z0-9._]{2,24}$/, host: /^(?:https?:\/\/)?(?:www\.)?tiktok\.com\/@?/i },
  facebook: { name: "Facebook", re: /^[A-Za-z0-9.]{5,50}$/, host: /^(?:https?:\/\/)?(?:www\.|m\.)?facebook\.com\//i },
};
const KEEP_DAYS = 90;

// A link to the entrant's own post on that platform (https only, on the platform's own site).
export function postLink(platform, v) {
  const p = PLATFORMS[platform];
  const u = String(v == null ? "" : v).trim();
  if (!p || u.length > 300 || !/^https:\/\/[^\s<>"]+$/.test(u) || !p.host.test(u)) return "";
  return u;
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").trim().slice(0, n);

// Accepts "@name", "name" or a pasted profile link, and checks it against that platform's handle rules.
export function socialHandle(platform, v) {
  const p = PLATFORMS[platform];
  if (!p) return "";
  let h = String(v == null ? "" : v).trim();
  h = h.replace(p.host, "").split(/[/?#]/)[0].replace(/^@/, "");
  return p.re.test(h) ? h : "";
}
export const xHandle = (v) => socialHandle("x", v);

export function status(g = GIVEAWAY, now = Date.now(), test = false) {
  if (test) return "open";
  if (now < Date.parse(g.starts)) return "soon";
  if (now > Date.parse(g.ends)) return "closed";
  return "open";
}

async function schema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS cm_giveaway_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT, giveaway TEXT NOT NULL, email TEXT NOT NULL, platform TEXT NOT NULL, handle TEXT NOT NULL,
    created TEXT, expires TEXT, UNIQUE (giveaway, email))`).run();
  try { await db.prepare("ALTER TABLE cm_giveaway_entries ADD COLUMN post_url TEXT").run(); } catch (e) {} // already there
  await db.prepare("CREATE TABLE IF NOT EXISTS cm_rate (ip TEXT, ts INTEGER)").run();
}

// Run by the cron trigger: entries go 90 days after their giveaway ends.
export async function purgeGiveaway(db) {
  try { await db.prepare("DELETE FROM cm_giveaway_entries WHERE expires < ?").bind(new Date().toISOString()).run(); } catch (e) {} // no table yet
}

function notify(env, ctx, content) {
  if (!env.DISCORD_WEBHOOK) return;
  const send = fetch(env.DISCORD_WEBHOOK, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
  }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(send);
}

export const ENTERED = "You're entered! Keep your post up and your carnivore friend tagged until the winner is announced. Your entry only counts if this email is on the map.";

export async function onRequest({ request, env, ctx }) {
  const g = GIVEAWAY;
  const st = status(g, Date.now(), env.GIVEAWAY_TEST === "1");
  if (request.method === "GET") {
    let count = null;
    try { const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM cm_participants WHERE hidden = 0").first(); count = r ? r.n : 0; } catch (e) {} // no map yet
    return json({ id: g.id, open: st === "open", status: st, starts: g.starts, ends: g.ends, prize: g.prize, post: g.post, platforms: g.platforms, goal: g.goal, count, howToEnter: g.howToEnter === true });
  }
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!env.DB) return json({ error: "not configured" }, 503);

  let b;
  try { b = await request.json(); } catch (e) { return json({ error: "Bad request." }, 400); }
  if (g.howToEnter !== true) return json({ error: "How to enter is coming soon." }, 403);
  if (b.website) return json({ ok: true, message: ENTERED }); // honeypot
  if (st !== "open") return json({ error: st === "soon" ? "The giveaway hasn't started yet." : "This giveaway has ended. Thanks for taking part!" }, 403);

  const email = clean(b.email, 120).toLowerCase();
  const platform = g.platforms.includes(b.platform) && PLATFORMS[b.platform] ? b.platform : "";
  const h = socialHandle(platform, b.handle);
  const link = platform === g.post.platform ? "" : postLink(platform, b.post_url);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter the email you used to join the map." }, 400);
  if (!platform) return json({ error: "Please choose where you shared the post." }, 400);
  if (!h) return json({ error: "Please enter your handle on that site, like @yourname." }, 400);
  if (platform !== g.post.platform && !link) return json({ error: "Please paste the link to your post, so we can find it." }, 400);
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
  // One entry per email. A repeat entry changes nothing (so nobody can swap someone else's handle).
  const r = await db.prepare("INSERT INTO cm_giveaway_entries (giveaway, email, platform, handle, post_url, created, expires) VALUES (?,?,?,?,?,?,?) ON CONFLICT (giveaway, email) DO NOTHING")
    .bind(g.id, email, platform, h, link || null, new Date(now).toISOString(), expires).run();
  const added = r && (r.meta ? r.meta.changes : r.changes);
  if (added) notify(env, ctx, "🎁 **New giveaway entry.**");
  return json({ ok: true, message: ENTERED });
}
