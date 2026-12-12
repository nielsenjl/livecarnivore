// Entry point for the livecarnivore Worker.
// Static files (the page) are served from ./public; these routes run code.
import { onRequest as participants } from "./api/carnivore.js";
import { onRequest as sponsors } from "./api/sponsors.js";

const routes = { "/api/carnivore": participants, "/api/sponsors": sponsors };

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    const handler = routes[pathname.replace(/\/$/, "")];
    if (handler) return handler({ request, env, ctx });
    return env.ASSETS.fetch(request);
  },
};
