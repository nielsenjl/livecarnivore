// Entry point for the livecarnivore Worker.
// Static files (the page) are served from ./public; these routes run code.
import { onRequest as participants, purgeRateLimit, purgeExpired } from "./api/carnivore.js";
import { onRequest as sponsors } from "./api/sponsors.js";
import { onRequest as giveaway, purgeGiveaway, closingCount } from "./api/giveaway.js";

// Same security headers as public/_headers (which only covers static files).
const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), microphone=(), camera=(), payment=()",
  "Strict-Transport-Security": "max-age=86400",
};
const secure = (res) => {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(SECURITY)) if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
};

// The shop is closed ("coming soon"): no product list, and nothing is asked of Fourthwall.
// To reopen, revert the commit that added this; src/api/shop.js is unchanged.
const shop = () => new Response('{"products":[]}', { headers: { "content-type": "application/json", "cache-control": "no-store" } });

const routes = { "/api/carnivore": participants, "/api/sponsors": sponsors, "/api/shop": shop, "/api/giveaway": giveaway };

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const handler = routes[pathname.replace(/\/$/, "")] || (pathname.startsWith("/api/shop/img/") ? shop : null);
    if (handler) return secure(await handler({ request, env, ctx }));
    return env.ASSETS.fetch(request);
  },
  // Cron trigger (wrangler.jsonc): delete scrambled IPs older than one hour, even when nobody signs up,
  // giveaway entries 90 days after their giveaway ends, and pins 24 months after the sign-up or last update.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(purgeRateLimit(env.DB));
    ctx.waitUntil(purgeGiveaway(env.DB));
    ctx.waitUntil(purgeExpired(env.DB));
    ctx.waitUntil(closingCount(env.DB));
  },
};
