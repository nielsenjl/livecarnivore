# LIVE CARNIVORE™ Forged in Fire V2.2: build and tests

December 27, 2026. Test site only: https://livecarnivore-staging.nielsenj.workers.dev/

**livecarnivore.org was not changed.** Its code (`main`) is still `2e41770`, its page still shows the old title, and its database was only read, through the public list of pins, for the videos.

## Versions

| | Commit |
|---|---|
| Development branch | `claude/forged-in-fire` |
| Baseline, development branch (V2.1 code) | `6543d10d16ebcac97d33821eb66e5156ad3a414c` |
| Baseline, test site (V2.1) | `500e1c07a589db006838bea14708899db1954297` |
| **Final website code, development branch** | `186923be2358959bf81c0e7cf75fdf0bf55028d0` |
| **Final, test site** (`staging`) | `b0e90c03bf62225c33c6e545a6984d74a02c51d1` |
| Production `main`, before and after | `2e41770d1bf8f1ff6d3ab6850a85cf646dfa4e8f` |

This report was added in a later commit that changes documents only. The test site also carries an older, unreleased cookie-notice preview that is not on the development branch.

## Summary of changes

1. **Pins are kept 24 months.** The time starts at sign-up and restarts only when someone changes their own pin with their edit code. Visits, wrong codes, asking for a new code, and hiding or showing a pin do not extend it. The job that already runs every 15 minutes now deletes expired pins.
2. **Search title and description** are the approved ones on the page, in link previews for X and other sites, and in the structured data. All 12 languages are updated. The canonical address is unchanged.
3. **Test site and search engines.** Every page on the test address now tells search engines to stay away in the server's reply. Before, only the homepage did, using JavaScript.
4. **World Carnivore Month.** Before January: countdown. During January: "Happening now", "Day 15 of 31" and "16 days to go". After January: countdown to the next year, and the finished giveaway box disappears. The dates work themselves out every year.
5. **Entrance.** A short version plays once per browser. "Replay intro" in the footer plays the full version. The main button works as soon as the homepage shows through, before the last embers are gone.
6. **Promotional videos.** Three shapes, made from the full-length entrance. See `LC-Promotional-Video-Export.md`.

## Modified files

- Website: `public/index.html`, `public/forged-intro.js`, `public/privacy/index.html`, `public/_headers`, `public/i18n/*.json` (12)
- Server: `src/api/carnivore.js`, `src/worker.js`
- Tests: `tests/retention.test.mjs` (new), `tests/homepage.test.mjs`
- Video tool, not served to visitors: `tools/promo-video/render.mjs`, `tools/promo-video/promo.css`, `.gitignore`
- Project notes: `CLAUDE.md`, `docs/forged-in-fire/`

## Database

**No migration is needed.** The table already stores when each pin was created and last updated. Nothing in the table's structure changed.

- A pin is deleted when its last update, or its sign-up if it has never been updated, is more than 24 calendar months old. The whole row is deleted.
- A row without any date is left alone for a person to check.
- The log records only how many pins were deleted, never whose.
- The public list gained one item, `giveaway` (target and end date), so the homepage no longer keeps its own copy. Everything it returned before is unchanged.

**Existing members.** The earlier promise was "no more than two years after the most recent World Carnivore Month you signed up for". Everyone shown on the live map joined between December 12 and 26, 2026, so the earlier limit was the end of January 2029. The new limit falls in December 2028. **Nobody is kept longer than promised, and nobody is due for deletion before December 2028.** If the release happens after January 31, 2027, compare the two dates again for anyone who joined after that day.

### Renewal reminder, 30 days before expiry: possible, not built

It can be done at no cost with the email service already in use, at today's size. It needs one new column to record that a reminder was sent, a daily check, a renewal page and an update to the Privacy Policy. Renewal should need a button press on that page, because some mail systems open every link by themselves. The first reminder would be due in November 2028, so there is time. Recommendation: build it as a separate small release after privacy review.

## Privacy wording changes

