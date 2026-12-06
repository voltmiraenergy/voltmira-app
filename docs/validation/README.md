# Validation kit

What VoltMira has to prove before building more: that consumers will pay for an accurate, trustworthy and independent verification of their energy investment. The approved plan is `docs/business/plan.md`; this folder holds the working materials for its priorities 2 to 7.

| Order | Document | Who uses it | Plan priority |
|---|---|---|---|
| 1 | `offer-collection.md` | the owner, when asking people for real offers | 2, real-offer validation |
| 2 | `offer-log.csv` | the owner, one row per collected offer | 2, and research questions 2, 6, 8, 12 |
| 3 | `interview-guide.md` | the owner, in 15 conversations with recent buyers | research questions 1, 4, 5, 9, 11 |
| 4 | `engineer-review.md` | the reviewing engineer | 4, independent engineering review |
| 5 | `pilot-metrics.md` and `pilot-log.csv` | the owner, during the paid pilot | 6 and 7 |

Rules that apply to everything here:

- Real offers never enter the repository. They go to `eval/samples/`, which git ignores (`eval/README.md`).
- The consent wording in `offer-collection.md` is a draft. Counsel reviews it before it is used with strangers.
- Nothing here changes what the product claims. The reader stays "not tested on real proposals" until `docs/features/offer-reading-eval.md` says the gate passed.
