# Notes for anyone (human or AI) updating livecarnivore.org

World Carnivore Month: an interactive globe where people sign up and drop a pin at their ZIP code,
plus what to eat, common questions, links to carnivore doctors and creators, and sponsors.

## How it's hosted
- Cloudflare Worker (`livecarnivore`) connected to this repo. Every push to `main` builds and deploys to livecarnivore.org.
  Other branches get a preview URL; use one to check changes before merging.
- `wrangler.jsonc` is the config: static files from `public/`, code entry `src/worker.js`, D1 database bound as `DB`.
- `public/index.html` is the whole page (markup, styles and script in one file).
- `src/api/carnivore.js` = sign-ups, `src/api/sponsors.js` = sponsor list, routed from `src/worker.js`.
  Tables are created on first request.

## Rules
- Participant emails are never returned by the API or shown on the page. Pins sit at the ZIP centre, never an address.
- Sponsors are added by hand in the D1 console after they pay (commands at the top of `src/api/sponsors.js`).
  The "This year's map is supported by" strip always shows, with a "Your business here" spot while there are fewer than 3 Featured sponsors.
- Sponsorship pricing is not shown on the page for now: "coming soon", email for details.
- Health content stays balanced and points people to their doctor (diabetes / blood-pressure medicines, pregnancy, kidney disease, eating disorders, under 18).
- `?demo=1` shows clearly labelled sample pins and sponsors. Never mix sample data into real data.
- Before adding a creator's social link, check the account exists and is active.
- `public/privacy/` and `public/terms/` must match what the site really does. Any change to what's collected, shown publicly,
  sent to a third-party service, or how long it's kept means updating the Privacy Policy (and its "Last updated" date) in the same commit.
- Sign-up is 16+ (checkbox). Pins are kept until removal is requested, or at most two years after the person's last event.

## Contact
Sponsor enquiries and removal requests go to contact@livecarnivore.org (Cloudflare Email Routing).

## Removing a participant
D1 > database > Console: `DELETE FROM cm_participants WHERE email = 'person@example.com';`