| Subject | Now says |
|---|---|
| Keeping sign-ups | 24 months from joining or the last own update, then deleted automatically. Visiting does not extend it. Removal any time on request |
| Recovery copies | Cloudflare can hold recovery copies for up to 30 days |
| Opening animation | A note in the browser that it has been seen. The same for everyone, cannot identify anyone, stays until cleared |
| Homepage, "Leave any time" | Adds the automatic deletion after 24 months, in 12 languages |

**Needs privacy or legal review**

1. The new retention wording, and whether existing members should be told. The policy promises to make significant changes clear on the site before they take effect.
2. Remembering the entrance without asking for consent. It holds no personal information, but some EU and UK rules cover any storage that is not strictly needed. The alternative is to forget it when the tab closes, as in V2.1.
3. The line about recovery copies.
4. **Discord alerts.** New sign-ups post public pin details to a private channel, and edit-code alerts can include an email address. Deleting a pin does not delete those messages, and the policy does not say so. This was already the case. Recommendation: clear old alerts on a schedule, or say how long they stay.

## How the entrance works

- Same logo, lettering, slogan, colours and embers. The short versions overlap the forging and lettering, shorten the still moment and sweep the burning faster. Sparks and embers keep their natural speed.
- The globe starts during the still moment, as before.
- Remembered as `livecarnivore.intro` in the browser's local storage, with a version number. Changing `LC_INTRO.version` shows the entrance to everyone once more.
- If storage is blocked, the page opens at once.
- If the animation can't start within 1.5 seconds, for example on a slow connection, the page opens without it.
- The slogan is still set in one place, `LC_INTRO.tagline`.
- `onLiveSite` is still `false`: on livecarnivore.org there would be no entrance and no replay link.
- On phones, the full version now plays at full length. Before, phones had a faster cut.

## Test results

| Check | Result |
|---|---|
| Repository tests | 81 of 81 passed (72 in V2.1) |
| Entrance | 49 of 49 passed |
| Website functions | 32 of 32 passed |
| Homepage order, sign-up choices, January dates | 24 of 24 passed |
| 12 languages, screen sizes, automatic accessibility scan | 28 of 28 passed |
| Translations | None missing in the 11 translated languages |
| Real sign-up and pin update on the test site, made-up person | Passed, including the edit code |

**Animation.** Passed: first desktop visit, first phone visit, returning visitor, new browser session, storage unavailable, reduced motion, data saver, slow network, missing animation files, direct links to sign-up and community, footer replay, `?intro=1`, `?intro=off`, skip by click, tap, Escape, scroll and button, and the live address (nothing plays, nothing stored).

**Website.** Passed: globe drawing and turning, dragging and zoom button with a mouse, place search, markers, country filter, sign-up with and without a postal code, pin update, "Already carnivore", city hidden unless chosen, community links, giveaway entry, language switching, missing translation, and no-3D fallback. Pinch and drag with real fingers was not tested.

**January and retention.** Passed with a set clock: December 27, January 1, 15, 30 and 31, February 1, July 10, and January 2028. Passed on a throwaway database with made-up people: new pin expiry, updated pin expiry, existing pins, a wrong code or code request not extending, removal on request, and rejoining after expiry.

## Performance compared with V2.1

Local copies in one test browser. "Slower phone" means the processor was slowed to a quarter. Times are typical values from 2 or 3 runs.

| | V2.1 | V2.2 first visit | V2.2 returning |
|---|---|---|---|
| Entrance, desktop (target 3.5 s) | 8.6 to 8.9 s | **3.3 to 3.4 s** | none |
| Entrance, normal phone (target 2.5 s) | not measured | **2.4 s** | none |
| Entrance, slower phone | 6.7 to 6.8 s | **3.0 to 3.1 s** | none |
| Main button usable, desktop | 8.7 to 9.0 s | 2.7 s | under 0.1 s |
| Main button usable, slower phone | 7.0 s | 2.6 to 2.7 s | about 0.2 s |
| Globe visible, desktop | 4.7 to 4.8 s | 2.1 s | about 0.6 s |
| Processor time, desktop | 3.7 to 4.0 s | 2.6 s | 1.1 to 1.2 s |
| Memory for page scripts | 10 to 19 MB | 12 to 17 MB | 8 to 12 MB |

V2.1 played again in every new tab, so its returning visitors waited just as long. Visitors can skip at any moment.

