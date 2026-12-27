# Forged in Fire promotional video: export guide

December 27, 2026. **For review only. The videos have not been published or shared.**

## The videos

| File | Shape | Size |
|---|---|---|
| `LC-Forged-In-Fire-Landscape.mp4` | 16:9 | 1920 × 1080 |
| `LC-Forged-In-Fire-Portrait.mp4` | 9:16 | 1080 × 1920 |
| `LC-Forged-In-Fire-Square.mp4` | 1:1 | 1080 × 1080 |

All three are 15 seconds, 60 frames a second, H.264 MP4 with no sound track, and set up to start playing before the whole file has downloaded.

## What happens in them

| Seconds | On screen |
|---|---|
| 0 to 4.2 | Embers form the LC monogram, then LIVE CARNIVORE™, and the metal cools |
| 4.2 to 5.1 | Everything holds still with "Live Carnivore. Live Bold.™" |
| 5.1 to 8.8 | The logo burns away to embers and reveals the redesigned homepage |
| 8.8 to 12.9 | The globe turns |
| 12.9 to 15 | "Put your pin on the map." and "LiveCarnivore.org" |

## How it was made

The script opens the redesigned homepage from this repository on the computer that runs it, moves the page's clock forward by a fixed amount, takes a picture, and repeats 900 times. Nothing is screen-recorded, so there are no dropped frames.

**Same as the website:** the entrance animation file, logo, lettering, slogan, homepage, colours, fonts and globe.

**Different from the website, for the film only:**

- The full-length entrance plays in all three shapes. On real phones it is shorter.
- The still moment is 0.4 seconds longer so the slogan can be read, and the page plays 4% slower than live.
- Portrait and square place the headline above the globe and leave out some text and the homepage buttons. The top bar, with its "Join the map" button, stays.
- Hidden: test banner, skip button, map search and zoom buttons, partner strip and everything lower on the page.
- Globe place names are in English only. On the website, some countries also show their local name.

## Membership data

The pins and totals are the real ones from livecarnivore.org when the video was made: **114 people, 20 countries, 57 states and regions**. No test sign-ups or sample pins are used. The script keeps only the already-rounded public position, country and state of each pin. It drops names, social handles, cities and dates before the page sees them.

The totals will go out of date. Render again just before posting, or use `--no-pins` for a clean globe. A clean globe also shows zero members, so the totals are hidden in that version.

## Map credit

The last screen has one small line: "Map data © OpenStreetMap contributors, OpenMapTiles". The licence of the map data asks for this credit. It is not a watermark. Please keep it, or put the same credit in the post.

## Make them again

From the repository folder, with Node 22, ffmpeg and internet access:

```sh
npm i --no-save playwright && npx playwright install chromium
node tools/promo-video/render.mjs                     # all three
node tools/promo-video/render.mjs portrait            # one shape
node tools/promo-video/render.mjs --still 4.6 --still 14.5   # quick pictures to check first
node tools/promo-video/render.mjs --no-pins           # clean globe
```

Files are saved in `promo-video-out`, which Git ignores.

| To change | Edit |
|---|---|
| Slogan | `LC_INTRO.tagline` in `public/index.html` |
| Logo | `public/forged-logo.webp`, plus the forging path in `public/forged-intro.js` if the shape changes |
| Homepage words or colours | The website itself; the video follows |
| Length, closing words, sizes | The settings at the top of `tools/promo-video/render.mjs` |
| Layout of each shape | `tools/promo-video/promo.css` |

If the script says the globe did not finish loading, the computer can't reach `tiles.openfreemap.org` or `cdn.jsdelivr.net`.

## Kept apart from the website

The script and its stylesheet are in `tools/promo-video/`. Cloudflare serves only `public/`, so none of this reaches visitors. The videos are not stored in the repository.

## Before posting

1. Jason and the independent reviewer approve the videos.
2. The new homepage is live. The videos show a design that visitors can't see on livecarnivore.org yet.
3. The slogan is still provisional. If it changes, render again.
4. Render again if the member totals have moved on.
