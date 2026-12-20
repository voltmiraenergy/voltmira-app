# Proposal reader evaluation

Gate: NOT RUN

Accuracy claim gate: NOT RUN

The proposal reader has not been measured on real proposals. This file is replaced by the report that `scripts/eval-offers.mjs` generates
from real, anonymised proposals (see `eval/README.md` and `docs/verify/reader-evaluation.md`). Until that report exists and says `Gate: PASSED`:

- `lib/readerStatus.js` says the reader is not validated;
- the review screen on the proposal check page says "Automatic reading has not been tested on real proposals. Check every value against your document.";
- `OFFER_READ=on` reads nothing in production unless the owner also switches on the labelled pilot, `OFFER_READ_PILOT=on` (see `.env.example`);
- no page, document or message may say the reader has been tested, validated or is accurate.

Passing `Gate: PASSED` (8 proposals) lets the reader run in production. It still allows no statement of accuracy: that needs
`Accuracy claim gate: PASSED` (at least 50 proposals), and `accuracyClaim` in `lib/readerStatus.js`.

What does exist is the machinery: the reader and its checks (`lib/offerReader.js`), the evaluation arithmetic and its tests
(`lib/evalOffers.js`, `lib/evalOffers.test.js`), the script, the truth template and the instructions. They were exercised only on invented
proposals and a stubbed model; that proves the plumbing, not the reading.
