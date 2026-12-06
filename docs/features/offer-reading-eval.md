# Proposal reader evaluation

Gate: NOT RUN

The proposal reader has not been measured on real proposals. This file is replaced by the report that `scripts/eval-offers.mjs` generates
from real, anonymised proposals (see `eval/README.md`). Until that report exists and says `Gate: PASSED`:

- `lib/readerStatus.js` says the reader is not validated;
- the review screen on the proposal check page says "Automatic reading has not been tested on real proposals. Check every value against your document.";
- `OFFER_READ=on` stays out of production (see `.env.example`);
- no page, document or message may say the reader has been tested, validated or is accurate.

What does exist is the machinery: the reader and its checks (`lib/offerReader.js`), the evaluation arithmetic and its tests
(`lib/evalOffers.js`, `lib/evalOffers.test.js`), the script, the truth template and the instructions. They were exercised only on invented
proposals and a stubbed model; that proves the plumbing, not the reading.
