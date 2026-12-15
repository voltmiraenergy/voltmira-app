// lib/readerStatus.js: whether the proposal reader has been measured on real documents.
//
// It has not, until docs/features/offer-reading-eval.md (written by scripts/eval-offers.mjs from real, anonymised proposals) says
// "Gate: PASSED". Only then may `validated` be true, and a test enforces that. While it is false the review screen always says that
// automatic reading has not been tested on real proposals, no page or document may claim that it has, and production reads offers only
// in a labelled pilot (OFFER_READ_PILOT=on, lib/offerRoute.js).
//
// `accuracyClaim` is a second, higher bar (docs/verify/reader-evaluation.md): the same report must also say "Accuracy claim gate: PASSED",
// which needs at least 50 proposals with photos, scans and document sets among them. Only then may a page, a report or a message state how
// accurate the reading is. Passing the pilot gate alone never allows that. A test ties both to the report.
export const READER_STATUS = { validated: false, accuracyClaim: false, report: null };
