// lib/readerStatus.js: whether the proposal reader has been measured on real documents.
//
// It has not, until docs/features/offer-reading-eval.md (written by scripts/eval-offers.mjs from real, anonymised proposals) says
// "Gate: PASSED". Only then may `validated` be true, and a test enforces that. While it is false the review screen always says that
// automatic reading has not been tested on real proposals, and no page or document may claim that it has.
export const READER_STATUS = { validated: false, report: null };
