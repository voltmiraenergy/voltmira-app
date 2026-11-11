# Homepage v11: the sun (9 November 2026)

`/` (Romanian), `/en`, `/ru` use design **v11**. v10, v9 and v8 stay on disk and render with `renderLanding(lang, "v10")` and so on. The design served is one
constant: `DEFAULT_DESIGN` in `lib/landing.js`. Change it to `"v10"` to go back; nothing else needs to move.

## Why it exists

v9 and v10 were clear but looked like every other solar page: a form, white cards, a stock photograph of a house with panels. A study of the market (Moldova and
abroad, 8 and 9 November 2026) showed that every installer and marketplace opens with the same picture (a handsome house with panels at golden hour, or a solar
field), a centred headline and one "get a quote" button, and that nobody shows the visitor *their own sun* or any real data on the home page. VoltMira's
difference is exactly that it is independent and numerical, so v11 is built on the thing everyone else only gestures at: the sun over Moldova, computed and measured.

## What is on the page

1. **The stage (first screen).** A real photograph of a dawn on the Dniester (Alexandru Damashkan, CC BY-SA 4.0). The sun is **computed**: its true position for
   Chișinău now, in Moldova's clock whatever the visitor's own zone, drawn on its true path for today, hour by hour. It can be dragged, or moved with the arrow keys,
   Home and End. It sets *behind the photograph's own treeline* and reflects in its water, because a second layer was cut from the photograph's dark shapes
   (`dawn-fg-*`). Winter shows a low, short arc, midsummer a high one: that is real, not styled. When the visitor runs an estimate, the hero switches to that roof's
   own latitude and longitude. The estimate form is on this screen at every size (the button is on the first screen down to 320 x 700).
2. **The instrument (`#sun`).** A night panel: today, 21 December, 21 March, 21 June or 23 September; the sun on its arc; sunrise, sunset and length of the day;
   what 1 kWp makes now, so far and over the whole day; the day's output curve; and the twelve months. The output is **real PVGIS data**: hourly means for 2005 to 2020,
   scaled so each month's total equals PVGIS's own monthly figure. After an estimate, the curve is scaled to that roof's own monthly figures (the shape is still
   Chișinău's, and the page says so).
3. **Europe (`#europe`).** The same panel (1 kWp, 35 degrees, south, 14 % losses) in 12 places, from PVGIS: Chișinău makes 15 % more than Berlin. Followed by the market:
   162 MW (end of 2023) to 710 MW (end of 2025), 315.7 MW added in 2025, 8,713 solar prosumers, all CNED figures as reported by pv magazine (linked).
4. **The two tools**, unchanged underneath (the estimate report, the offer check), in a new frame. The offer check is introduced by an **X-ray**: an invented example
   offer whose lines light up when the matching finding is pointed at; the findings are the real check's own for that offer.
5. **Who pays (`#independence`)** over a Moldovan lake, then My VoltMira (only where it is really available, as before), the price, privacy, questions, and a closing
   over a photograph of two children and a kite.

## Where things are

| What | File | Notes |
|---|---|---|
| Markup | `app/_landing/landing-v11.html` | The source now. The tool markup (form, report, offer check, FAQ) is v10's, unchanged: the element ids are the contract with the scripts. |
| Copy | `app/_landing/i18n-v11.mjs` (ro, ru, uk), merged over v10's by `lib/landing.js` | English is in the markup. A key missing from a language fails `lib/landingV11.test.js`. |
| Styles | `public/landing/v11/landing-v11.css` | v10's stylesheet (it styles the tools) with the v11 layer appended below the marker comment. |
| Page script | `public/landing/v11/landing.js` | v10's, plus one line: it announces a finished estimate (`vm:estimate`). |
| Sun script | `public/landing/v11/sun.js` (ES module) | The stage, the instrument, the Europe bars, the market figures, the X-ray. |
| Astronomy | `public/landing/v11/sunmath.js` | Pure functions, shared with the tests (`lib/sunmath.test.js`), which check them against the hour-angle formula, not against themselves. |
| PVGIS table | `app/_landing/sun-data-v11.json`, inlined by `lib/landing.js` at `__SUNDATA__` | 12 x 24 hourly watts, monthly kWh, the year, and the 12 cities. |
| Photographs | `public/landing/v11/photo/` | AVIF and WebP, four widths for the hero, three for the others. Credited on the page and on `/credits`. |
| Link-preview cards | `public/landing/v11/og/og-<lang>.jpg` (1200 x 630) | What Viber, Telegram, WhatsApp and LinkedIn show for a shared link, one per language. Made by `scripts/og-v11.mjs` from the live hero (see below). `lib/landing.js` points `og:image` at them (`og: "v11"`); a test checks that every card exists. |

