# livecarnivore.org: what to fix before January 1

December 14, 2026. For Jason, to hand to Claude in the site's project folder.

These are instructions for an AI assistant working in the livecarnivore.org
repository. Read the whole file before changing anything. It was written from
the public side of the site only: the four pages, `i18n.js`, `robots.txt`,
the response headers, DNS, and the public sign-up list at `/api/carnivore`,
all as served on December 14, 2026. Nothing was submitted to the form and
nothing behind the API was tested. Read the repository first and adjust each
step to what is really there.

The checks come from the checklist Christian uses on his own sites. Where an
item is his house preference and not a real defect, it says so.

Steps marked **Jason** need a person: a Cloudflare setting, an account or a
decision. Stop and ask for those. Do not invent them.

## Already good, keep all of it

- The sign-up list sends no email addresses. All 49 pins on file are rounded
  to half a degree, as the page says.
- Bot check, hidden trap field, and a sign-up limit per connection.
- Every form field has a real label. The FAQ uses `<details>`.
- User text goes through `esc()` before it reaches `innerHTML`.
- No cookies, no analytics, no ad scripts. Sponsor links carry
  `rel="sponsored"`.
- Canonical link on all four pages. `/index.html` and `/about` redirect.
- Preview image is 1200 by 630 with alt text.
- Brotli is on. A made-up address returns a real 404 status.
- Nothing scrolls sideways at 320px wide.
- The copy reads at grade 5.2 (home) and 5.4 (about). The health answers give
  both sides and say when to see a doctor.
- The privacy page opens with a short version and names every outside service.
- The globe has a plain fallback message when it can't draw.

## What was found

| # | Finding | Evidence |
| --- | --- | --- |
| 1 | Plain `http` is served, not redirected | `http://livecarnivore.org/` and `http://www.livecarnivore.org/` both return 200. A sign-up form that takes an email should never load over `http`. |
| 2 | `www` is a second copy of the site | `https://www.livecarnivore.org/` and `/about/` return 200 with no redirect. |
| 3 | No security headers | No `Strict-Transport-Security`, `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` or `Permissions-Policy` on any response. |
| 4 | A pin can be changed with only an email address | The page says "sign up again with the same email to change it". If that is all the server checks, anyone who knows a person's email can replace their name and social handle, or sign up someone who never asked. Confirm in the code. |
| 5 | `robots.txt` has no rules | It holds only Cloudflare's content-signals comment block. No `User-agent`, no `Sitemap` line. |
| 6 | No `sitemap.xml` | 404. |
| 7 | The 404 page is empty | Status 404 with a zero-byte body. A visitor sees a blank browser error. |
| 8 | No structured data | No JSON-LD on any page. The home page has ten visible questions and answers with no `FAQPage` block. |
| 9 | Titles and descriptions | Five titles use the long dash. The home title is 66 characters and its description 196 (aim for 50 to 60 and 150 to 160). `og:site_name` says "World Carnivore Month" while the brand is "Live Carnivore". |
| 10 | Share tags thin on inner pages | About has `twitter:card` and `twitter:creator` only, and no image size or alt. Privacy and Terms have no Open Graph tags. |
| 11 | "2027" is typed into the share title and the share image | It will be stale on February 1. |
| 12 | Icon files missing | The only icon is an SVG written into the `<link>` tag. `/favicon.ico`, `/apple-touch-icon.png` and a web manifest all return 404. |
| 13 | Code loaded from outside hosts with no integrity check | MapLibre script and stylesheet from jsDelivr, flag images from jsDelivr, fonts from Google. None has an `integrity` attribute. This page takes personal details. |
| 14 | 20KB of styles and 35KB of script sit inside the HTML | One `<style>` block, one inline `<script>`, six `style=""` attributes. They can't be cached apart from the page and they force a loose security policy. |
| 15 | Nothing is cached | Every file, including `og.png` and `i18n.js`, sends `max-age=0, must-revalidate`. |
| 16 | The map library blocks the page | `maplibre-gl.js` is 225KB compressed and loads without `defer`. `i18n.js` and two outside stylesheets load in the head. |
| 17 | No DMARC record, SPF covers inbound routing only | MX points at Cloudflare Email Routing. SPF lists Cloudflare alone. There is no `_dmarc` record. Replies sent as `contact@livecarnivore.org` from another mailbox are likely to land in spam. |
| 18 | No skip link | None of the four pages has one. |
| 19 | Phone header | At 320px the bar is 91px tall on two rows. The link row is 515px wide inside 284px with the scrollbar hidden, so Sponsors and About are off screen with no hint they exist. |
| 20 | Small tap targets | Footer links are 21 to 22px tall. The "X" links in Resources are 11px wide. The floor is 24 by 24. |
| 21 | Weak focus on form fields | `input:focus, select:focus { outline: none }` leaves only a border color change. |
| 22 | One low-contrast color | `--twine` (`#9C7B5B`) on the paper color measures 2.7 to 1. It is used for 13px text in the search results. Text needs 4.5 to 1. |
| 23 | Heading order | Resource names are `h3` under category headings that are also `h3`. |
| 24 | All type sizes are in `px` | 82 `font-size` declarations in `px`, none in `rem`. The page ignores a visitor's browser text size. |
| 25 | Copy that disagrees with the privacy page | Home says "We never sell or share your information." The policy says the postal code goes to two lookup services and that information may be shared when the law requires it. |
| 26 | The policy and terms describe a shop | Both name Fourthwall. No shop is linked from any page. |
| 27 | Two British spellings and one hype phrase | "licences" in Terms, "enquiries" on About, "game changer" on About. |
| 28 | Demo mode works on the live site | Adding the demo flag to the address shows sample pins and sample sponsors on livecarnivore.org itself. |
| 29 | Health claims have no links | The 2021 survey is named but not linked. No page says who wrote the health answers or when they were last checked. |
| 30 | One page carries everything | "What is World Carnivore Month" is the search phrase most likely to bring strangers, and it has no page of its own. |
| 31 | No `llms.txt`, no accessibility page, no copyright line | All three are on Christian's checklist. |
| 32 | Search Console not visible | The domain was registered December 12, 2026. No verification record is in DNS. It may be verified another way. |

