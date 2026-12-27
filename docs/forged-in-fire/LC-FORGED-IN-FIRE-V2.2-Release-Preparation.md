# LIVE CARNIVORE™ Forged in Fire V2.2: release preparation

December 27, 2026. **Nothing has been released.** livecarnivore.org still runs `2e41770`.

## Assessment

**NO-GO today. GO once the three items below are done.** No code defect found so far stands in the way.

### Release blockers

| # | Blocker | Who |
|---|---|---|
| 1 | Written approval to release, naming whether the entrance is on or off | Jason |
| 2 | A look at the test site on a real iPhone (Safari) and a real Android phone. The new design has never been opened in Safari or on a real phone | Jason, about 10 minutes |
| 3 | Approval of the policy wording below, and whether to announce the change on the homepage | Jason |

ChatGPT should also look at the wording changes made after its review (`186923b` to `5b8555a`). They touch the Privacy Policy, Terms and sitemap only.

### Not blockers: future improvements

- Arabic place names on the globe, older icons and community pictures, more translation work (all deferred by Jason)
- Cookie choice for EU and UK visitors (see decision C)
- Renewal reminder before a pin expires; first one due November 2028
- Three extra sign-up questions
- Giveaway prize still says "announced soon"
- Speed data from real visitors, a screen-reader test, Firefox and Edge

## 1. Versions and differences

| | Commit |
|---|---|
| Production now (`main`) | `2e41770d1bf8f1ff6d3ab6850a85cf646dfa4e8f` |
| Code ChatGPT reviewed | `186923be2358959bf81c0e7cf75fdf0bf55028d0` |
| **Release candidate, website code** | `5b8555a2fb6ccb4269c14a57a8008dca043ad762` |

Release from **`claude/forged-in-fire`**, never from `staging`. The branch starts exactly at the current `main` and merges without conflicts. The live pages match `main`, apart from a small script Cloudflare adds itself.

**Changed since ChatGPT's review**

- Privacy Policy: the animation note is described as "if our opening animation has played for you", so it is true with the entrance on or off.
- Privacy Policy: a new line says Discord alerts are not deleted automatically.
- Terms: "until you ask us to remove them" now also mentions deletion after 24 months.
- `sitemap.xml`: page dates updated from December 17 and 18 to December 27.

**On the test site but not in the release**

| Difference | Why |
|---|---|
| Cookie notice, "Cookie settings" link and time-zone check for the Impact script | Older, unreleased preview (pull request 58) |
| Affiliate disclosure in the homepage and About page footers, and one line in the Terms | Same preview |
| Matching Privacy Policy wording and 5 extra texts in each language | Same preview |
| Orange "Staging" banner, spam-check test keys, giveaway test mode, blocked from search | Switched by web address or test settings. They do not appear on livecarnivore.org |

Server code, tests, tools, styles, animation and settings files are the same on both.

**The live site compared with the release:** the new design, wording and World Carnivore Month section, 24-month deletion, one added public value (`giveaway` target and end date), and self-hosted fonts instead of Google Fonts. No new table or column, setting, secret or paid service.

## 2. Privacy

| Policy says | Checked against the code |
|---|---|
| 24 months from joining or the last own update, then automatic deletion | Matches `purgeExpired`, run every 15 minutes |
| Visiting does not extend it | Matches. Only a sign-up or an update with the edit code sets the date |
| Recovery copies for up to 30 days | Matches Cloudflare's documented limit: 7 days on the free plan, 30 on paid |
| Sign-up alerts on Discord show only public details | Matches |
| Edit-code alerts can include the email address | Matches |
| Giveaway alerts carry no email or handle | Matches |
| Discord alerts are not deleted automatically | Added now. It was true but not stated |
| Animation note in the browser | Matches with the entrance on or off |

This is a comparison with the code, not legal advice.

**Decisions for Jason**

- **A. Policy wording.** Approve the four changes listed in section 1. Recommendation: approve.
- **B. Telling members.** The policy promises to make significant changes clear on the site *before* they take effect. For the members on the public map today the new limit is about a month shorter than the old promise, but updating a pin now restarts the 24 months. Recommendation: treat it as a clarification, with the new policy date and the homepage line "deleted automatically 24 months after you join or last update it". The more cautious choice is a short homepage notice a week or two before release.
- **C. Cookie choice.** The live site already loads the ThermoWorks/Impact script for everyone, including EU and UK visitors, without asking first. The release does not change that. EU and UK rules generally expect consent first. Recommendation: release V2.2 as it is, then the finished cookie notice as its own small release soon after.
- **D. Old Discord alerts.** When someone asks to be deleted, also delete their alerts by hand. Recommendation: do this from now on, and clear alerts older than 90 days now and then.

## 3. Tests

