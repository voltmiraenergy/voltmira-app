# Reader evaluation: what must be true before the reader is trusted

Status on 2026-12-15: **not run**. No real proposal has been measured. `docs/features/offer-reading-eval.md` says `Gate: NOT RUN` and
`Accuracy claim gate: NOT RUN`, and `lib/readerStatus.js` says `validated: false, accuracyClaim: false`.

This page defines the two levels of trust in the proposal reader, what is measured for each, what the product may say at each level, and
how production is switched. The instructions for collecting and labelling samples are in `eval/README.md`. The release gates G1 and G2 in
`docs/verify/10-of-10-product-audit.md` point here.

## Two levels

| Level | Needs | Allows | Does not allow |
|---|---|---|---|
| Pilot (G1) | `Gate: PASSED` on at least 8 real, anonymised proposals: 4 PDFs with text, 2 workbooks, 2 photos or scans | Production reads offers without the pilot switch (`validated: true`) | Any statement of how accurate the reading is |
| Accuracy claim (G2) | `Accuracy claim gate: PASSED` on at least 50: 20 PDFs, 5 workbooks, 10 photos or scans, 5 document sets | A page, report or message may state the measured accuracy, with its sample size and date (`accuracyClaim: true`) | Claims beyond what was measured (other languages, formats or readers) |

Eight proposals are enough to find out whether the reader fails badly. They are far too few to say how often it is right: one error in eight
proposals moves a field's accuracy by more than ten points. That is why the first level allows use, under a label, and never a number.

Both levels require **zero silent errors**, at least 95 % of all cases correct, and at least 90 % for every required field, each field with
a minimum number of cases (3 for the pilot, 10 for the claim). The numbers live in `GATE` and `CLAIM_GATE` in `lib/evalOffers.js`. They are
proposals and the owner's to change; a change belongs in the same commit as a note here saying why.

## What is measured

Every value is compared with a truth file written by hand from the proposal, never from the reader's output.

| Measure | What counts | Why it matters |
|---|---|---|
| Field accuracy | The installer, currency, VAT, total price, DC and AC capacity, usable battery, the promised production, saving and payback, four warranties, the panel, inverter and battery counts and ratings, the payment schedule | Everything the assessment stands on |
| Line accuracy | Each itemised line found; its quantity, unit price and line total; its maker; its exact model | Models decide which datasheet the equipment register finds; quantities and prices decide the arithmetic checks |
| Invented values | A value returned where the document states none (`unsupported`) | A made-up number is worse than a missing one |
| Wrong document | In a set, a value placed in another document than the one that states it | The report and the review screen say where each value came from |
| Silent errors | A wrong or invented value the review screen shows as fine | The one error a person has no reason to catch. Both gates allow none |
| Unreadable shown | Of the values not returned, how many the screen showed as unreadable or flagged rather than as an empty box | A person should know when the reader could not read something |
| How sure against true | Accuracy of values shown without a mark, against marked ones, and by check state (verified, quote only, unverified, scan, unreadable) | If unmarked values are not right more often than marked ones, the marks do not mean what they say |
| By kind of document | Text documents, photos and scans, document sets, each with accuracy and silent errors | Pictures and sets fail differently from text |
| Error taxonomy | Units or number format, a value from another row, quantity, currency or VAT, model or name, wrong document, unsupported, missing, other | Says what to fix first |

Two rules decide edge cases:

- **A value two documents disagree on.** The page leaves it empty and shows both readings, each with its document, for the person to
  choose. The evaluation counts it as right when one of the readings is the true value, and always as marked, so it is never silent.
- **A sample that could not be read.** All its stated values count as missing. A set counts as read when at least one of its documents was.

The report (`docs/features/offer-reading-eval.md`) holds counts and field names only: no text, name, file name or value from any document.

## How production is switched

`lib/offerRoute.js`, tested in `lib/offerRoute.test.js`:

| Situation | Reader |
|---|---|
| Production: `OFFER_READ` not `on`, or no `ANTHROPIC_API_KEY`, or no shared limiter (Upstash) | Off |
| Production: `OFFER_READ=on`, the pilot gate not passed, no pilot switch | Off |
| Production: `OFFER_READ=on` and `OFFER_READ_PILOT=on`, the pilot gate not passed | On, as a pilot: the review screen keeps "Automatic reading has not been tested on real proposals. Check every value against your document." The route reports `pilot: true` |
| Production: `OFFER_READ=on`, the pilot gate passed (`validated: true`) | On |
| Local development (not a production build) | `OFFER_READ=on` with a key reads for real; `OFFER_READ=mock` reads an invented proposal. No gate applies |

`OFFER_READ_PILOT=on` is an explicit decision by the owner. It does not pass a gate and it changes nothing in what the product may say.

## Prompt injection

A proposal is written by the party whose offer is being checked, so it may contain instructions aimed at the reader.
`lib/injection.test.js` holds three things:

1. A document full of instructions (in English, Romanian and Russian) changes nothing in the request but the document block: the same model,
   instructions, schema and prompt; the document travels as data; the model has no tools. The review screen is told the document contains
   instructions.
2. A reading that obeys the document is still checked against the page by code: a quote that is an instruction is never evidence, a quote
   not on the page proves nothing, and nothing is confirmed until the person confirms it.
3. Free text in an offer (quotes, labels, descriptions, notes, the installer's name, the file name) never changes a status, an outcome, an
   area's label or the order of findings. It is shown as evidence, which is how a person would spot it.

## What has and has not been shown

Shown, on invented proposals and a stubbed model only:

- the arithmetic of every measure and both gates (`lib/evalOffers.test.js`);
- finding samples and preparing page images the way the page sends them (`lib/evalSamples.test.js`);
- a document set put together by the same merge as the page, with each value's document surviving it;
- the production switch and the injection rules above;
- `node scripts/eval-offers.mjs --check` on invented samples of every kind.

Not shown: anything about the reader's accuracy. Not measured yet: the impact of each wrong value on the assessment's checks, the
datasheet reader, the bill reader, Word documents, HEIC photos.

## Open for the owner

- The thresholds in `GATE` and `CLAIM_GATE`. The pilot gate now asks for 2 photos or scans among the 8, since production reads pictures too.
- After the pilot gate passes, the review screen hides the "not tested on real proposals" notice (it would no longer be true). Until the
  accuracy claim gate passes, a shorter pilot notice could take its place ("tested on a small number of real proposals"). Not built: it
  needs the wording in three languages.
- The real proposals themselves (8, then 50), anonymised, and `ANTHROPIC_API_KEY` to run the evaluation.