Not tested: Lighthouse scores, a screen reader pass, the globe with a
keyboard, the sign-up flow end to end, and anything on the server.

## Ground rules

- Keep the look. This is plumbing, not a redesign.
- Work on a branch. Check each phase on a preview deploy before it goes live.
- Do the phases in order. Phases 1 to 3 matter before January 1. The rest can
  follow.
- Ask Jason before any change in the Cloudflare dashboard or DNS.
- Privacy and Terms are legal pages. Show Jason any wording change before it
  ships, and change the "Last updated" date only when the text changes.
- Add no promise about rankings, health results or response times.
- After each deploy, check the live site with `curl`, not the repo.

## Phase 1: one address, over https

1. **Jason:** in Cloudflare, SSL/TLS, Edge Certificates, turn on **Always Use
   HTTPS**.
2. **Jason:** add a redirect rule: host `www.livecarnivore.org` goes to
   `https://livecarnivore.org` plus the same path, status 301.
3. Check all four:

```bash
for u in http://livecarnivore.org/ http://www.livecarnivore.org/ \
         https://www.livecarnivore.org/ https://www.livecarnivore.org/about/; do
  curl -s -o /dev/null -w "$u %{http_code} %{redirect_url}\n" "$u"
done
```

   Each should print 301 and an address that starts with
   `https://livecarnivore.org/`.

## Phase 2: who may change a pin

Read the sign-up handler first. If a second sign-up with a known email
overwrites the first with no proof, fix it one of these ways and let Jason
pick:

- **Confirm by email.** A changed pin is held until the owner clicks a link
  sent to that address. The link carries a random token that expires in a day
  and works once. This needs a way to send mail (see phase 7).
- **An edit code.** Show a random code once, right after sign-up, and ask for
  it on any change. No mail needed. People will lose it, so removal by email
  stays as the fallback.

Either way:

- The server should answer the same thing whether or not the email is already
  on file, so the form can't be used to test who has signed up.
- A new sign-up by someone else's email is the same problem. With the email
  link, a pin shows only after the click.
- Update the home page text, the FAQ answer "Who can see my sign-up?" and the
  privacy page so they describe the new flow.

Also ask Jason, since none of it shows from outside:

- Is there a quick way to hide a pin with an offensive name or handle? Traffic
  peaks on January 1.
- Is the sign-up database backed up or exported on a schedule?

In the same pass, make demo mode work only on `localhost` and preview hosts,
not on `livecarnivore.org`.

## Phase 3: headers, and getting code out of the HTML

The site looks like Cloudflare Pages or Workers static assets. If so, the
headers go in a `_headers` file in the publish folder. Check the repo and use
whatever it really deploys with.

1. Move the `<style>` block to `/styles.css` and the inline script to
   `/site.js`. Link both with a version: `styles.css?v=1`, `site.js?v=1`. Bump
   the number on every page each time the file changes.
2. Replace the six `style=""` attributes with classes. Two are built inside
   script strings; the bar width can be set with `element.style.width` after
   the row is created, which a strict policy allows.
3. The Turnstile tag calls a global `onTurnstile`. Keep that function global
   in `site.js`.
