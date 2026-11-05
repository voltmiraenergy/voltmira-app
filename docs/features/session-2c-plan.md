# Session 2C, prepared: scanned proposals, photos, and the electricity bills and hourly data that tighten the money

**Status 2026-11-06: prepared, nothing built.** It starts when the owner approves it. The order is the owner's: scanned proposals first, then photos, then the extended
electricity-bill analysis. Everything it builds ships with reading switched off in production (`OFFER_READ`) and stays flagged "not tested on real documents" until the
evaluation gate in `eval/README.md` has been run on real samples that include scans and photos.

## What exists, so nothing is rebuilt

| Piece | State today |
|---|---|
| Page images to the model | `lib/billReader.js` already sends a bill as an `image` block (JPEG, PNG, WebP; `lib/uploadCheck.js` sniffs the bytes) with `lib/photoShrink.js` shrinking in the browser |
| The offer reader's scan path | `lib/offerReader.js` `checkOffer(..., { scan: true })` exists: every value then takes `source.kind = "scan"` and `check: "scan"`, and `lib/assessCommon.js` grades it `proposal` only once confirmed |
| Worker and preview framework | `lib/readerWorker.js`, `app/_verify/{read,preview,review}.js`: the file is read in the browser, the preview shows what is sent, the review confirms every value |
| Bill periods | `lib/billPeriods.js`: up to 24 periods, 335 days make a year, overlaps refused, `consumptionFromBills` |
| Measured months in the money | `economics()` takes `use.monthly` (twelve measured months) and `use.hourly` (8,760 measured hours plus the sun's hours): both are tested; neither can be given from the page yet |

## Spike done: a page can be turned into an image inside the Worker, with what we already ship

PDF.js 6.4.299 (the build inside `unpdf` 2.1.0, copied to `/verify/vendor/pdfjs.mjs`) renders a page to an `OffscreenCanvas` in a module Worker and encodes it with
`convertToBlob`, in headless Chrome: a 1-page text proposal at scale 1.5 gave 1050 x 1350 px in 54 ms (82 KB JPEG at quality 0.8, 101 KB PNG); an image-only page 893 x 1263 px in 16 ms.
Two things to know: PDF.js announces itself on the Worker's message channel, so replies must be tagged and filtered (as in 2A); and the `unpdf` bundle is enough, no new dependency.
**Not tested:** Safari and iOS (2D `OffscreenCanvas` in a Worker needs a recent version; the fallback is a main-thread canvas), Firefox, a real phone-camera scan (size and skew), the model's accuracy on any of it.
At about 100 KB a page, twelve pages are 1 to 2 MB, inside the 3.5 MB request budget with room for the chunking below.

## 2C-1 Scanned proposals (first)

- **Detect.** A PDF the reader finds no text in (it already reports this) offers "read it as images" instead of refusing.
- **Render.** The chosen pages (at most 12, fewer when the proposal is long) become JPEGs in the Worker, scale chosen from the page size so the longest side is about 1,600 px.
- **Black out, then send.** A preview of exactly the images that would be sent, with a brush and a "black out the header and footer" button, because personal details in an image cannot be found
  automatically (the text masking of `lib/redact.js` cannot run on pixels). The original PDF is never sent. The consent text names Anthropic, says the images may show personal details and says
  to black them out. It never says the documents are anonymous.
- **Read.** `/api/offer-read` takes images in chunks of at most 3.5 MB (the host's request limit), merges the answers, and runs the same checks as for text, except that a value cannot be matched
  to extracted text: it is `scan`-graded, with its page number and an "open the original" link, until the person confirms it against the original. A scan-read value is never `validated` or `stated` by itself.
- **Limits and errors.** Page count, bytes per page, a total, a timeout; each refusal worded in three languages.
- **Tests.** Chunking and merging (a fake client); the black-out changes pixels in the image that is sent; sizes stay under the budget; consent is required; nothing is logged (the logging spy of
  2A covers the new route); the review shows the scan grade; a browser run with a scan against the mock reader; production-mode run.

## 2C-2 Photos

JPEG, PNG and WebP of a printed proposal or a bill, one image per page, through the same render-free path as 2C-1: shrink (`lib/photoShrink.js`), black out, preview, consent, read. EXIF orientation is
applied; a blurred or tiny image is said to be so before sending; HEIC is refused with the instruction to export JPEG (a decoder is a new dependency and is not worth it yet). Tests as for 2C-1, plus rotation.

## 2C-3 Electricity bills and hourly data (the money gets measured data)

- **A month grid.** Twelve cells for the last twelve months; each bill fills the months it covers, gaps stay visible, and a person can type a month by hand. Up to 24 files. A shared boundary day is
  trimmed and flagged, a real overlap is refused naming both bills, a duplicate is dropped. A gap is never invented: the average day of what is known is used and the missing months are listed.
- **`lib/consumption.js`.** The monthly profile, its seasonality and data-quality flags. A full measured year feeds `use.monthly` of the shared model (Discover and Verify already use it; the flat-use assumption disappears).
- **Hourly consumption.** A smart-meter export (hourly or 15-minute, kWh or Wh, daylight-saving days) is parsed in the browser, reduced to a typical year of 8,760 hours, and sent as numbers (about 60 KB) with the
  request. The route fetches PVGIS's hourly series for the roof (a new `engine/pvgis.js` function, cached in memory by rounded coordinates, no database). With it `economics()` measures direct use and the
  scenarios stop guessing it; the result says so. This needs a real export from Premier Energy and from RED Nord to know the formats.
- **Tests.** Grid cases (twelve monthly bills, missing months, a shared boundary day, a real overlap, a duplicate bill); the range narrows when data improve (twelve months give a narrower value range than a year's
  figure; hours narrower still); the parser (units, 15-minute data, daylight saving, gaps); the route end to end with a PVGIS hourly stub.

## 2C-4 The evaluation gate, extended

`scripts/eval-offers.mjs` and `eval/README.md` gain scans, photos and bill grids: at least three scans or photos and the same thresholds (95 % overall, 90 % per field, no silent error), with the report saying which
sample types it covered. Until a report says "Gate: PASSED" for them, the review screen keeps saying the reading has not been tested on real documents.

## 2C-5 Words

The privacy page and the consent text for images; `docs/features/verify.md`; `docs/engineering/methods.md` (hourly data, the grid); the homepage stays as it is except where its status line must stay true.

## What decides the order inside the session

1. The month grid and the hourly parser need no real documents and no key: they can be finished and tested completely with invented files. They make the money rest on data, which is the correction the owner asked for.
2. The scan and photo path can be built and tested with a fake model client, but nothing about its accuracy can be claimed.

## What the owner provides or decides

- Real, anonymised scans or photos (at least three) and proposals (the gate in `eval/README.md`), and `ANTHROPIC_API_KEY`, to run the gate. Without them everything is built and tested with fakes and flagged unvalidated.
- A smart-meter export from each operator (or the portal's screenshot of its columns), to know the formats.
- That sending page images to Anthropic under the same consent model is acceptable, and the black-out wording (counsel).
- Upstash credentials before reading is switched on in production (unchanged from 2A).

## Acceptance

A person can add a scanned proposal or photos, black out what they want hidden, see exactly the images that will be sent, consent, and review every value with its page and an "open the original" link; twelve or more bills
give a measured year with the gaps shown; an hourly file makes direct use measured; the financial ranges narrow as data improve and say which data they used; nothing is stored or logged; the live database is never
touched; and nothing says the reading is validated until the gate says so.
