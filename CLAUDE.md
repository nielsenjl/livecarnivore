# Notes for anyone (human or AI) updating livecarnivore.org

World Carnivore Month: an interactive globe where people sign up and drop a pin at their ZIP code,
plus what to eat, common questions, links to carnivore doctors and creators, and sponsors.

## How it's hosted
- Cloudflare Pages project connected to this repo. Every push to `main` deploys to livecarnivore.org.
  Other branches get a preview URL; use one to check changes before merging.
- No build step. `index.html` is the whole page (markup, styles and script in one file).
- `functions/api/carnivore.js` = sign-ups, `functions/api/sponsors.js` = sponsor list.
  Both use a Cloudflare D1 database bound to the project as `DB`. Tables are created on first request.

## Rules
- Participant emails are never returned by the API or shown on the page. Pins sit at the ZIP centre, never an address.
- Sponsors are added by hand in the D1 console after they pay (commands at the top of `functions/api/sponsors.js`).
  The "This year's map is supported by" strip always shows, with a "Your business here" spot while there are fewer than 3 Featured sponsors.
- Sponsorship pricing is not shown on the page for now: "coming soon", email for details.
- Health content stays balanced and points people to their doctor (diabetes / blood-pressure medicines, pregnancy, kidney disease, eating disorders, under 18).
- `?demo=1` shows clearly labelled sample pins and sponsors. Never mix sample data into real data.
- Before adding a creator's social link, check the account exists and is active.

## Removing a participant
D1 > database > Console: `DELETE FROM cm_participants WHERE email = 'person@example.com';`
