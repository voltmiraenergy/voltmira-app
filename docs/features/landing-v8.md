# Homepage v8 (2 November 2026)

The marketing homepage (`/` in Romanian, `/en`, `/ru`, and `/uk` for old links) after the repositioning: VoltMira is an independent energy advisor, not quoting
software for installers. v7 (light, product-led, set in Onest) and v6 stay on disk and render with `renderLanding(lang, "v7")`;
neither is served. v7 is untracked in git, so deleting it is final.

## The idea

Two doors in the first screen, each a real tool further down the page:

- **Discover my ideal energy system** opens the estimate (`#discover`, `/api/estimate`).
- **Verify a solar quote** opens the quote check (`#verify`, `/api/quote-check`).

The first screen shows both as examples (an aerial roof with its outline and panels drawn in, an offer with the findings written in its
margin). Every number in those pictures is the real code's output, captured by a script (below), and `lib/landing.test.js` fails if
the pictures and the embedded example drift apart.

The logo's three strokes stay the page's one visual idea: red, amber and green are the three payback scenarios and the verdict scale.
A verdict is marked by one leaning stroke (`.vm`), never a dot or a check mark.

## Languages and addresses

| Address | What it is |
|---|---|
| `/` | Romanian, the product's primary language and the `x-default` |
| `/en`, `/ru` | English and Russian, each its own document: `<html lang>`, title, description, canonical, FAQ markup |
| `/ro` | 301 to `/` (old links and search results) |
| `/uk` | Ukrainian, kept for old links only: `noindex, follow`, not in the menu, the hreflang set or the sitemap |

No redirect ever looks at the browser's language or the visitor's country; the menu is the only switch. `/?lang=xx` still redirects to
the matching address (`proxy.js`). The paths are listed in `lib/landing.js` (`PATH_FOR`, `OFFERED`), `proxy.js` (`PUBLIC_PAGES`, `LANDING`,
`LANG_PATH`), `public/sitemap.xml`, `app/login/copy.js`, and the menu (`data-path`) and `landing.js`. `lib/landing.test.js` checks the
canonical, hreflang and noindex rules.

## The notify card

The "Notify me" form is gone. `#notify` is a card with a `mailto:` link and no input, so nothing the visitor types leaves the page.
`/api/waitlist` and its table are untouched in the repo, but the page no longer calls them: a signup needs a mailing provider named on
the privacy page and delivery tested end to end, and the old fallback form service was not named there. Bring the form back only after
both are true. `lib/landing.test.js` fails if the page sends an email address anywhere.

## Where things are

| What | File | Notes |
|---|---|---|
| Markup | `app/_landing/landing-v8.html` | The source now; edit it by hand. English is in the markup. |
| Copy for ro / ru / uk | `app/_landing/i18n-v8-ro.mjs`, `-ru.mjs`, `-uk.mjs` (one language each), merged by `i18n-v8.mjs` over v6 and v7 | A key missing from a language fails `lib/landing.test.js`. |
| Styles, script | `public/landing/v8/landing.css`, `landing.js` | Plain files. Bump `?v=` in the HTML when one changes. |
| Fonts | `public/landing/v8/fonts/` | Inter Tight (display), Inter (text), JetBrains Mono (sources). Self-hosted: Latin, Cyrillic and a 3 KB subset for Ă ă Ș ș Ț ț. `lib/landing.js` preloads the two text faces for the script of the language. |
| Photos | `public/landing/v8/photo/` | Credited on `/credits`. |
| Link cards | `public/landing/v8/og/og-<lang>.jpg` | 1200 x 630, one per language. |
| Prices | `lib/reportPricing.js` | 299 and 499 MDL, one time. The page's tiles and FAQ are tested against it. |

## The type

The homepage used to be set in Onest, light. The product (the app, the PDFs) and the logo's wordmark are set in Inter and Inter Tight,
so the homepage now is too: Inter Tight 600 for headings, Inter for text, JetBrains Mono for the small labels on sources and receipts.
The wordmark is Inter Tight 800, as before. All three are SIL OFL 1.1; their notices are on `/credits`.

## Honesty rules the page keeps

- Nothing is shown as working that does not. What is live, in development and planned is stated on the page ("Built step by step"),
  and the paid reports say "Opens soon" until `CHECKOUT_OPEN` in `lib/reportPricing.js` is true and a provider is integrated.
- The price is never judged without a sourced price list. The quote check says so in its result.
- A promised saving is placed against the **value** that illustrative scenarios give for the promised production (`engine/economics.js`, the one calculation behind
  Discover, this quick check and `/verify`; tests feed one house to all three). It is never turned into "the share of the energy used at home" and the generous scenario is not
  a limit. The scenarios differ by kind of property (the form asks: home, business, farm, commercial). Above them is a request for clarification, with the reasons that can
  explain it; above what the whole production could be worth at the highest retail price in play is the strongest request. **Nothing here is red**: the crediting rule and the
  VAT of the retail rates are unverified, and a red verdict needs verified rules. Moldova only: another market answers "covers Moldova only so far". Without the year's use it
  says to add it, except for a saving above that ceiling. A note under the money card says what the figures stand on and how much of the value is the money for the surplus.
- The estimate runs on the same model for Moldova. Its evidence block says what is assumed about direct use ("Use at home"): the illustrative shares and the share of the sun they
  put to use at home, not measured and not the same for every home. The other markets keep the engine's older estimate and its block says so.
- Technical compatibility is never claimed: it is gray ("not assessed") until datasheets are in the system.
- The estimate's cost per kW is labelled an assumption, not a quote.
- The tools store nothing about a visitor, apart from solar data cached for a location rounded to about a kilometre (the cache key never
  holds an address). The page says exactly which third parties see an address (OpenStreetMap) or coordinates (PVGIS), and the bill upload
  asks for consent before a file goes to Anthropic.