- Release candidate: **81 of 81 passed**. Test site version: **81 of 81 passed**.
- Pretend live address in a test browser, desktop and phone size: **24 of 24 passed**, with the entrance off and on, and all pages open to search engines.
- Cloudflare's build tool, practice mode only: production connects to the `livecarnivore` database and has none of the test settings.
- Not repeated, because the code did not change: the wider V2.2 browser, language, accessibility and speed checks. See the V2.2 report.

## 4. Member data

- Production uses database `livecarnivore` (`d1d32220…`). The test site uses `livecarnivore-staging` (`3a99ef71…`). A release moves code, never rows. No script in the repository copies between them.
- There is no migration, and no existing table is changed.
- The new cleanup job is the only new code that deletes members. It removes pins older than 24 months. The site's first version dates from December 12, 2026, and the public map's 114 pins were added December 12 to 26, so nobody is due before December 2028. Hidden pins could not be seen, but the same cutoff applies.
- Production's database was not opened. Only the public list was read.

## 5. Search engines

| Check | Result |
|---|---|
| `robots.txt` | Allows everything and points to the sitemap. Same as live |
| Sitemap | All 7 public pages, live addresses only |
| Canonical addresses | Correct on all 7 pages |
| Blocked from search on the live address | None of the 7 pages. Only the "page not found" page, on purpose |
| Test site | Every page checked says `noindex, nofollow`. The rule names only the test address |
| Title, description, structured data | Approved title and description. Valid |
| `http://` and missing pages | Redirects to `https://`. Missing pages return 404 |

Google can take days or weeks to show the new title and may choose its own wording.

## 6. Entrance switch

It is **off**: `onLiveSite:false`. With it off, livecarnivore.org shows no entrance and no "Replay intro" link, and stores no note.

The change that turns it on is ready but not applied: `turn-on-live-entrance.patch`. It changes one word in `public/index.html` and the test that guards it. Applied to a separate copy, all 81 tests passed, and the short entrance played once on the pretend live address.

```sh
git apply docs/forged-in-fire/turn-on-live-entrance.patch
```

Recommendation: release with it off, check the live site, then turn it on as a second small release. If something goes wrong, the cause is then clear.

## 7. Rollback

Not rehearsed on production, because that would change production. The steps follow Cloudflare's current documentation.

1. **Fastest, about a minute.** Cloudflare > Workers & Pages > `livecarnivore` > Deployments > three dots beside the version from before the release > **Rollback**.
2. **Then make it stick.** On GitHub, open the merged pull request, press **Revert** and merge the new one. Otherwise the next change to `main` brings the release back.
3. **Check** that the homepage, globe and sign-up form open, and that the Privacy Policy is the December 26 version.

Only the entrance: set `onLiveSite:false` again and release that.

Rolling back does not touch members. People who joined after the release stay on the map. **Do not restore the database to undo a design problem**: that would erase every sign-up made since. Cloudflare's database recovery (7 days on the free plan) is only for damaged data.

Roll back if the homepage or globe does not open, sign-ups fail, an email address or exact location is visible, or the pin count drops without a removal request.

## 8. Production deployment instructions, for approval

Do not start before Jason's written approval. Claude can do every step except those marked Jason.

**Before**

1. Confirm `main` is still `2e41770`. If not, bring the changes in and test again.
2. Set "Last updated" in the Privacy Policy and Terms to the release day, run `node tools/sitemap.mjs`, and commit. Update the test site.
3. Only if approved: apply the entrance patch.
4. Run `node --test tests/*.test.mjs`. Expect 81 passes.
5. **Jason:** in Cloudflare > `livecarnivore` > Deployments, note the current version. That is the rollback target.
6. Write down the time and the public pin count.

**Release**

7. Open a pull request from `claude/forged-in-fire` to `main`. Check that `wrangler.jsonc` is not in the changed files.
8. Squash and merge. This publishes the site; there is no second button. Do not merge `staging`, pull request 58, or any automatic Cloudflare pull request that renames the Worker.
9. Wait for the `Workers Builds: livecarnivore` check to pass. If it fails, the old site normally stays up.

**After, look only. Never send a test sign-up on the live site.**

10. Homepage on a computer and a phone: new title, globe, pins, no "Staging" banner.
11. Pin count is the same as in step 6 or higher. The public list shows no emails or postal codes.
12. Open About, Giveaway, Rules, Shop, Privacy and Terms, and switch language once.
13. `robots.txt`, `sitemap.xml` and page headers: no `noindex`.
14. Entrance: absent if off. If on, it plays once and not after a reload.
15. Wait for the next real sign-up to appear on Discord. Check Cloudflare > Observability for errors after an hour and the next day.
16. **Jason:** in Google Search Console, resubmit the sitemap and request indexing of the homepage.

**To approve, Jason can write:** "I approve releasing V2.2 to livecarnivore.org with the entrance off. I approve the policy wording and option B as recommended."
