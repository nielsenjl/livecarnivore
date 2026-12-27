# LIVE CARNIVORE™ Forged in Fire V2: implementation

**Status:** on the test site for review. Not released.

| | |
| --- | --- |
| Test site | https://livecarnivore-staging.nielsenj.workers.dev |
| Replay the entrance | add `?intro=1` |
| Skip the entrance | add `?intro=off` |
| See sample pins | add `?demo=1` (sample pins are labelled on the page) |
| Development branch | `claude/forged-in-fire` |
| Baseline commit | `2e41770d1bf8f1ff6d3ab6850a85cf646dfa4e8f` (production `main`) |
| Final code commit | the newest commit on the branch that changes `public/` (first review version: `f0edf48`) |

## Isolation

- Production builds only from `main`. The test site builds only from `staging`, as a separate Cloudflare Worker with its own test database and test spam-check keys, and it asks search engines not to index it.
- The build record for this work shows only the `livecarnivore-staging` build.
- `main` was not touched, and the live homepage does not contain the new files.
- Nothing in `src/` or `wrangler.jsonc` changed: same API, same database, same settings.

The test site also still carries the older, unreleased cookie-notice preview. That was there before. It was restyled there to match, but it is **not** in the development branch.

## What changed

- **Every page** (home, about, shop, giveaway, official rules, privacy, terms, not-found) uses the new colours and fonts.
- **Homepage**: all sections, wording, order, folds and phone menu are the same. The headline now stays on two lines on desktop.
- **Globe**: the same MapLibre globe, geography, pins, data, zoom, search and touch. New: bronze land, charcoal ocean, copper borders, ember pins and an outer glow. The engine's own sky haze is replaced by that glow. On desktop, the globe stays in view while the text beside it scrolls.
- **Pins** come only from real sign-ups. No locations are invented.
- **Forms and messages**: same fields, checks and consent wording, restyled.

## The entrance

The monogram is forged, cools, the name and tagline appear, then it burns to sparks that drift towards real pins as the homepage appears. It takes about 8.5 seconds on desktop and 5.5 on a phone, and the homepage starts to show through after about 6 and 4.

The globe starts loading during the still moment when the full name and tagline are showing, because starting it freezes the page briefly. The burning begins once the globe is up. The globe starts turning when the entrance ends. If the entrance is skipped or doesn't play, the globe starts straight away.

It is drawn in the browser. No video or paid library is used.

- Plays once per visit, only when someone arrives on the homepage from outside.
- Ends at once on click, tap, scroll, Escape, Tab, or the Skip button (translated into all 12 languages).
- Never plays with reduced motion, data saver, a link to a section, or the back button.
- If the logo or script fails to load, the page opens without it. A separate timer always clears it within 12 seconds (9 on phones).
- The homepage loads underneath meanwhile, and search engines read it normally.

Settings, in `window.LC_INTRO` at the top of `public/index.html`:

| Setting | Now | Meaning |
| --- | --- | --- |
| `enabled` | `true` | Master switch |
| `onLiveSite` | `false` | Off on livecarnivore.org until Jason decides |
| `tagline` | Live Carnivore. Live Bold.™ | The only place to change it |

## Decisions that differ from the brief or prototype

1. The V2 brief replaces the older "preserve palette" note in the attached specification.
2. The brief says ".dev". The project's isolated test site is on workers.dev, and that is what was used.
3. The entrance is off on the live site by default, so releasing the redesign and releasing the entrance are separate choices.
4. The Privacy Policy changed: Google Fonts is removed, and a note covers the "already seen the entrance" marker kept in the browser tab. Its date is December 27, 2026 and should match the release date.

## Files changed since the baseline

New: `public/theme.css`, `public/forged-intro.js`, `public/forged-logo.webp`, `public/fonts/` (6 fonts, 2 licences), `docs/forged-in-fire/` (4 documents).

Changed: `public/index.html`, `public/404.html`, `public/about/index.html`, `public/shop/index.html`, `public/giveaway/index.html`, `public/giveaway/rules/index.html`, `public/privacy/index.html`, `public/terms/index.html`, `public/site.webmanifest`, the 12 files in `public/i18n/`, `tools/i18n-extract.mjs`, `README.md`, `CLAUDE.md`.

The full list: `git diff --stat 2e41770 claude/forged-in-fire`

## Outstanding issues

1. Safari, Firefox, Edge and real phones are untested (see Build and Tests).
2. The picture shown when the site is shared (`og.png`), the phone icons and the community pictures still use the old cream and red look.
3. The shop storefront at shop.livecarnivore.org is run by Fourthwall. Its look is set in the Fourthwall dashboard, not here.
4. On phones the globe still sits below the first screen, as before, so the sparks end near the text there.
5. The cookie-notice preview exists only on the test site and would need its own approval.
6. The tagline's trademark filing is in progress.
7. Main content on a slow phone appears in about 2.7 seconds in the lab, against a 2.5 second target. It was 2.9 to 3.0 before.

## Recommendations

1. Open the test site on an iPhone in Safari and on an Android phone, and in Firefox, before release.
2. Release the redesign first with the entrance off on the live site, then switch it on after a few quiet days.
3. Redraw the share picture and icons in the new look as a follow-up.
4. Choose a release time that keeps the homepage steady for the planned January 1, 2027 trademark screenshot.
5. Set the Privacy Policy date to the release day.

## Production readiness

**Not ready to release yet, but close.** The code passes every check that could be run, and undoing it is simple. Three things stand between this and release: ChatGPT's independent review, a check in Safari and on real phones, and Jason's written approval.

## Changes after the first review

**December 27, 2026, Jason: the entrance stuttered, and the embers should be slower.** The globe was starting up in the middle of the forging, which froze the picture for about a quarter of a second. It now waits for the still moment, and the entrance pauses rather than skipping ahead if the browser is busy. The sparks and embers move about a third slower, last longer, and the burn itself is slower.

## V2.1 (December 27, 2026)

The homepage now leads with the year-round community, and World Carnivore Month has its own section. Changes, tests and open points are in `LC-FORGED-IN-FIRE-V2.1-Build-and-Tests.md`. Where this document describes the older headline, page order or sign-up form, the V2.1 report applies.

## V2.2 (December 27, 2026)

Short entrance once per browser, footer replay, 24-month retention, new search title and January states. See `LC-FORGED-IN-FIRE-V2.2-Build-and-Tests.md`. Where this document describes entrance timings or `sessionStorage`, the V2.2 report applies.
