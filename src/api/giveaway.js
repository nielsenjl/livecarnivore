// Giveaway entries for livecarnivore.org/giveaway/
// Stored in Cloudflare D1 (binding DB), table cm_giveaway_signups. Nothing here is ever shown publicly.
//
// How to enter (Jason, 2026-12-18): join the map, then fill in the form on livecarnivore.org. No repost, like or tag
// is needed, so entry never depends on engagement on X or any other site (in line with X's promotion guidelines).
//
// GET  /api/giveaway -> {id, open, status, starts, ends, prize, goal, count, howToEnter}
//      goal = people needed on the map for the giveaway to happen; count = people on the map now (the same public
//      number the homepage shows). No entries and no entry counts are ever returned.
// POST /api/giveaway  JSON {email, handle (optional X handle), adult, rules, website, turnstile} -> {ok, message}
//      The answer is the same for a new entry and a repeat one, and doesn't say whether the email is on the map,
//      so it can't be used to look people up.
//
// To run a giveaway, fill in GIVEAWAY below (prize, dates) and push. On staging the Worker var GIVEAWAY_TEST = "1"
// keeps entries open whatever the dates say and shows the entry steps even while howToEnter is false.
//
// Picking a winner (D1 > livecarnivore > Console), only if the map reached the goal. Only entries whose email is
// also a pin on the map count:
//   SELECT g.id, g.x_handle FROM cm_giveaway_signups g JOIN cm_participants p ON p.email = g.email AND p.hidden = 0
//    WHERE g.giveaway = 'wcm-2027' ORDER BY RANDOM() LIMIT 1;
// Then email the winner (SELECT email FROM cm_giveaway_signups WHERE id = 123;).
// Entries are deleted automatically 90 days after the giveaway ends (purgeGiveaway, run by the cron trigger).
import { human, ipHash, purgeRateLimit } from "./carnivore.js";

export const GIVEAWAY = {
  id: "wcm-2027",
  // Entries open now (Jason, 2026-12-18) until 11:59 PM Mountain Time (Utah), January 31, 2027. Stored in UTC.
  starts: "2026-12-18T07:00:00Z",
  ends: "2027-02-01T06:59:59Z",
  prize: "ThermoWorks RFX Starter Kit", // named by Jason, 2026-12-27. Also in the giveaway page, Official Rules, homepage box, i18n and og-giveaway.png.
  // The giveaway only happens if the map has at least this many people when entries close (Jason, 2026-12-18).
  goal: 500,
  // true = the page shows the steps and form (Jason opened it, 2026-12-18); false = "How to enter: coming soon"
  // and no entries are accepted. Entries are still only taken between starts and ends.
  howToEnter: true,
  // Set to true after the winner has been picked and contacted (only changes the closing message).
  winnerPicked: false,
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
  await db.prepare(`CREATE TABLE IF NOT EXISTS cm_giveaway_signups (
    id INTEGER PRIMARY KEY AUTOINCREMENT, giveaway TEXT NOT NULL, email TEXT NOT NULL, x_handle TEXT,
    created TEXT, expires TEXT, UNIQUE (giveaway, email))`).run();
  await db.prepare("CREATE TABLE IF NOT EXISTS cm_rate (ip TEXT, ts INTEGER)").run();
}

// The map count when entries closed, saved once so later sign-ups or removals can't change the result.
// Taken by the cron trigger (every 15 minutes) or the first visit after closing, whichever comes first.
export async function closingCount(db, g = GIVEAWAY, now = Date.now()) {
  if (now <= Date.parse(g.ends)) return null;
  try {
    await db.prepare("CREATE TABLE IF NOT EXISTS cm_giveaway_result (giveaway TEXT PRIMARY KEY, count INTEGER NOT NULL, recorded TEXT)").run();
    await db.prepare("INSERT OR IGNORE INTO cm_giveaway_result (giveaway, count, recorded) SELECT ?, COUNT(*), ? FROM cm_participants WHERE hidden = 0")
      .bind(g.id, new Date(now).toISOString()).run();
    const r = await db.prepare("SELECT count FROM cm_giveaway_result WHERE giveaway = ?").bind(g.id).first();
    return r ? r.count : null;
  } catch (e) { return null; } // no map yet
}

// Run by the cron trigger: entries go 90 days after their giveaway ends.
export async function purgeGiveaway(db) {
  try { await db.prepare("DELETE FROM cm_giveaway_signups WHERE expires < ?").bind(new Date().toISOString()).run(); } catch (e) {} // no table yet
}

function notify(env, ctx, content) {
  if (!env.DISCORD_WEBHOOK) return;
  const send = fetch(env.DISCORD_WEBHOOK, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
  }).catch(() => {});
  if (ctx && ctx.waitUntil) ctx.waitUntil(send);
}

export const ENTERED = "You're entered! Your entry counts as long as this email is on the map. Good luck, and help us reach 500 by sharing the map with a carnivore friend.";

export async function onRequest({ request, env, ctx }) {
  const g = GIVEAWAY;
  const test = env.GIVEAWAY_TEST === "1";
  const st = status(g, Date.now(), test);
  const howToEnter = g.howToEnter === true || test;
  if (request.method === "GET") {
    let count = null;
    try { const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM cm_participants WHERE hidden = 0").first(); count = r ? r.n : 0; } catch (e) {} // no map yet
    const finalCount = st === "closed" ? await closingCount(env.DB) : null;
    return json({ finalCount, winnerPicked: g.winnerPicked, id: g.id, open: st === "open", status: st, starts: g.starts, ends: g.ends, prize: g.prize, goal: g.goal, count, howToEnter });
  }
  if (request.method !== "POST") return json({ error: "method not allowed" }, 405);
  if (!env.DB) return json({ error: "not configured" }, 503);

  let b;
  try { b = await request.json(); } catch (e) { return json({ error: "Bad request." }, 400); }
  if (!howToEnter) return json({ error: "How to enter is coming soon." }, 403);
  if (b.website) return json({ ok: true, message: ENTERED }); // honeypot
  if (st !== "open") return json({ error: st === "soon" ? "The giveaway hasn't started yet." : "This giveaway has ended. Thanks for taking part!" }, 403);

  const email = clean(b.email, 120).toLowerCase();
  const given = String(b.handle == null ? "" : b.handle).trim();
  const x = xHandle(given);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "Please enter the email you used to join the map." }, 400);
  if (given && !x) return json({ error: "That X handle doesn't look right. Enter just the name, like @yourname, or leave it blank." }, 400);
  if (b.adult !== true) return json({ error: "Please confirm you're 18 or older (or the age of majority where you live, if higher) and live where the giveaway is open." }, 400);
  if (b.rules !== true) return json({ error: "Please tick the box to agree to the Official Rules." }, 400);
  if (!(await human(env, b.turnstile, request, "giveaway")))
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
  const r = await db.prepare("INSERT INTO cm_giveaway_signups (giveaway, email, x_handle, created, expires) VALUES (?,?,?,?,?) ON CONFLICT (giveaway, email) DO NOTHING")
    .bind(g.id, email, x || null, new Date(now).toISOString(), expires).run();
  const added = r && (r.meta ? r.meta.changes : r.changes);
  if (added) notify(env, ctx, "🎁 **New giveaway entry.**");
  return json({ ok: true, message: ENTERED });
}
