# Evaluating the proposal reader

The reader that turns an installer's proposal into a structured offer is **experimental until it has been measured on real proposals**.
This folder holds what that measurement needs. Nothing in `eval/samples/` or `eval/results/` is ever committed (`.gitignore`), and no
real proposal is ever a test fixture (`lib/fixtures/` holds invented ones).

There are two gates (the reasons are in `docs/verify/reader-evaluation.md`):

- **The pilot gate** (`Gate: PASSED` in `docs/features/offer-reading-eval.md`): at least 8 proposals. Passing it lets `lib/readerStatus.js`
  say `validated`, so production may read offers. It allows **no** statement of accuracy.
- **The accuracy claim gate** (`Accuracy claim gate: PASSED`): the same measures on at least 50 proposals, photos, scans and document sets
  included. Only then may a page, a report or a message say how accurate the reading is (`accuracyClaim` in `lib/readerStatus.js`).

A test (`lib/verifyPage.test.js`) fails if `lib/readerStatus.js` and the report disagree.

## 1. Collect samples

| | Pilot gate | Accuracy claim gate |
|---|---|---|
| Proposals in all | 8 | 50 |
| PDFs with a text layer | 4 | 20 |
| Workbooks (`.xlsx`) | 2 | 5 |
| Photos or scans | 2 | 10 |
| Document sets | none needed | 5 |

CSV files count toward the total, not toward the workbooks. Aim for Romanian and Russian, with and without a battery, and at least one
hybrid system; the report lists the mix.

**Anonymise before anything goes into `eval/samples/`.** Remove names, addresses, phone numbers, emails, IBANs and signatures *in the file*,
by editing the source document or exporting a copy with those parts replaced. Drawing a black box over text in a PDF viewer is not enough:
the text is still underneath and the reader will find it. For a picture, paint over the part and save a new flat image (JPEG or PNG), not a
file with layers. The preview on the proposal check page shows what the app itself would mask and what it would not. Page images are sent to
the model exactly as they are in the folder: the script masks text, it cannot mask a picture.

### How a sample is laid out

**One text document** (PDF with text, `.xlsx`, `.csv`): the file and its truth file side by side.

```
eval/samples/01-anything.pdf
eval/samples/01-anything.truth.json
```

**A photo, a scan, or a set of documents**: a folder with `truth.json` inside and the files it lists.

```
eval/samples/07-photo/truth.json        "format": "photo", "documents": [{ "files": ["p1.jpg", "p2.jpg"] }]
eval/samples/07-photo/p1.jpg
eval/samples/07-photo/p2.jpg
eval/samples/12-set/truth.json          "format": "set", "documents": [{ "files": ["offer.pdf"] }, { "files": ["annex-1.jpg"] }]
```

- **Photo** (`"format": "photo"`): pictures of a paper proposal, one per page, in page order.
- **Scan** (`"format": "scan"`): a scanned document as one picture per page. A scanned PDF (one without a text layer) must be exported as
  page images first: the page draws such a PDF as pictures in the browser, and this script cannot.
- Pictures are JPEG, PNG or WebP, **at most 1568 px on the long side** (the size the page sends), at most 12 per document. A larger picture
  is refused with what to do; the script never resizes, so the model sees what it would see in the browser.
- **Set** (`"format": "set"`): 2 to 6 documents of the same proposal, the main offer first. Each document is one PDF, workbook or CSV, or
  page images. Only the installer's documents: a maker's datasheet is read by another reader, which this harness does not measure.

Samples are numbered by their order in the folder, files and folders together. The report never prints a file or folder name.

## 2. Label the truth by hand

Copy `truth.template.json` and fill it in **from the proposal, never from the reader's output**. A number or text where the document states
it, `null` where it does not (a value the reader returns where you wrote `null` is counted as an unsupported value, which is an error).
Units: kWp, kW, kWh, years, and the document's own currency and amounts.

- `seller`: the installer's name as the proposal prints it.
- `stated.dcKwp`, `stated.acKw`, `stated.batteryKwhUsable`: the totals the document *states*. Put a battery capacity in
  `batteryKwhUsable` only if the document says it is usable ("utilizabil", "полезная"); the capacity of each battery line goes in `lines`.
- `lines`: every itemised line, with `category` (panel, inverter, battery, mounting, cabling, protection, monitoring, installation,
  permit, other), `maker` and `model` exactly as printed (`null` when the line names none), `quantity`, the rating of one unit with its unit
  (`Wp`, `kW`, `kWh`, or `none`), `unitPrice` and `lineTotal`. A model is counted right when the equipment register would find the same
  model from it: case, spaces and punctuation do not matter, letters and digits do.
