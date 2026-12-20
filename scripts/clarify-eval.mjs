// scripts/clarify-eval.mjs: Verify Phase 7 measuring, for evaluation runs only (nothing is measured on the live site). For each offer it
// prints how many questions step 3 would ask, which ones, how many of the six home fields a document filled, and how many values the
// person corrected in the review (the `_orig` kept beside an edited value). Run: node scripts/clarify-eval.mjs
// The offers are the invented demonstrations and the development mock until real anonymised proposals exist (docs/features/verify.md):
// the numbers describe the method on those offers, not real use.
import { clarifyPlan, clarifyStats } from "../lib/clarify.js";
import { demoData } from "../lib/offerDemos.js";
import { mockOffer } from "../lib/offerMock.js";
import { normalizeOffer } from "../lib/offerModel.js";

const offers = [
  ...demoData().map((d) => ({ name: `demo ${d.id}`, offer: normalizeOffer(d.offer) })),
  { name: "development mock", offer: normalizeOffer(mockOffer().offer) },
];
const rows = [];
for (const { name, offer } of offers) {
  // what a first visit knows: only what the documents give (the place the offer names)
  const known = offer.siteLocality && offer.siteLocality.value ? { place: "document" } : {};
  const plan = clarifyPlan({ offer, known });
  const s = clarifyStats({ offer, plan });
  rows.push({ offer: name, asked: s.asked, questions: plan.ask.join(", "), "from documents": `${s.fromDocuments} of ${s.fields}`, corrections: s.corrections });
}
console.table(rows);
const mean = rows.reduce((a, r) => a + r.asked, 0) / rows.length;
console.log(`questions per offer: ${mean.toFixed(1)} on average, at most ${Math.max(...rows.map((r) => r.asked))}`);