4. Self-host the outside code so the policy can stay short:
   - `maplibre-gl.js` and `maplibre-gl.css` at the pinned version, in
     `/vendor/`, loaded with `defer`. Its license file travels with it.
   - The two font families as `woff2` in `/fonts/`, with `@font-face` in
     `styles.css`, `font-display: swap`, and the SIL license file beside them.
     Preload the body font with `crossorigin`.
   - The flag images in `/flags/`.
   - Then take the Google Fonts and jsDelivr sentences out of the privacy
     page, with Jason's approval.
5. If anything stays on a CDN, give it `integrity` and
   `crossorigin="anonymous"`.
6. Add the headers. Start the policy as report-only, load every page with the
   browser console open, fix what it reports, then enforce it.

```
/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), microphone=(), camera=()
  Strict-Transport-Security: max-age=300
  Content-Security-Policy-Report-Only: default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; font-src 'self'; img-src 'self' data: blob: https:; connect-src 'self' https://tiles.openfreemap.org https://api.zippopotam.us https://nominatim.openstreetmap.org https://photon.komoot.io; frame-src https://challenges.cloudflare.com; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'

/styles.css
  Cache-Control: public, max-age=2592000, must-revalidate
/site.js
  Cache-Control: public, max-age=2592000, must-revalidate
/i18n.js
  Cache-Control: public, max-age=2592000, must-revalidate
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
/vendor/*
  Cache-Control: public, max-age=31536000, immutable
/flags/*
  Cache-Control: public, max-age=31536000, immutable
```

   Notes on that block:
   - The policy is a starting point, not a tested one. MapLibre draws with
     workers made from `blob:` addresses and may write inline styles on its
     own elements. The map tiles may also come from more than one host. Let
     the report-only pass tell you what to add.
   - HTML keeps its current `max-age=0, must-revalidate`. That is right for
     pages, because the page carries the versioned links.
   - `i18n.js` and the language files need `?v=N` too once they cache.
   - Never replace a cached file under the same name. Change the version or
     the file name.
   - **HSTS:** start at `max-age=300`. After a few days with nothing broken,
     raise it to a day, a month, then a year. Add `includeSubDomains` only
     when every subdomain is on https.
7. Check:

```bash
curl -sI https://livecarnivore.org/ | grep -iE "strict-transport|content-security|nosniff|referrer|permissions|frame-options"
curl -sI https://livecarnivore.org/styles.css | grep -i cache-control
```

## Phase 4: files search engines and browsers ask for

1. `robots.txt`: keep Cloudflare's comment block if Jason wants the content
   signals, and add real rules under it:

```
User-agent: *
Allow: /

Sitemap: https://livecarnivore.org/sitemap.xml
```

   **Jason:** Cloudflare can also manage this file from the dashboard. If that
   setting is on, it may overwrite the repo's copy. Check which one wins.
2. `sitemap.xml` with the four pages and a true `lastmod` for each. Add a
   small script or commit hook that updates `lastmod` only when a page's
   title, description or main content changes.
3. A real `404.html`: same header and footer, one line saying the page isn't
   here, links to the map and the questions. Use `noindex, follow`, no
   canonical, no JSON-LD, and links that start with `/`.
4. Icons from the existing mark: `/favicon.svg`, `/favicon.ico` (32px),
   `/apple-touch-icon.png` (180px), `/android-chrome-192x192.png`,
   `/android-chrome-512x512.png`, and `/site.webmanifest` with the paper
   color. Link them on all pages in place of the inline icon.
5. `/llms.txt`: a short markdown map of the site. One line on what the site
   is, then the four pages and the contact address. Plain wording.
6. **Jason:** verify the site in Google Search Console and Bing Webmaster
   Tools, and submit the sitemap in both. The domain is two days old, so this
   is the fastest way to get found before January.
7. Optional: an IndexNow key file and a ping after each deploy.

## Phase 5: head tags and structured data

1. Titles: take out the long dash and keep them to 50 to 60 characters, brand
   beside the search phrase. For example
   `World Carnivore Month 2027 Map | Live Carnivore` (47 characters).
2. Home description: cut to 150 to 160 characters, and make `og:description`
   and `twitter:description` say the same thing.
3. `og:site_name`: "Live Carnivore" on every page.
4. About: add `og:site_name`, `og:locale`, image width, height and alt, and
   `twitter:title`, `twitter:description`, `twitter:image`.
5. Privacy and Terms: add the basic Open Graph set.
6. Add `<meta name="robots" content="index, follow">` and
   `<meta name="color-scheme" content="light">` to each page.
7. The year: either build the title and `og.png` from one setting, or put a
   February 1 reminder in the repo's README to change them.