- Copy follows the design rules: no em dashes, no middle dots as separators (the unit "кВт·ч" is the unit), no check marks, no
  status dots, no cyan. `lib/landing.test.js` checks the first four in every language, and the stylesheet for cyan.

## Reading electricity bills (optional, off by default)

The estimate can read up to three electricity bills instead of a typed monthly amount. The page draws the upload (`#billBox`) only when
`GET /api/bill-read` answers `{"enabled":true}`, which needs `BILL_READ=on` and `ANTHROPIC_API_KEY` on the server. It does not use
`NEXT_PUBLIC_VOLTMIRA_AI`, which governs the installer assistants.

The path, step by step:

1. The visitor ticks a consent box (the file goes to Anthropic, only to be read, and VoltMira stores nothing). Choosing files is disabled
   until then.
2. PDF, JPG, PNG or WebP, up to 4 MB each and 3 files. A photo is shrunk to 2000 px and re-encoded in the browser, which also drops its
   metadata (location, device).
3. One `POST /api/bill-read` per file (`lib/billRoute.js`): magic-byte check (`lib/uploadCheck.js`), per-IP and daily limits, the text of a PDF
   taken out with `unpdf`. A scanned PDF has no text and is refused with an instruction to photograph the bill.
4. `lib/billReader.js` asks Claude for the values, each with its page and the words printed next to it, then checks them in code: the quote
   must be on the page and the value in the quote; a money amount is never accepted as consumption; a meter reading is not consumption;
   kWh must be next to the number; implausible, oversized or contradictory values (meter readings, day plus night, tariff times kWh against
   the total) are flagged. The model has no tools, the schema has no free-text field, and text in a bill that reads like an instruction to
   an AI is flagged and ignored.
5. The visitor sees every value in an editable field, the printed words, and the flags, and ticks "I checked these values". Editing a value
   unticks it again.
6. "Use these bills" sends `periods=start:end:kWh;...` to `/api/estimate`. `lib/billPeriods.js` refuses overlapping, reversed, too short
   (under 20 days) or too long (over 100 days) periods, so a bad list is refused and never repaired. The result says what its confidence
   rests on ("Based on electricity bills covering 2 of 12 months and an estimated consumption profile").

What it does not do, and is not claimed to do:

- A measured year needs 335 days covering all twelve calendar months. Three bills of at most 100 days cannot reach that, so the page can only
  say "estimated from N months". The API accepts up to 24 periods; a full year of bills belongs to the saved-documents session.
- Photos are read without text to compare against, so their values are marked "read from a photo, compare it with your bill".
- The limit is 4 MB, not 8 MB, because Vercel's request body limit is 4.5 MB.
- The size in the quick estimate stops at 15 kW; when the bills call for more, the result says so instead of silently cutting it.
- The real model call has not been run against a real bill: there is no `ANTHROPIC_API_KEY` in local development. The model path is covered
  by tests with a fake client and synthetic bills (`lib/billReader.test.js`, `lib/billRoute.test.js`, `lib/fixtures/`).

To try the whole interface without a key, set `BILL_READ=mock` in `.env.local` and restart `next dev`. The route still checks consent and
the file, but answers with two invented bills (`lib/billMock.js`, the first marked "Synthetic bill (development preview)") instead of
calling a model, and the review, the warnings and the recalculation are the real code. The preview is ignored when `NODE_ENV` is
`production`, so it cannot appear on a deployed site. To use the real reader, set `BILL_READ=on` and your own `ANTHROPIC_API_KEY`.

## Refreshing the examples

The two example results in `#sampleData` come from the real endpoints, not from typing. With the dev server running:

1. Call `GET /api/estimate?address=<the sample's own location string>&bill=1400&country=MD`.
2. Call `POST /api/quote-check` with `{country:"MD", address: <the same string>, kw:6, price:95000, claimedKwh:8300, claimedSavings:30000,
   kwhYear:7000, kind:"residential", stated:{panel:true, inverter:true}}`.
   Use the sample's own location string as the address: a short street address can be geocoded to a neighbouring house, and the yield
   then moves by a fraction of a percent, which would no longer match the static production range in the hero offer and the receipt.
3. Put both responses into `#sampleData` as `{ estimate, quote }` (the estimate keeps `currency, location, precision, market,
   yieldPerKwp, recommendedKw, annualConsKwh, prodKwh, cost, annualSavings, payback, orientation, options, baseline, evidence (with
   `sizing`), confidence (with `basis` and `billMonths`)`; drop `lat` and `lon` from both). Patch the JSON in place rather than rebuilding
   the page: the markup was edited by hand after it was first generated.
4. Update the static numbers in the hero offer and the receipt (`v8_o_n1`, `v8_rc_*`) in every language, and the no-script numbers of the estimate sheet (its first-year
   saving, its three paybacks and the three option rows). The tests name the first; the second are `shSave`, `shExp`, `shP`, `shE`, `shO` and the option rows in `landing-v8.html`.

The static KPI numbers of the estimate sheet and the options rows are the no-script fallback; the script re-renders them in the visitor's
language from the same data.

## Credits

Photos: Marianne Rixhon (Pexels 6233727, shown mirrored), Magic K (Pexels 6729427), Kindel Media (Pexels 9875680, cropped). Sun data:
PVGIS (European Commission). Addresses: OpenStreetMap contributors. If v7 returns, its roof-designer screens need the Esri World
Imagery credit back on `/credits`.
