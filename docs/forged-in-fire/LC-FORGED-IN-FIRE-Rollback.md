# LIVE CARNIVORE™ Forged in Fire V2: rollback

Production needs no rollback today. Nothing was released. No database, setting, key or paid service changed, so undoing this never touches sign-ups.

Reference points:

- Production before this work: `2e41770d1bf8f1ff6d3ab6850a85cf646dfa4e8f`
- Test site before this work: `32d0057`
- V2.1, before V2.2: test site `500e1c0`, feature branch `6543d10`. To undo only V2.2 on the test site, use `500e1c0` in the steps below.
- V2, before the V2.1 wording update: test site `ba856ce`, feature branch `3134233`. To undo only V2.1 on the test site, use `ba856ce` in the steps below.

## Put the test site back

```sh
git fetch origin staging
git checkout -B staging origin/staging
git restore --source=32d0057 --staged --worktree :/
git commit -m "Test site: back to the look before Forged in Fire"
git push origin staging
```

This adds a new commit and does not erase history. First check that nobody has added newer work to `staging`.

## If it is released later and has to come back

**Fastest, no code:** Cloudflare dashboard, Workers & Pages, `livecarnivore`, Deployments, choose the version before the release, Roll back. Then do the next step too, or the next push to `main` brings the design back.

**Permanent:** open the merged pull request on GitHub, press Revert, and merge the new pull request.

**Turn off only the entrance:** set `enabled:false` in `window.LC_INTRO` at the top of `public/index.html`.

## Afterwards, check

1. The homepage opens and the globe shows pins.
2. The sign-up form appears. Do not send a test sign-up on the live site.
3. The Privacy Policy matches the version running (the older version uses Google Fonts and must say so).
