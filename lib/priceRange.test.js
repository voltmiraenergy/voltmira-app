import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PRICE_MAX_EUR, priceInRange } from "./priceRange.js";

test("a price for one kWh is in range; a bill amount, a typo in lei, zero or nothing is not", () => {
  for (const v of [0.18, 0.01, 0.21, PRICE_MAX_EUR, "0.18"]) assert.equal(priceInRange(v), true, String(v));
  for (const v of [0, -0.1, 3590 / 19.8, 6400, 5.01, NaN, null, undefined, ""]) assert.equal(priceInRange(v), false, String(v));
});

test("the offer and its refresh refuse a price out of range; the editor says why", () => {
  const actions = fs.readFileSync(new URL("./actions.js", import.meta.url), "utf8");
  const guards = actions.match(/if \(!priceInRange\(p\.price\)\) return \{ error: "price_range" \};/g) || [];
  assert.equal(guards.length, 2, "making the offer and bringing it up to date");
  const send = fs.readFileSync(new URL("./sendOffer.js", import.meta.url), "utf8");
  assert.match(send, /\/\^fee_hold\/\.test\(r\.error\)/, "only a fee hold brings up the fee banner");
  const step = fs.readFileSync(new URL("../app/(app)/projects/[id]/steps/ConsumptionStep.jsx", import.meta.url), "utf8");
  assert.match(step, /maxEur=\{PRICE_MAX_EUR\}/, "the lei field stops at the same bound as the euro field");
  assert.match(step, /max=\{PRICE_MAX_EUR\}/);
  assert.match(step, /!priceInRange\(p\.price\) && <p className="warn-card"/);
  const editor = fs.readFileSync(new URL("../app/(app)/projects/[id]/editor.jsx", import.meta.url), "utf8");
  // the send window, Viber and WhatsApp, and the PDF: every place that asks for the offer
  const asks = (editor.match(/await getOffer\(/g) || []).length;
  assert.equal(asks, 3);
  assert.equal((editor.match(/offerFail\(e, /g) || []).length, asks, "every way an offer is made explains a refused price");
});
