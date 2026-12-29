// Live Carnivore shop: products from the Fourthwall store, shown on the page.
//
// Changes made in Fourthwall show here within 5 minutes (TTL). Bump CACHE_KEY to force a refresh on the next deploy.
// GET /api/shop               -> {shop, products:[{id,name,url,price,compareAt,currency,soldOut,image}]}
// GET /api/shop/img/<id>      -> that product's first photo, fetched and served by this Worker
//
// Visitors' browsers only talk to this site. The Worker asks Fourthwall's Storefront API for the
// product list (secret FOURTHWALL_TOKEN, the public read-only "ptkn_" storefront token, set in the
// Cloudflare dashboard) and fetches the photos itself. Checkout always happens on Fourthwall.
// Nothing about visitors is sent to Fourthwall or stored here.

export const SHOP_URL = "https://shop.livecarnivore.org";
const API = "https://storefront-api.fourthwall.com/v1/collections/all/products";
const TTL = 5 * 60; // seconds to reuse the product list (new products and prices show within 5 minutes)
const MAX = 12;
const CACHE_KEY = "https://livecarnivore.org/__cache/shop-products-v3";

let memo = { at: 0, list: null }; // per-isolate copy; the Cache API below covers the rest

const json = (body, status = 200, maxAge = 300) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": `public, max-age=${maxAge}` },
  });

const clean = (v, n) => String(v == null ? "" : v).replace(/[\u0000-\u001f<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n);

// Turn Fourthwall's product into the few public fields the page needs (photo URL stays server-side).
export function toItem(p) {
  const variants = Array.isArray(p.variants) ? p.variants : [];
  const prices = variants.map((v) => v && v.unitPrice).filter((m) => m && typeof m.value === "number");
  const low = prices.sort((a, b) => a.value - b.value)[0] || (p.unitPrice && typeof p.unitPrice.value === "number" ? p.unitPrice : null);
  const cmp = variants.map((v) => v && v.compareAtPrice).find((m) => m && typeof m.value === "number" && low && m.value > low.value);
  const img = (Array.isArray(p.images) && p.images[0]) || (variants[0] && variants[0].images && variants[0].images[0]) || null;
  const slug = clean(p.slug, 160);
  if (!slug || !/^[a-z0-9-]+$/i.test(slug)) return null;
  return {
    id: clean(p.id, 80),
    name: clean(p.name, 120),
    url: SHOP_URL + "/products/" + encodeURIComponent(slug),
    price: low ? low.value : null,
    compareAt: cmp ? cmp.value : null,
    currency: clean(low ? low.currency : "USD", 3) || "USD",
    soldOut: p.state === "SOLD_OUT",
    src: img && /^https:\/\//i.test(img.url || "") ? img.url : "",
  };
}

async function load(env, ctx) {
  if (memo.list && Date.now() - memo.at < TTL * 1000) return memo.list;
  const key = new Request(CACHE_KEY);
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (cache) {
    const hit = await cache.match(key);
    if (hit) { memo = { at: Date.now(), list: await hit.json() }; return memo.list; }
  }
  if (!env.FOURTHWALL_TOKEN) throw new Error("FOURTHWALL_TOKEN is not set");
  const r = await fetch(`${API}?storefront_token=${encodeURIComponent(env.FOURTHWALL_TOKEN)}&currency=USD&size=${MAX}`, {
    headers: { accept: "application/json" },
  });
  if (!r.ok) throw new Error("Fourthwall answered " + r.status);
  const d = await r.json();
  const list = (d.results || []).map(toItem).filter((x) => x && x.id && x.name).slice(0, MAX);
  memo = { at: Date.now(), list };
  if (cache) {
    const put = cache.put(key, new Response(JSON.stringify(list), { headers: { "cache-control": `max-age=${TTL}` } }));
    if (ctx && ctx.waitUntil) ctx.waitUntil(put); else await put;
  }
  return list;
}

// The /shop/ page with the products already written into it, so search engines can read them.
// The page's own script draws the same list again; if anything here fails, that script still does the job.
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const money = (v, c) => new Intl.NumberFormat("en-US", { style: "currency", currency: c || "USD" }).format(v);
export async function page({ request, env, ctx }) {
  const res = await env.ASSETS.fetch(request);
  if (request.method !== "GET" || res.status !== 200) return res;
  let list;
  try { list = await load(env, ctx); } catch (e) { console.log("shop page: " + e.message); return res; }
  if (!list.length) return res;
  const items = list.map((p) => {
    const price = p.soldOut ? "Sold out" : (p.price != null ? money(p.price, p.currency) : "") + (p.compareAt ? " <s>" + money(p.compareAt, p.currency) + "</s>" : "");
    const img = p.src ? `<img src="/api/shop/img/${esc(p.id)}" alt="" width="600" height="600" loading="lazy">` : "";
    return `<a class="item" href="${esc(p.url)}" target="_blank" rel="noopener">${img}<b>${esc(p.name)}</b><span>${price}</span></a>`;
  }).join("");
  const html = (await res.text()).replace('<div class="grid" id="grid" hidden></div>', () => `<div class="grid" id="grid">${items}</div>`);
  const headers = new Headers(res.headers);
  for (const h of ["content-length", "etag", "last-modified"]) headers.delete(h);
  headers.set("cache-control", "public, max-age=300");
  return new Response(html, { status: 200, headers });
}

export async function onRequest({ request, env, ctx }) {
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, 0);
  const { pathname } = new URL(request.url);
  let list;
  try { list = await load(env, ctx); }
  catch (e) {
    console.log("shop: " + e.message);
    return json({ shop: SHOP_URL, products: [] }, 200, 60); // the page still links to the store
  }

  const m = pathname.match(/^\/api\/shop\/img\/([A-Za-z0-9_-]{1,80})$/);
  if (m) {
    const item = list.find((x) => x.id === m[1]);
    if (!item || !item.src) return new Response("Not found", { status: 404 });
    const r = await fetch(item.src, { cf: { cacheTtl: 86400, cacheEverything: true } });
    const type = r.headers.get("content-type") || "";
    if (!r.ok || !/^image\//.test(type)) return new Response("Not found", { status: 404 });
    return new Response(r.body, {
      headers: { "content-type": type, "cache-control": "public, max-age=86400", "x-content-type-options": "nosniff" },
    });
  }

  const products = list.map(({ src, ...x }) => ({ ...x, image: src ? "/api/shop/img/" + encodeURIComponent(x.id) : "" }));
  return json({ shop: SHOP_URL, products });
}