- `terms.payment`: the percentages of the payment schedule, in any order; an empty list when none is stated.
- `topology`: `on_grid`, `hybrid`, `off_grid` or `unknown`; `hasBattery`, `language` (`ro`, `ru`, `en`) and `format` (`pdf`, `xlsx`, `csv`,
  `photo`, `scan`, `set`) describe the sample.
- `documents` (photo, scan and set only): the files of each document, as above.
- `docOf` (sets only): which document states which value, by its number in `documents` (1 is the first). Any field above by its name
  (`"stated.priceTotal": 1`), and `"lines"` as one number for all lines or one number per line. Only the values you list are checked for
  their document.

When the documents of a set disagree on a value, write the value of the document you name in `docOf`. The page shows both readings and asks
the person to choose; the evaluation counts the value as right when the reading it offered includes yours, and always as marked.

`node scripts/eval-offers.mjs --check` validates every truth file, checks that the listed files exist and that every picture could be sent
as it is, and prints the mix. It makes no model call and costs nothing.

## 3. Run it

```
node scripts/eval-offers.mjs --check                      # the samples and their truth files
node scripts/eval-offers.mjs --yes --model <model id>     # reads every sample with the model (needs ANTHROPIC_API_KEY, spends credit)
node scripts/eval-offers.mjs --yes --limit 2              # a trial; writes eval/results/partial-*.md, never the gate report
```

Add `--price-in` and `--price-out` (per million tokens, from the provider's price list) to get a cost per proposal; the script never
assumes a price. The key is read from the environment by the SDK and never printed. A run takes every document through exactly what the
browser does (text rows rebuilt from positions, the same masking, the same page choice; or the page images), then `readOffer`, the code the
route runs, once per document with its id, and puts the readings together with `mergeReadings`, as the page does.

## 4. Read the report

`docs/features/offer-reading-eval.md` is generated and holds **counts and field names only**: no text, name, file name or value from any
document. `eval/results/<time>.json` holds per-value results for debugging and stays on your machine.

| Measure | Meaning |
|---|---|
| Accuracy per field | exact match after normalising units (Wp, kWp); names and models as described above |
| Lines | each itemised line found; for each, its quantity, unit price, line total, maker and model |
| Silent error | a wrong or unsupported value the review screen shows as fine: its quote was found with the value in it and nothing flagged it |
| Flagged wrong | a wrong value the screen marks ("words found, but not this number", "not found in the text", a flag, or two documents disagreeing) |
| Missing, unsupported | a stated value not returned; a value returned where the document states none (an invented value) |
| Wrong document | in a set, a value placed in another document than the one that states it |
| Unreadable shown | of the values not returned, how many the screen showed as unreadable or flagged rather than as an empty box |
| How sure against true | accuracy of the values shown without a mark against the marked ones, and by check state |
| By kind of document | text documents, photos and scans, document sets, each with its accuracy and silent errors |
| Error taxonomy | units or number format, a value from another row, quantity, currency or VAT, model or name, wrong document, unsupported, missing, other |
| Impact | which assessment checks change when a wrong value is used (not measured yet) |

**The thresholds** (in `lib/evalOffers.js`, `GATE` and `CLAIM_GATE`; proposals, yours to change): at least 95 % of cases correct overall and
90 % for every required field, each with at least 3 cases (10 for the accuracy claim gate); and **zero** silent errors. Secondary fields
(the AC capacity, the usable battery capacity, two warranties, the installer's name, the makers, the document of each value) count only when
they have that many cases. A sample that could not be read counts all its stated values as missing.

If the pilot gate is passed, set `validated: true` and `report: "docs/features/offer-reading-eval.md"` in `lib/readerStatus.js` **in the same
commit** as the generated report, then run `npm test`. Set `accuracyClaim: true` only if the report also says `Accuracy claim gate: PASSED`.
If a gate is not passed, the report's first lines say why.

## 5. Re-run when anything changes

After any change of model, prompt (`lib/offerReader.js`), reading library (`unpdf`, `read-excel-file`), row building (`lib/pdfRows.js`),
masking (`lib/redact.js`), page choice (`lib/docPages.js`), how pictures are drawn (`lib/readerWorker.js`) or how readings are put together
(`lib/docMerge.js`), run the evaluation again. A passed report describes the code that produced it.

## What this does not cover yet

The datasheet reader (`lib/datasheetReader.js`) and the bill reader (`lib/billReader.js`) are not measured by this harness; each needs its own
truth fields. Word documents are not read at all. HEIC photos from phones are untested: convert them to JPEG.
