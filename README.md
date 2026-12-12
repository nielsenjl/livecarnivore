# Live Carnivore

[LiveCarnivore.org](https://livecarnivore.org) is a year-round carnivore resource and community map for World Carnivore Month. The public website lives in `public/`. This file is the shared working guide for Jason, Claude and ChatGPT.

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
| Worker routes and static assets | [src/worker.js](src/worker.js) |
| Registration and public participant responses | [src/api/carnivore.js](src/api/carnivore.js) |
| Sponsor data | [src/api/sponsors.js](src/api/sponsors.js) |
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
- Publish approximate pins on a one-degree grid. Keep city hidden unless the current submission explicitly opts in. Names and social handles are optional. Keep the age and consent check separate from city sharing.
- The Worker adds the integer show_city column on first use with a default of zero. Existing rows keep their private data. Test both a fresh database and an upgrade before release.
- Update signup copy, FAQ, privacy policy, terms and applicable dates alongside behavior changes. If a rollback is needed, preserve the public response filtering. Reverting to the previous API could republish private fields.

## Checks before release

Run the local regression tests with Node.js 24. They use in-memory SQLite and synthetic lookup data.

```sh
node --test tests/*.test.mjs
```

On staging, use the demo query `?demo=1` to review the map on a phone and desktop. Use the regular staging page for a synthetic signup. Check city hidden, city shared, then city hidden again. Verify list, search, popups and both API responses. Confirm the map loads, consent is required, and the browser console is clear. Record the results in the pull request.