| | V2.1 | V2.2 |
|---|---|---|
| Lighthouse, phone: performance | 90 to 91 | 90 to 91 |
| Lighthouse, desktop: performance | 100 | 100 |
| Accessibility / best practices | 100 / 100 | 100 / 100 |
| Largest Contentful Paint, phone / desktop | 2.7 to 2.8 s / 0.6 s | 2.7 to 2.8 s / 0.6 s |
| Cumulative Layout Shift, phone / desktop | 0.062 / 0.025 | 0.062 / 0.025 |
| Slowest response to a click or key, desktop / slower phone | 120 / 184 ms | 104 / 144 ms |
| Globe turning, without a graphics card | 31 to 32 frames a second | 32 to 33 |

Phone LCP is slightly above the 2.5 second goal, as in V2.1. The Lighthouse SEO score is 69 on purpose, because the test copy is blocked from search engines. Lighthouse ran without 3D graphics.

## Accessibility

- No problems found by Lighthouse or the automatic scan.
- The entrance never plays for people who ask for less motion, and they are not offered the replay.
- After a replay, keyboard focus is at the top of the page. Escape and Tab end the entrance.
- Not tested with a real screen reader.

## Could not be validated

- Safari, Firefox, Edge and real phones or tablets.
- Smoothness on a real graphics card. Jason should judge this on his own computer.
- Automatic deletion in Cloudflare itself. It was tested by running the same job on a throwaway database. The test site has no pin old enough to expire.
- Core Web Vitals from real visitors.

## Outstanding issues and known limits

1. **Arabic country names on the globe are scrambled.** The map library needs an add-on for that script. The live site has the same map setup. Fix: show English names only, as the videos do. Left for approval because the globe was to be preserved.
2. World Carnivore Month: the brief calls it "our annual flagship event". The public wording says "Every January" and credits Dr. Shawn Baker, and does not claim ownership.
3. New translations are not checked by a native speaker. About, Giveaway, Shop, Terms and Privacy are English only.
4. The giveaway's dates and Official Rules still need a yearly edit if there is a new giveaway. With none, the homepage box stays hidden.
5. Site icons and community pictures still have the old look.
6. The videos show 114 members, which will go out of date.

## Rollback

- **Test site back to V2.1:** use the first procedure in `LC-FORGED-IN-FIRE-Rollback.md` with `500e1c0` in place of `32d0057`.
- **Only the entrance:** set `enabled:false` in `window.LC_INTRO`.
- **Only automatic deletion:** remove the `purgeExpired` line in `src/worker.js`, and restore the earlier privacy wording in the same change.
- No database step is needed. Rolling back does not bring back pins that were already deleted.

## Production readiness

**Not ready to publish yet.** The build is stable in every test that could be run here. Before release it needs:

1. ChatGPT's independent review.
2. Privacy review of the four points above.
3. A check on a real iPhone and Android phone, and in Safari.
4. The Privacy Policy date set to the release day.
5. A decision on whether the entrance plays on the live site (`onLiveSite`).
6. Jason's written approval.

## Instructions for ChatGPT

1. Compare the code: https://github.com/nielsenjl/livecarnivore/compare/6543d10...186923b
2. Open the test site in a private window. The short entrance should play once. Reload: it should not play. Close and reopen the browser normally (not private) to confirm it is remembered.
3. Open `?intro=1` for the full version, `?intro=off` for none, and use "Replay intro" in the footer.
4. Open `#join` directly in a new private window. The form should show at once.
5. View the page source and check the title and description against the brief. Check that `/about/` returns `X-Robots-Tag: noindex` on the test address.
6. Read `retentionCutoff` and `purgeExpired` in `src/api/carnivore.js`, then `tests/retention.test.mjs`. Confirm that only a sign-up or an edit-code update sets `updated`.
7. Compare "How long we keep it" on `/privacy/` with that code.
8. Run `node --test tests/*.test.mjs` (Node 22). Expect 81 passes.
9. Change the computer's date to January 15 and February 1, 2027, and look at the World Carnivore Month section.
10. Watch the three videos for test data, banners, cropped logos or wrong slogan text.
11. Do not use the live site's sign-up form for testing.
