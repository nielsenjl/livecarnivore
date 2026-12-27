# LIVE CARNIVORE™ Forged in Fire V2.2: production deployment report

**Result: live on https://livecarnivore.org since December 27, 2026, 12:49 AM Mountain Time (07:49:34 UTC).** The entrance animation is off.

| | |
|---|---|
| Previous production commit | `2e41770d1bf8f1ff6d3ab6850a85cf646dfa4e8f` |
| **New production commit** | `dcd8b067f1ca489938edc3a39d2094cad6bd6da7` ([pull request 64](https://github.com/nielsenjl/livecarnivore/pull/64), from `claude/forged-in-fire` at `2f3bd77`) |
| New Cloudflare version | `5cd38d91-6d94-4b2c-9545-60033c28b9d9` (build `877974ea-0f70-44dd-92f3-b7bea59d9354`, success) |
| **Rollback target** | Cloudflare version `592bdc78-330f-49f0-946c-2e11d686e885` (commit `2e41770`) |
| Members before / after | **114 / 114**. Every public pin is identical |

Version numbers come from Cloudflare's build reports on GitHub. The Cloudflare dashboard was signed out, so it was not checked directly.

## Added after ChatGPT's review

- **Homepage notice**, one line under the partner logos, in 12 languages: "Privacy update. From January 10, 2027, each pin is deleted automatically 24 months after the person joined or last updated it. Read the details". It disappears by itself on February 10, 2027.
- **One effective date, January 10, 2027,** in the notice, Privacy Policy and Terms. The policy also states the earlier rule that applies until then. The date was chosen by Claude to give two weeks' notice.
- The cleanup job is already installed, but no pin can be old enough to delete before December 2028.
- One new automatic test checks that the three dates agree, and one existing test was updated for the new policy text.

## Checks before release

| Check | Result |
|---|---|
| `main` still at `2e41770` | Yes, checked again seconds before publishing |
| Automated tests | 82 of 82: the original 81 plus the new one |
| Browser tests on a local copy | Website 32/32, languages, layout and accessibility 28/28, page order and January dates 24/24, notice 20/20 |
| Test site | Updated first. Globe, notice and count worked, no errors |
| Database connection | Production uses `livecarnivore`. `wrangler.jsonc` unchanged |
| Staging-only code, cookie notice, test keys | None in the release. The page picks the real spam-check key on the live address |
| GitHub checks | Passed, no conflicts |

## Checks on the live site

Done in the Claude app's browser on Jason's computer and by reading the public pages. **No test sign-up was sent.**

| Item | Result |
|---|---|
| Homepage | New design and title, no console errors |
| Member count | 114 people, 20 countries, 57 states and regions |
| Globe | Draws with pins. Clicking a number zooms in |
| Sign-up form | Shows, with the spam check loaded. Not submitted |
| Place search | Finds members' areas and world places |
| Languages | All 12 switch, including the notice |
| Phone size (375 pixels, simulated) | Loads, nothing runs off the side |
| Community link | Opens the forum |
| Shop | Products, prices and pictures load. Checkout not tried |
| Privacy Policy and Terms | New wording, dated December 27, 2026 |
| Search title, description, main address | Correct on all 7 pages |
| Sitemap and robots | 7 pages dated December 27. Nothing blocked |
| Can be indexed | Yes, no `noindex` on any of the 7 pages |
| Staging banner, test settings, cookie notice | None |
| Entrance and "Replay intro" | Absent, and nothing is stored |
| Partners | Same list as before |
| Public data | No emails or postal codes |
| Every published file | Matches the release |

## Outstanding

1. **"No analytics" is not accurate.** Cloudflare Web Analytics runs on livecarnivore.org, while the Privacy Policy says there are no analytics. It is added by a Cloudflare setting, not by this release or the site's code, and Claude's earlier privacy check missed it. Fix: turn it off in Cloudflare (Analytics & Logs > Web Analytics > livecarnivore.org), or correct the policy. Recommendation: turn it off.
2. **Real iPhone and Android phones have not been checked.** Only a simulated phone size was.
3. The next real sign-up will be the first one through the released version. Watch for its Discord alert.
4. Cloudflare's error log was not checked, because the dashboard was signed out.
5. In Google Search Console, resubmit the sitemap and request indexing of the homepage.
6. Separate, later: the entrance (needs Jason's second approval), the cookie notice, Arabic labels, older icons, translation review.

## Rollback

1. Cloudflare > Workers & Pages > `livecarnivore` > Deployments > three dots beside version `592bdc78` > Rollback.
2. On GitHub, open pull request 64, press Revert, and merge the new pull request.
3. Do not restore the database. That would erase sign-ups made since the release.

## Second release: the entrance is on

December 27, 2026, 1:23 AM Mountain Time (08:23:19 UTC). Authorized by Jason through pull request 65.

| | |
|---|---|
| Previous commit | `dcd8b067f1ca489938edc3a39d2094cad6bd6da7` |
| New commit | `dd3af0dcb4da2ead8092d0ab50e22480d300b7d0` ([pull request 65](https://github.com/nielsenjl/livecarnivore/pull/65)) |
| New Cloudflare version | `09ce05cf-08b5-4d36-8619-cfda18e5024b` |
| **Rollback target, entrance off** | `5cd38d91-6d94-4b2c-9545-60033c28b9d9`, then revert pull request 65 |
| Members before / after | 114 / 114 |

Only `onLiveSite` and its matching test changed. Tests: 82 of 82. On the live site, in a test browser at computer and phone size, the short entrance played on the first visit, ended by itself and did not play again after a reload. "Replay intro" played the full version and Escape skipped it. It stayed off for visitors who ask for reduced motion and on direct links to sign-up. Real phones were not checked.
