# Evaluating the proposal reader

The reader that turns an installer's proposal into a structured offer is **experimental until it has been measured on real proposals**.
This folder holds what that measurement needs. Nothing in `eval/samples/` or `eval/results/` is ever committed (`.gitignore`), and no
real proposal is ever a test fixture (`lib/fixtures/` holds invented ones).

Until `docs/features/offer-reading-eval.md` says `Gate: PASSED`, `lib/readerStatus.js` says the reader is not validated, the review screen
says automatic reading has not been tested on real proposals, and no page or document may say otherwise. A test (`lib/verifyPage.test.js`)
fails if the two disagree.

## 1. Collect samples

At least 8 proposals, and the report lists the mix:

- 4 or more PDFs with a text layer, 2 or more `.xlsx` (CSV counts too, but not toward those two minimums);
- Romanian and Russian;
- with and without a battery, and at least one hybrid system.

**Anonymise before the file goes into `eval/samples/`.** Remove names, addresses, phone numbers, emails, IBANs and signatures *in the file*,
by editing the source document or exporting a copy with those parts replaced. Drawing a black box over text in a PDF viewer is not enough:
the text is still underneath and the reader will find it. The preview on the proposal check page shows what the app itself would mask and
what it would not.

Name each file `NN-anything.pdf` (or `.xlsx`, `.csv`) and put its truth file beside it as `NN-anything.truth.json`. The report numbers
samples by their order in the folder and never prints a file name.

## 2. Label the truth by hand

Copy `truth.template.json` next to each proposal and fill it in **from the proposal, never from the reader's output**. A number or text where
the document states it, `null` where it does not (a value the reader returns where you wrote `null` is counted as an unsupported value,
which is an error). Units: kWp, kW, kWh, years, and the document's own currency and amounts.

- `stated.dcKwp`, `stated.acKw`, `stated.batteryKwhUsable`: the totals the document *states*. Put a battery capacity in
  `batteryKwhUsable` only if the document says it is usable ("utilizabil", "полезная"); the capacity of each battery line goes in `lines`.
- `lines`: every itemised line, with `category` (panel, inverter, battery, mounting, cabling, protection, monitoring, installation,
  permit, other), `quantity`, the rating of one unit with its unit (`Wp`, `kW`, `kWh`, or `none`), `unitPrice` and `lineTotal`.
- `terms.payment`: the percentages of the payment schedule, in any order; an empty list when none is stated.
- `topology`: `on_grid`, `hybrid`, `off_grid` or `unknown`; `hasBattery`, `language` (`ro`, `ru`, `en`) and `format` describe the sample.

`node scripts/eval-offers.mjs --check` validates every truth file and prints the mix. It makes no model call and costs nothing.

## 3. Run it

```
node scripts/eval-offers.mjs --check                      # the samples and their truth files
node scripts/eval-offers.mjs --yes --model <model id>     # reads every sample with the model (needs ANTHROPIC_API_KEY, spends credit)
node scripts/eval-offers.mjs --yes --limit 2              # a trial; writes eval/results/partial-*.md, never the gate report
```

Add `--price-in` and `--price-out` (per million tokens, from the provider's price list) to get a cost per proposal; the script never
assumes a price. The key is read from the environment by the SDK and never printed. A run takes the file through exactly what the browser
does: text rows rebuilt from positions, the same masking, the same page choice, then `readOffer`, the code the route runs.

## 4. Read the report

`docs/features/offer-reading-eval.md` is generated and holds **counts and field names only**: no text, name, file name or value from any
document. `eval/results/<time>.json` holds per-value results for debugging and stays on your machine.

| Measure | Meaning |
|---|---|
| Accuracy per critical field | exact match after normalising units (Wp, kWp), for 19 required fields and 4 secondary ones |
| Silent error | a wrong or unsupported value with its quote found and nothing flagged: the review screen shows it as fine |
| Flagged wrong | a wrong value the screen marks ("words found, but not this number", "not found in the text", or a flag) |
| Missing, unsupported | a stated value not returned; a value returned where the document states none |
| Error taxonomy | units or number format, a value from another row, quantity, currency or VAT, unsupported, missing, other |
| Impact | which assessment checks change when a wrong value is used (filled in once the assessment exists) |

**The gate** (the numbers were proposed in the plan and are yours to change in `lib/evalOffers.js`, `GATE`): at least 8 proposals with at
least 4 PDFs and 2 workbooks; at least 95 % of cases correct overall and 90 % for every required field, each with at least 3 cases; and
**zero** silent errors. A proposal that could not be read counts all its stated fields as missing.

If the gate is passed, set `validated: true` and `report: "docs/features/offer-reading-eval.md"` in `lib/readerStatus.js` **in the same commit**
as the generated report, then run `npm test`. If it is not passed, the reader stays experimental and the report's first lines say why.

## 5. Re-run when anything changes

After any change of model, prompt (`lib/offerReader.js`), reading library (`unpdf`, `read-excel-file`), row building (`lib/pdfRows.js`),
masking (`lib/redact.js`) or page choice (`lib/docPages.js`), run the evaluation again. A passed report describes the code that produced it.

## What this does not cover yet

Scanned proposals and photos, and electricity bills, are Session 2C. Datasheet reading is Session 3. Their samples and truth fields are
added to this harness when those readers exist.