8. JSON-LD. List only profiles that exist. Jason confirms the names:
   - Home: `WebSite`, and an `Organization` with a stable `@id`
     (`https://livecarnivore.org/#org`), name, url with the trailing slash,
     a logo PNG and `sameAs`.
   - Home: `FAQPage` with the ten questions. Each answer must match the
     visible text word for word. Build it from the same source as the HTML if
     you can, so the two can't drift.
   - About: `ProfilePage` with a `Person` (name, the X profile in `sameAs`),
     tied to the organization as founder.
   - Do not mark the month up as an `Event` with Live Carnivore as organizer.
     The site says it isn't the official organizer.
   - Check all of it with the Schema.org validator.

## Phase 6: accessibility

1. Skip link as the first element in `<body>` on every page, visible on focus,
   pointing at `<main id="main" tabindex="-1">`. The home page's `main` is
   `id="top"` today; keep `#top` working for the brand link.
2. Phone header: get it to one row, or make the second row honest. The simple
   fix is a menu button below 980px that opens the six links as a list. If the
   scrolling row stays, show its scrollbar or a fade at the right edge so
   people can tell there is more.
3. Tap targets: give footer links padding so each is at least 24px tall and
   8px from its neighbor. Give the short Resources links (`X`) a minimum width
   of 24px.
4. Focus on form fields: keep a visible ring. Remove the two `outline: none`
   rules, or replace them with
   `outline: 3px solid var(--blood); outline-offset: 2px`.
5. Contrast: darken `--twine` where it is used for text, or use `--ink-soft`
   there (6.2 to 1 on paper).
6. Headings: category headings stay `h3`; the names under them become `h4`
   with the same look.
7. Type sizes: convert `font-size` from `px` to `rem` (16px is 1rem), and
   don't set a size on `html`. For the fluid headings, mix `rem` and `vw` so
   zoom still works, for example `clamp(2.75rem, 1.5rem + 5vw, 4.75rem)`.
8. Add `text-wrap: balance` to headings.
9. Bullet lists with `list-style: none` (the join points) get `role="list"`.
10. An accessibility page is optional for a personal site in the US, but cheap:
    say the site aims for WCAG 2.2 AA, give the contact address, and date it.
    Never write "fully accessible".
11. Run Lighthouse, axe and WAVE on each page, tab through the whole home page
    with the keyboard, and do one VoiceOver pass. Pay attention to the globe,
    the search box and the language picker. The "Who's in" table is the
    non-map route to the same data, so make sure it is reachable and complete.

## Phase 7: email

1. **Jason:** how are replies sent today? If they go out from Gmail or
   another mailbox as `contact@livecarnivore.org`, that sender has to be in
   SPF and has to sign with DKIM for the domain.
2. Add a DMARC record that only watches at first:
   `_dmarc.livecarnivore.org TXT "v=DMARC1; p=none; rua=mailto:contact@livecarnivore.org"`.
   After a few weeks of clean reports, move to `quarantine`.
3. If phase 2 uses confirmation mail, pick the sending service first and set
   up its SPF and DKIM records before launch.

## Phase 8: copy

1. Home, join points: change "We never sell or share your information" to
   match the policy, for example "We don't sell your information or share it
   for advertising."
2. Home FAQ and the policy's short version say the postal code stays private.
   It is also sent to two lookup services, which the policy explains further
   down. Add a few words in the short version so nobody feels misled.
3. Shop: if there is no shop yet, take the Fourthwall paragraphs out of
   Privacy and Terms until there is. A policy should describe what the site
   does today. **Jason** decides.
4. Spelling: "licences" becomes "licenses", "enquiries" becomes "inquiries".
5. About: "it's been a game changer" reads like ad copy. Say what changed.
6. Health answers: link the 2021 survey (Lennerz and others, *Current
   Developments in Nutrition*) and one mainstream source for the cholesterol
   answer. Add a line with who wrote the answers and the date they were last
   reviewed. Search engines hold health pages to a higher bar, and the site is
   new.
7. Footer: add a copyright line with the year and the owner, and use the same
   footer on all four pages. Fill the year from `site.js`.
8. Check the pages for the long dash and for any mention of how the site was
   built before each push.

## Later, after January 1

- **A page for the main question.** `/world-carnivore-month/` answering what
  it is, when it is, who started it, and how to take part, 600 words or more,
  linked from the home page. Do the same for the FAQ and the resources once
  each has enough to stand alone. Don't publish thin pages.
- **Languages.** Translations run in the browser from a saved choice, so
  search engines only see English. If visitors from Spanish or Portuguese
  speaking countries matter, real pages at `/es/` and `/pt/` with `hreflang`
  links are the way to be found in those languages.
- **Dark mode.** Christian's sites follow the system setting. The paper look
  is the brand here, so this is a choice, not a fix.
- **Load the globe late.** The first screen is text. The map library could
  load after the page is drawn, or when the globe scrolls into view on phones.

## When done

Report to Jason, per phase: what changed, what was checked and how, and what
is still waiting on him.
