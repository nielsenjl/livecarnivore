# Live Carnivore

[LiveCarnivore.org](https://livecarnivore.org) is a year-round worldwide carnivore community with a map and resources. World Carnivore Month, every January, is its biggest event of the year. The public website lives in `public/`. This file is the shared working guide for Jason, Claude and ChatGPT.

## Working together

1. Read this guide and [CLAUDE.md](CLAUDE.md) before editing. Check open pull requests and the latest commits on main and staging. If work overlaps, compare the changes before editing the same files.
2. Jason sets priorities and decides when to release. Claude usually builds features. ChatGPT reviews design, privacy and tests, and can implement requested changes. The author records the handoff in the pull request so the next collaborator can work from the same revision.
3. Start a short-lived branch from current main. Keep each change focused. Preserve other contributors’ edits and avoid force pushes. Use synthetic data locally and on staging.
4. Test locally, then coordinate a staging build with whoever is using staging. Confirm the deployed revision matches the change. A feature branch alone does not establish that staging has been tested.
5. Open a pull request to main. Review the diff, CodeQL results and staging checks, resolve comments and record outstanding risks before release. Merging to main deploys production. Check the live page without creating production signups.

### Pull request handoff

- **Owner and scope** — Who made the change, which files changed and what visitors will notice?
- **Privacy and data** — What is collected, stored, returned or shared? Are schema and copy changes included?
- **Verification** — Which revision was tested, where, and what passed or remains untested?
- **Next action** — What should the reviewer check before release? How can the change be reversed safely?

## Where to work

| Area | Source |
| --- | --- |
| Homepage, map, signup, search and participant list | [public/index.html](public/index.html) |
| Colours, fonts and shared styles for every page | [public/theme.css](public/theme.css), [design system](docs/forged-in-fire/LC-FORGED-IN-FIRE-Design-System.md) |
| Opening animation | [public/forged-intro.js](public/forged-intro.js), switches in `window.LC_INTRO` at the top of `public/index.html` |
| Worker routes and static assets | [src/worker.js](src/worker.js) |
| Registration and public participant responses | [src/api/carnivore.js](src/api/carnivore.js) |
| Partner data (shown as "Partners") | [src/api/sponsors.js](src/api/sponsors.js) |
| Visitor disclosures | [Privacy](public/privacy/index.html) and [Terms](public/terms/index.html) |
| Worker environments and D1 bindings | [wrangler.jsonc](wrangler.jsonc) |

## Environments

| Branch | Cloudflare Worker | D1 database |
| --- | --- | --- |
| main | livecarnivore | livecarnivore |
| staging | livecarnivore-staging | livecarnivore-staging |

Keep production credentials in Worker secrets. Use test Turnstile credentials only in staging. Never put credentials, real registration data, or private logs in issues, commits or screenshots. Use the deployment notes in CLAUDE.md when changing Cloudflare configuration.

## Participant privacy

- The public list and signup response use the same field allowlist. Email, postal code and unrounded lookup coordinates stay out of both responses. The postal lookup providers are described in the privacy policy.
- Publish approximate pins only: a 0.1-degree grid for pins saved with `area: "near"`, a half-degree grid for the rest. Keep city hidden unless the current submission explicitly opts in. Names and social handles are optional. Keep the age and consent check separate from city sharing.
- The Worker adds the integer show_city column on first use with a default of zero. Existing rows keep their private data. Test both a fresh database and an upgrade before release.
- Update signup copy, FAQ, privacy policy, terms and applicable dates alongside behavior changes. If a rollback is needed, preserve the public response filtering. Reverting to the previous API could republish private fields.

## Location lookups

- Postal codes go to Zippopotam.us where it covers the country. Otherwise they go to OpenStreetMap Nominatim, filtered to the chosen country.
- Where there's no postal code, the text is searched as a town: first filtered to the country, then as "town, Country name". Canada stays postal-area only.
- Every Nominatim answer must be in the chosen country: `inCountry()` in `src/api/carnivore.js`, with the same check in `public/index.html`.
- OpenStreetMap files some territories under another country: Hong Kong and Macau under China, Puerto Rico and Guam under the US, Réunion and Guadeloupe under France, Aruba and Curaçao under the Netherlands. `TERRITORIES` accepts the parent country only when the address names the territory. Both files must keep the same list; `tests/location.test.mjs` checks this.
- The sign-up sends and stores the country's English name whatever language the page is in. Lookups also use the English name.

## Public data and retention

- The participant API returns the join date only (`joined: "YYYY-MM-DD"`, UTC); the full timestamp stays in the database. The page shows it in UTC, so it reads the same in every time zone.
- Scrambled IPs for the rate limit are kept for one hour. A cron trigger (every 15 minutes, `wrangler.jsonc`) and each sign-up delete older ones, so none is kept longer than 75 minutes. The Privacy Policy says the same.
- Territories are matched by the ISO 3166-2 code in the address (`US-PR`, `CN-HK`, `FR-974`...) or by the territory's exact name in an administrative field (state, region, country, archipelago). Street and place names never count, so "Rue de la Réunion, Paris" is not Réunion.
- When the server's own lookup fails, it uses the coordinates the browser found. It first asks Nominatim's reverse lookup which country they're in: a different country (or open sea) is refused. If Nominatim can't be reached, the browser's own country check stands, so an outage doesn't block sign-ups.

## Translations

The homepage is available in 12 languages: English plus es, pt, fr, de, it, nl, pl, sv, ja, ko and zh-Hans.

- `public/i18n.js` finds the page text, picks the visitor's language (their saved choice, then the browser's language, then English) and swaps the text in. Traditional Chinese browsers (TW, HK, MO, Hant) get English for now.
- `public/i18n/<code>.json` maps each English string to its translation. Only the visitor's language is downloaded.
- Text built by the page script goes through `T('English {name}', {name: ...})`. API error messages are translated on the page.
- Participant names, social handles, business names and sponsor blurbs are never translated. "Live Carnivore" and "World Carnivore Month" stay in English in every language.

When you change any English text on the homepage:

1. Run `npm install --no-save jsdom`, then `node tools/i18n-extract.mjs`. It rewrites `public/i18n/en.json` and lists what each language is missing.
2. Add the new strings to every language file. Keep each tag, link and `{placeholder}` exactly as in English.
3. Run `node --test tests/*.test.mjs`. `tests/i18n.test.mjs` fails if a language is missing a string or changed a tag, link or placeholder.

Health and safety wording (the "Talk to your doctor first" box and the FAQ) was revised on December 12, 2026 after ChatGPT's review. It now gives emergency guidance for chest pain, fainting and trouble breathing, cautions on salt for people with high blood pressure, heart failure or kidney disease, states the established link between LDL and heart disease, and says never to stop or change a prescribed medicine alone. It should still be reviewed by a native speaker in each language. The Privacy Policy and Terms are English only for now.

## Checks before release

Run the local regression tests with Node.js 24. They use in-memory SQLite and synthetic lookup data.

```sh
node --test tests/*.test.mjs
```

On staging, use the demo query `?demo=1` to review the map on a phone and desktop. Use the regular staging page for a synthetic signup. Check city hidden, city shared, then city hidden again. Verify list, search, popups and both API responses. Confirm the map loads, consent is required, and the browser console is clear. Record the results in the pull request.