## How the first screen is built (so it can be changed safely)

- **The picture always covers the stage from its top edge down.** `fit()` in `sun.js` wants the photograph's treeline to land just above the headline and form. If
  the treeline is lower than that when the picture merely covers the stage (phones), the picture grows (the line moves up as it grows). If it is higher (wide
  screens), the picture slides down inside its box (`--py`) as far as its own height allows. An earlier version shrank the box instead and left a band of bare ground
  above the photograph at 1920 x 1080; the screenshot review caught it.
- **Nothing moves after the first paint.** The picture box is placed with `transform`, never by layout, and the copy and the form wait (hidden, with a CSS-only
  fallback after 1.8 s) until the two faces the headline needs are loaded. Measured layout shift is 0.000 to 0.004 at 1440, 390 and 320 px in three languages.
- **The stage's required height comes from the content and the window only** (`--need`), never from its own height, so the resize observer settles.
- **Words follow the picture.** At the first and last minute of the day the sun's centre is a little under the geometric horizon (refraction), and the page draws it
  on the horizon, so it says "On the horizon" there, not "Below the horizon". Hour labels that would be cut by the screen's edge are left out.

## Checks that guard it

| Check | What it proves |
|---|---|
| `lib/landingV11.test.js` (11 tests) | claims tied to the PVGIS table and the market sources; the dictionary has the same keys in ro, ru and uk and every key is used; the script and the markup agree on every id and string; the photographs exist, line up and are credited; reduced motion; the phone first screen cannot feed back on itself; no em dash, check mark, bullet or status dot anywhere, and a middle dot only inside кВт·ч / кВт·год |
| `lib/sunmath.test.js` (9 tests) | the astronomy against the hour-angle formula, the summer-time rule, the table adding up to PVGIS's own figures |
| `scripts/my-e2e/journey6.mjs` | the first screen at six sizes in three languages, both tools from it, navigation, no layout shift, no clipped text |
| `scripts/my-e2e/journey7.mjs` (33 checks) | the sun where it really is for the Moldovan clock, drag and keyboard, the instrument's real numbers, an estimate switching to the visitor's roof, night in Romanian with the true sunrise, reduced motion, no JavaScript, the phone |

## Honesty rules this page keeps

- Everything it states is checked by a test against its source: 15 % over Berlin, June about 3.5 times December, 4.4 times in two years, the Europe bars in order.
- The hero's output is "an average over 16 years": a cloudy day makes less, a clear one more, and winter is shown as what it is (December gives under a third of June).
- The example offer on the X-ray is labelled as invented; the market figures link to their sources; the photographs are credited with their licence.
- The sun's position is computed, never faked; the readout names Moldova's clock; a visitor at night sees "It is night" and the sun waiting at sunrise.

## Refreshing the data

- **PVGIS table and cities:** `PVcalc` (v5.2, SARAH2, 1 kWp, 35 degrees, south, 14 % losses) per city and `seriescalc` 2005 to 2020 for Chișinău (47.0105, 28.8638),
  averaged by month and UTC hour, each month scaled to PVcalc's monthly figure. The test fails if a month does not add up to the table's own monthly figure.
  Change the headline copy in the same commit if a figure moves (the tests name each claim).
- **Market figures:** CNED, through pv magazine (linked on the page). Update the four numbers, their labels and the two links together.
- **Link-preview cards:** `node scripts/og-v11.mjs` (the app must be running; `BASE` and `CHROME_PATH` are honoured). It screenshots the real hero in each language at
  midsummer, 10:40 in Moldova, with the menu, the form and the small print hidden for the shot only, and writes the four JPEGs. Re-run it when the hero or its headline
  changes, then commit the JPEGs. The photograph's credit stays in the card on purpose (the licence asks for it).
- **Photographs:** the four originals are on Wikimedia Commons (links on `/credits`). The hero photograph has a companion cut-out: sharp keeps pixels darker than
  a luminance threshold as opaque forest-black and makes the rest transparent; the ridge profile in `sun.js` (`RIDGE`) is measured from it. If the hero photograph
  is replaced, the cut-out, `RIDGE`, `SHORE`, `IW` and `IH` must be redone together (a test fails if the two layers differ in size).

## Known limits

- The output curve is the *average* of 16 years of PVGIS hours; it is not a forecast and not live weather. The page says so.
- The shape of a visitor's day curve is Chișinău's, scaled to their roof's monthly figures. Their sun path, sunrise and sunset are exact for their coordinates.
- Time zone: Moldova, Romania and Ukraine (EET and EEST). A visitor outside them sees Moldova's clock, which is the point.
- The hero is designed for a landscape of this photograph (a flat treeline, a calm horizon). A different photograph needs the geometry constants redone.
