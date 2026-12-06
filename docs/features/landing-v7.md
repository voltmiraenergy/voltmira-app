# Homepage v7 (2026-11-02)

The marketing homepage (`/`, `/ro`, `/ru`, `/uk`), redesigned: light, product-led, in the manner of Aurora Solar's site. v6 stays in the
repo and renders with `renderLanding(lang, "v6")`; it is not served.

## Where things are

| What | File | Notes |
|---|---|---|
| Page markup | `app/_landing/landing-v7.html` | The source now. English copy lives here; edit it by hand. `__LANG__` in image paths becomes the language. |
| Copy for ro / ru / uk | `app/_landing/i18n-v7.mjs` (new lines) over `i18n-v6.mjs` (the roof check, chart, pricing, FAQ, footer) | `lib/landing.js` merges them; a key missing from a language shows the English in the markup. |
| Styles / script | `public/landing/v7/landing.css`, `landing.js` | Plain files, no build step. Bump `?v=` in the HTML when you change one. |
| Renderer | `lib/landing.js` | Server-side per language, per-language link preview card, hashed inline-script CSP. |
| Product screens | `public/landing/v7/shots/<lang>/` | A snapshot of the app in a demo workspace (see below). |
| Photos | `public/landing/v7/photo/` | Credited on `/credits`. |
| Link-preview cards | `public/landing/v7/og/og-<lang>.jpg` | 1200 x 630, one per language, set as `og:image` and `twitter:image`. |

## Rules the page keeps

- One idea: the logo's three strokes are the three payback scenarios (red pessimistic, amber expected, green optimistic). The sun-path arcs in
  the first screen, the chart, the scale and the key are all those colours. No cyan, no purple, no gradients behind text.
- Light only. The old page had a dark and light toggle; v7 does not. Dark bands (`.why`) are a deliberate part of the design.
- The prices on the page are checked against `lib/jobFees.js` by `lib/landingPrice.test.js` (tiles, calculator, worked example, FAQ, all
  four languages). Change the price in `jobFees.js` and the test names every place on the page that still says the old one.
- Every image the page requests must exist (same test). Every inline script is allowed by hash (`lib/csp.test.js`).
- Nothing on the page needs script to be readable: `.rv` reveals and the tour only apply with the `js` class.
- No em dashes, no middle dots as separators in copy (the unit "кВт·ч" is the unit, not a separator).

## The product screens are a snapshot

They were captured from a fresh `/demo` workspace per language, in the light theme, with the main column only (a 1000 px window so text stays
legible when scaled), the demo chip hidden. The roof designer shot is the Cricova roof (47.101395, 28.866934), outlined by the product's own
tool, with the one Leaflet tile seam retouched. **When the app's screens change, the images go stale**: recapture them the same way. The
capture scripts were session scripts and are not in the repo.

## First-screen exploration (localhost only)

On `localhost`, `/?hero=sun`, `?hero=above` and `?hero=night` switch the first screen between three treatments (`public/landing/v7/explore.js`
and `explore.css`, loaded by a small block at the end of `landing.js`). "sun" is the default and the only one live. If another is chosen:
move its rules from `explore.css` into `landing.css`, build its markup into `landing-v7.html`, **credit the aerial photo on `/credits`**
(Kindel Media, Pexels 9875680, "Aerial View of House with Solar Panels in Suburban Area"), then delete `explore.js`, `explore.css`, the loader
block and the photo you did not use.

## Credits

Photos: Marianne Rixhon (Pexels 6233727, shown mirrored), Magic K (Pexels 6729427). Satellite imagery in the designer screen: Esri World
Imagery. All on `/credits`.
