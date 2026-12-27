# LIVE CARNIVORE™ Forged in Fire V2.1: build and tests

December 27, 2026. Test site only: https://livecarnivore-staging.nielsenj.workers.dev/

**livecarnivore.org was not changed.** Its code (`main`) is still `2e41770`, and its public homepage still shows the old look and title.

Handy test addresses: add `?demo=1&intro=off` for sample pins without the entrance, or `?intro=1` to replay the entrance.

## Versions

| | Commit |
|---|---|
| Baseline, feature branch (V2) | `31342337cf326eaa69862651435a074adf29cf15` |
| Baseline, test site (V2) | `ba856ce2aacf30fcab6284447f723008830cf12c` |
| **Final, feature branch** `claude/forged-in-fire` | `6543d10d16ebcac97d33821eb66e5156ad3a414c` |
| **Final, test site** `staging` | `500e1c07a589db006838bea14708899db1954297` |
| Production `main`, before and after | `2e41770d1bf8f1ff6d3ab6850a85cf646dfa4e8f` |

These reports were added to the feature branch in a later commit that changes documents only. The test site also carries an older, unreleased cookie-notice preview that is not on the feature branch.

## What changed

1. **Opening section.** "Put your pin / on the map." with the approved copy, then "Put me on the map" and "Explore the community" directly below it.
2. **World Carnivore Month.** Now its own section below the opening section and partner strip, with the date, "31 days. Just meat.", the countdown and the giveaway goal. In January the countdown shows "Day 15 of 31". On February 1 it moves to next January by itself and the finished giveaway goal disappears.
3. **Sign-up.** Year-round sign-up was already supported by the server, which has no date limit, so the January heading was removed. "Already carnivore" is first. The form starts on "Choose the one that fits you" and asks for a choice before sending.
4. **Community.** Added to the main menu. The form and the community section both say that the map (16+) and the forum (18+) have separate sign-ups. Age rules are unchanged.
5. **Globe.** Same globe. Labels are lighter with a slightly stronger dark outline.
6. **Consistent wording.** Homepage, About, Shop, Giveaway, Terms, Privacy, search descriptions, share picture and project notes now describe a year-round community. "Partnerships are coming soon" became "We're welcoming new partners", because partners are already live.
7. **Languages.** All 12 updated. If a translation can't load, the page stays in English.

**Not changed:** the entrance animation, palette, fonts, server code (`src/`), hosting settings, database structure, stored values and the slogan. The slogan is still set in one place, `LC_INTRO.tagline`.

## Test results

| Check | Result |
|---|---|
| Repository tests | 72 of 72 passed (2 new: sign-up choices match the stored values; the goal box closes when the giveaway does) |
| Sign-up, edit codes, map search, list, globe drag and zoom, giveaway, shop, missing-map fallbacks | 32 of 32 passed |
| V2.1 changes: order, buttons, menu, required choice, countdown dates | 19 of 19 passed |
| Layout in 12 languages, desktop and phone widths, automatic accessibility scan | 28 of 28 passed |
| Entrance animation | 29 of 29 passed |
| Translations | No missing text in the 11 translated languages |
| Real sign-up on the test site, made-up person | Saved as `already`; email and postal code not in the public data |
| Public pages on the test site | Every page and file checked opened normally |

The full suites ran on commit `59669ca`. The final commit adds one accessibility attribute to the globe. After it, the repository tests, layout and accessibility checks, and Lighthouse were run again.

**Countdown dates checked (Utah time)**

| Date | Shows |
|---|---|
| December 27, 2026, noon | 4 days 12 hours, for January 1–31, 2027 |
| January 15, 2027 | Day 15 of 31 |
| January 31, 11:30 PM | Day 31 of 31, giveaway goal still visible |
| February 1, 12:30 AM | 333 days, for January 1–31, 2028; giveaway goal hidden |
| July 10, 2027 | January 1–31, 2028 |

**Speed and quality (Lighthouse, local copy, 3 runs each)**

| | Performance | Accessibility | Best practices |
|---|---|---|---|
| Phone, V2 | 90 to 91 | 100 | 100 |
| Phone, V2.1 | 90 to 92 | 100 | 100 |
| Desktop, V2 | 98 to 99 | 100 | 100 |
| Desktop, V2.1 | 100 | 100 | 100 |

These runs had 3D graphics switched off, so they do not measure the globe's own drawing cost. The search score on a test copy is low on purpose, because it is blocked from search engines.

## Screenshots

In the review package: `before-after-v2.1-desktop.jpg`, `before-after-v2.1-phone.jpg`, and the folder `screenshots-v2.1` with the homepage at 1920, 1440, 1024, 768, 430, 390 and 375 pixels wide, plus every other public page. They use clearly labelled sample pins.

## Outstanding concerns

**Jason to decide**

1. **How long pins are kept.** The Privacy Policy says a pin stays no more than two years after the last World Carnivore Month someone signed up for. That does not fit year-round members, and nothing deletes old pins automatically. The wording was left alone. Recommendation: "until you ask us to remove it, or two years after you last signed up or updated your pin", with a yearly clean-up.
2. **Ownership of World Carnivore Month.** The section says "Every January" and not "our event", because Live Carnivore does not own it. Dr. Shawn Baker is still credited.
3. **Search title.** It is now "Carnivore Diet Community Map and World Carnivore Month | Live Carnivore". This replaces the title approved on December 19, so please confirm it.

**For the reviewer**

4. The new translations have not been checked by native speakers.
5. About, Giveaway, Shop, Terms and Privacy are still English only, as before.
6. Safari, Firefox, Edge and real phones have not been tested. Phone results come from Chrome set to phone sizes.
7. Before V2.1 the form started on "Strict carnivore". Some existing "Strict" answers may be people who never picked one. The server still saves "strict" if no answer is sent, which only an old open page or an outside tool would do.
8. The site icons and community pictures still have the old look.
9. The giveaway end date is in the homepage as well as the giveaway settings. A new test fails if they stop matching.
10. If V2.1 is released, set the Privacy Policy date to the release day.

## Rollback

See `LC-FORGED-IN-FIRE-Rollback.md`. To return the test site to V2, use its first procedure with `ba856ce` in place of `32d0057`. No database step is needed.
