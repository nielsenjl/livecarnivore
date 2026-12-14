// Entry point for the livecarnivore Worker.
// Static files (the page) are served from ./public; these routes run code.
import { onRequest as participants, purgeRateLimit } from "./api/carnivore.js";
import { onRequest as sponsors } from "./api/sponsors.js";
import { onRequest as shop } from "./api/shop.js";

const routes = { "/api/carnivore": participants, "/api/sponsors": sponsors, "/api/shop": shop };

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const handler = routes[pathname.replace(/\/$/, "")] || (pathname.startsWith("/api/shop/img/") ? shop : null);
    if (handler) return handler({ request, env, ctx });
    return env.ASSETS.fetch(request);
  },
  // Cron trigger (wrangler.jsonc): delete scrambled IPs older than one hour, even when nobody signs up.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(purgeRateLimit(env.DB));
  },
};
