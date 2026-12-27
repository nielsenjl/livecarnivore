# LIVE CARNIVORE™ Forged in Fire: design system

One file, `public/theme.css`, holds the colours, fonts and shared styles for every page. Page files only add layout. Change a value there and it changes everywhere. The only colours kept elsewhere are the globe's (`var C` in `public/index.html`, because the map engine needs them in script) and the entrance's (`public/forged-intro.js`).

## Colours

| Name | Value | Used for |
| --- | --- | --- |
| Obsidian | `#090808` | Page background |
| Carbon | `#110E0D` | Deeper panels |
| Charred oak | `#211712` | Raised panels |
| Forged bronze | `#432414` | Background warmth, globe depth |
| Aged copper | `#8C4928` | Card edges |
| Deep ember | `#A83216` | Text selection, glow, never text |
| Molten copper | `#E85D16` | Glow and sparks |
| Firelight | `#FFAE67` | Buttons, links, emphasis |
| Golden ember | `#FFCA88` | Hover and keyboard focus ring |
| Natural bone | `#F5F1E8` | Main text |
| Warm sand | `#D8C3AA` | Second-level text |

Four extra shades were needed: card surface `#1A1310`, form box `#0D0B0A`, form box edge `#A8663F` and error text `#FF9C7D` (Deep Ember is only 3.0:1 on the background, too dark to read as text).

### Contrast (WCAG 2.2 AA needs 4.5:1 for text, 3:1 for control edges)

| Pair | Ratio |
| --- | --- |
| Natural bone on obsidian | 17.7 |
| Warm sand on obsidian / charred oak | 11.7 / 10.3 |
| Firelight on obsidian / charred oak | 11.0 / 9.6 |
| Error text on carbon | 9.4 |
| Form box edge on carbon | 4.2 |

## Type

- Headings: Playfair Display 700, with the italic in Firelight for the emphasised words.
- Everything else: Inter.
- Both are served from `public/fonts/` under the SIL Open Font License (licence texts sit beside them). Google Fonts is no longer contacted.
- Extended Latin files load only for languages that need them. Japanese, Korean and Chinese use each device's own fonts, and emphasis there is colour only, not slanted.

## Shared pieces

Header bar, brand, buttons (filled Firelight, outlined copper), form boxes, the doctor's-advice box, test-copy banner, footer and the layout of the text pages are all in `theme.css`. Corners are 8 px, or 5 px on small controls. The focus ring is 3 px Golden Ember.

## Motion

- Entrance: see the Implementation document.
- Headings rise 10 px as they scroll in, in browsers that support it. Text is never faded or hidden while waiting.
- Counters count up to the real number. A successful sign-up warms the form edge and lights the new pin.
- With "reduce motion" set on the device, all of this is off.

## Brand rules kept

- The tagline is always the full line: Live Carnivore. Live Bold.™ It is set in one place, `window.LC_INTRO.tagline`, at the top of `public/index.html`.
- The LC monogram always appears with LIVE CARNIVORE™. ® is never used.
- The logo artwork comes unchanged from the prototype, saved without quality loss as `public/forged-logo.webp`.
