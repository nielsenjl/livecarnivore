# LIVE CARNIVORE™ Forged in Fire V2: build and tests

Tested December 27, 2026. There is no build step: the site is plain files plus the existing Worker.

"Local copy" below means the real site code running on a test machine with a temporary database and stand-ins for outside services (map tiles, spam check, town lookup). "Test site" means the deployed staging site.

## Results

| Check | Result |
| --- | --- |
| Repository tests | 70 of 70 pass, on the development branch and on the test-site version |
| Translations | 0 missing in all 12 languages |
| Features, local copy | 31 of 31 pass |
| Entrance, local copy | 29 of 29 pass |
| Layout and accessibility, local copy | 28 of 28 pass |
| Sign-up on the test site | Pass, with a made-up person in Nuuk, Greenland (no postal code), saved to the test database only |
| Real map tiles on the test site | Pass by eye at 1920, 1440, 1024 and 390 wide |

The layout check and the speed runs are from the first review version (`f0edf48` and just before it). The repository, feature and entrance tests were run again after the entrance was smoothed.

**Features covered:** sign-up with a ZIP and without a postal code, consent required, changing a pin with the edit code, asking for a new code, no email or ZIP in public data, pins rounded to the half-degree grid, counters, filters, search, drag, zoom, language switching, no map library, no 3D support, giveaway entry, shop products.

**Entrance covered:** every way of ending it, no click-through to the page, no replay, reduced motion, blocked storage, missing or slow logo, missing script, no canvas, no JavaScript, German Skip label, phone on its side, off on livecarnivore.org.

## Accessibility

- Automated check (axe, WCAG 2.2 AA plus best practice) on 8 pages at 2 widths: 0 violations.
- The tool asked for a person to check two things: text over gradients (the solid colour pairs measure well above the limit, see the Design System document), and two labels on the map and countdown that were there before.
- No sideways scrolling in 12 languages at 12 widths from 320 to 1440.
- Keyboard: focus ring visible, entrance ends on Tab or Escape.
- Not done: a screen-reader session with a person.

## Speed, before and after

Lighthouse on the local copy, with 3D turned off because the test machine has no graphics card. These are lab numbers for comparison, not what visitors measured.

| Page | Before | After | Main content shown | Layout movement (lower is better) |
| --- | --- | --- | --- | --- |
| Home, phone (3 runs) | 74 to 75 | 90 to 91 | 2.9–3.0 s, now 2.7–2.8 s | 0.29–0.31, now 0.06 |
| Home, desktop (3 runs) | 99 | 98 to 99 | 0.6 s, same | 0.055, now 0.077 |
| About, phone | 100 | 100 | 1.4 s, now 1.5 s | 0.017, now 0 |
| Shop, phone | 87 | 99 | 1.4 s, now 0.8 s | 0.26, now 0.07 |
| Giveaway, phone | 98 | 100 | 1.4 s, now 0.8 s | 0.09, now 0 |
| Privacy, phone | 99 | 100 | 1.4 s, now 0.8 s | 0.06, now 0 |

- **Phone main content misses the 2.5 s target** in this slow-phone lab test (2.7–2.8 s). It was already missing it before.
- The remaining homepage movement seen in a slow-phone check comes from the "Staging" banner pushing the page down. The live site has no such banner.
- Lighthouse accessibility and best-practice scores stay at 100. Its search score is lower on the test copy because the copy blocks indexing.
- Download on phone home: 527 KB before, 493 KB after. On desktop it reads 802 KB, because the shorter page now brings the 309 KB community picture close enough to load early.
- Page file: 34.7 KB before, 37.3 KB after, plus 3.4 KB for `theme.css` (compressed).

### Entrance on and off

| | Entrance on | Entrance off |
| --- | --- | --- |
| Home phone score | 90 to 91 | 90 |
| Home desktop score | 98 to 99 | 98 |
| Main content, phone | 2.7–2.8 s | 2.8 s |
| Extra download | 47 KB | 0 |
| Layout movement | same | same |

### Entrance smoothness

Longest freeze while something was moving, on a test machine without a graphics card:

| | First version | Now |
| --- | --- | --- |
| Normal speed | 0.25 s, during the forging | under 0.07 s |

The globe's start still takes about a quarter of a second, but now happens while the picture stands still. Smoothness on real devices has to be judged by eye.

## Screens

Screenshots at 1920x1080, 1440x900, 1024x768, 768x1024, 430x932, 390x844 and 375x812, before and after, are in the review package. They use stand-in map tiles, so coastlines are simplified, with some land missing near West Africa. The `real-map` folder shows the true map from the test site.

The two recordings are rendered frame by frame from the site's own code at 30 frames a second. They show the design and timing exactly, but they are not proof of smoothness on a real device.

## Could not be validated

- Safari, Firefox and Edge: none was available. Edge shares Chrome's engine, but it was not run.
- Real iPhones and Android phones. Phone results are Chrome imitating a phone.
- Smoothness of the entrance and globe on real graphics hardware.
- Speed for real visitors (Core Web Vitals field data, including response to taps).

## Repeat the checks

```sh
node --test tests/*.test.mjs
npm install --no-save jsdom && node tools/i18n-extract.mjs
```
