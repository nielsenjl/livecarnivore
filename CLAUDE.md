# Notes for anyone (human or AI) updating livecarnivore.org

Read [README.md](README.md) first for the shared workflow and privacy tests.

A year-round worldwide carnivore community: an interactive globe where people sign up any day and share an approximate pin,
plus what to eat, common questions, links to carnivore doctors and creators, and partners.
Positioning (Jason, 2026-12-27): speak first to people who already live carnivore, then beginners and the curious. World Carnivore Month is the yearly event, in its own section
(`#month`), never the whole identity, and Live Carnivore doesn't own it. The map and the forum are separate sign-ups (16+ and 18+).

## How it's hosted
- Two Cloudflare Workers, both built from this repo by Workers Builds (config in `wrangler.jsonc`):
  - `main` branch -> **production** Worker `livecarnivore` -> https://livecarnivore.org (real database `livecarnivore`, real Turnstile keys)
  - any other branch (use `staging`) -> **staging** Worker `livecarnivore-staging` -> https://livecarnivore-staging.nielsenj.workers.dev
    (test database `livecarnivore-staging`, Cloudflare's always-pass Turnstile test keys, "Staging" banner, not indexed)
  - These are two separate Workers Builds projects on the same repo:
    `livecarnivore` builds `main` with `npx wrangler deploy` (preview-branch builds are OFF so branches can't touch production);
    `livecarnivore-staging` builds `staging` with `npx wrangler deploy --env staging`.
  - Cloudflare may open an automatic PR to change `"name"` in wrangler.jsonc to "livecarnivore-staging". Never merge it: it would break production.
  - Staging config: `TURNSTILE_SECRET` = Cloudflare's always-pass test secret, `TURNSTILE_HOSTNAMES` = "any" (test keys report example.com).
- `public/index.html` is the whole page (markup, styles and script in one file). The page picks the Turnstile site key by hostname.
- `public/theme.css` = the one place for colours, fonts and shared styles on every page. Change a colour there, not in a page. Fonts are served from `public/fonts/` (no Google Fonts).
- Opening animation: `public/forged-intro.js`. Switches are in `window.LC_INTRO` at the top of `public/index.html`: `enabled`, `onLiveSite` (true since 2026-12-27; false = off on livecarnivore.org), `playbackMode` and `tagline`.
  `playbackMode:"every-visit"` (Jason, 2026-12-27): a short version plays on every fresh homepage visit, refreshes included, and nothing is saved in the browser.
  Not on links from our other pages, back/forward, links to a section or `#join`, reduced motion or data saver. "Replay intro" in the footer plays the full one.
  On the staging site `?intro=1` plays the full one and `?intro=off` skips it. Details: `docs/forged-in-fire/`. Promotional videos: `tools/promo-video/`.
- `src/api/carnivore.js` = sign-ups, `src/api/sponsors.js` = sponsor list, routed from `src/worker.js`.
  Tables are created on first request. Production's `TURNSTILE_SECRET` is a Worker secret set in the dashboard (never in the repo).
  If that secret is missing or wrong, every sign-up and giveaway entry is refused and the Worker logs an error (Observability). Each form's Turnstile `action` (`signup`, `giveaway`) must match the one passed to `human()`.
- Discord alerts: Worker secret `DISCORD_WEBHOOK` (production -> #site-alerts, staging -> #staging-alerts). New pin / pin updated /
  edit code needed / new code requested (the "Request a new code" button). Sign-up alerts carry only public fields; only the code alerts carry the email. Unset = no alerts.

## Workflow (required)
1. Work on the `staging` branch (or a feature branch). Push it; it deploys to the staging URL only.
2. Test there: page loads on desktop and phone width, sign-up saves, map/search work, no console errors.
3. Only then merge into `main` (that deploys to livecarnivore.org) and spot-check production.
Never push untested changes straight to `main`. Never test sign-ups against the production database.

## Rules
- The public API omits emails and postal codes. Pins saved through a form that says "within about 5 miles" (`fine = 1`) are rounded to 0.1 degree; all others stay on the half-degree grid. Never tighten an existing pin without the owner saving it again. City requires explicit opt-in on every submission.
- The page calls them **Partners** (since 2026-12-18, Jason): a two-way relationship, no money. Never word partners as paying or funding the site.
  Tier `sponsor` (label "Sponsor") = a business that donates a product or prize, never money.
  Featured, partner and sponsor tiers scroll in the grey logo strip under the globe, always with a "Your logo here / Become a partner" spot.
  The code, API (`/api/sponsors`) and D1 table (`cm_sponsors`) keep the old "sponsor" names. `#sponsors` still scrolls to the section.
- Partners are added by hand in the D1 console once Jason approves them (commands at the top of `src/api/sponsors.js`).
- "Become a partner": new partners are welcome, email for details (no longer "coming soon", Jason 2026-12-27).
- Health content stays balanced and points people to their doctor (diabetes / blood-pressure medicines, pregnancy, kidney disease, eating disorders, under 18).
- `?demo=1` shows clearly labelled sample pins and sponsors. Never mix sample data into real data.
- Before adding a creator's social link, check the account exists and is active.
- `public/privacy/` and `public/terms/` must match what the site really does. Any change to what's collected, shown publicly,
  sent to a third-party service, or how long it's kept means updating the Privacy Policy (and its "Last updated" date) in the same commit.
- Sign-up is 16+ (checkbox). Pins are kept for 24 months from sign-up or the person's last own update, then deleted by the cron job (`purgeExpired`), or sooner on request.

## Giveaway (/giveaway/)
- Settings (prize, dates, goal, howToEnter switch) are in `GIVEAWAY` at the top of `src/api/giveaway.js`. The page reads them from /api/giveaway.
  The Official Rules (`public/giveaway/rules/`) are static: update the prize and dates there too.
- Prize (Jason, 2026-12-27): ThermoWorks RFX Starter Kit, approximate retail value $179 (manufacturer's regular price that day), bought by Live Carnivore, free shipping to the 50 states.
  ThermoWorks is not a sponsor. Never publish what Live Carnivore paid. Don't state the number of probes. No ThermoWorks pictures without their written permission; the photo on the page is Jason's own (`public/giveaway/rfx-kit-*.webp`).
  A new prize means changing: `GIVEAWAY.prize`, the giveaway page, Official Rules, the homepage goal box and `public/i18n/`, `llms.txt`, and `og-giveaway.png` (`node tools/make-og.mjs giveaway`). `tests/giveaway.test.mjs` checks they agree.
- Never word 500 as "prize awarded": the count that matters is the one when entries close.
- Goal (Jason, 2026-12-18): giveaway only happens if `GIVEAWAY.goal` (500) people are on the map when entries close. Homepage and giveaway page show the public map count.
- Entry (Jason, 2026-12-18, after Grok's review of X's promotion rules): join the map + entry form on the site. No repost, like or tag is required; sharing is optional and gives no extra entries.
- Entries (email + optional X handle) go in D1 table `cm_giveaway_signups`, never shown publicly, deleted 90 days after the giveaway ends (cron).
  Staging var `GIVEAWAY_TEST=1` shows the steps and keeps entries open whatever the dates. One entry per email; a repeat changes nothing.
- `howToEnter: true` since 2026-12-18 (Jason): steps and form are shown; entries are taken only between `starts` and `ends`. `false` = "How to enter: coming soon". Draw query is at the top of `src/api/giveaway.js`.

## Contact
Partner enquiries and removal requests go to contact@livecarnivore.org (Cloudflare Email Routing).

## Removing or hiding a participant
D1 > database > Console:
- Remove: `DELETE FROM cm_participants WHERE email = 'person@example.com';`
- Hide (off the map and list, not deleted): `UPDATE cm_participants SET hidden = 1 WHERE id = 123;` and `SET hidden = 0` to show it again.
  Find the id with `SELECT id, name, social_handle, email FROM cm_participants WHERE name LIKE '%word%';`

## Edit codes
A new sign-up gets an edit code (shown once). Changing a pin needs the same email plus that code; only a SHA-256 hash is stored.
"Request a new code" emails a new code automatically when the Worker secret `RESEND_API_KEY` is set (Resend, sending-only key,
from contact@livecarnivore.org, max 3 per address per hour, only to the email already on the pin). The old code is replaced only after
the email is accepted. Without the key, or if Resend fails, Jason gets the Discord "New edit code requested" alert instead.
Pins from before December 15, 2026 have no code: the same button gives them one.
To send someone a code by hand (only when they wrote FROM the email on the pin): `node tools/edit-code.mjs person@example.com`,
paste its UPDATE line into D1 > livecarnivore > Console, and reply with the code it prints. A new code replaces the old one.
