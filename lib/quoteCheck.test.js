import { test } from "node:test";
import assert from "node:assert/strict";
import { checkQuote, parseQuoteInput, OFFER_ITEMS, LIMITS, CODES } from "./quoteCheck.js";

// A roof that yields 1,220 kWh per kWp a year (about Chișinău, south at 35 degrees). A 6 kWp system is expected to make 7,320 kWh,
// and the engine's planning range around that is 6,734 to 7,906.
const sun = { yieldPerKwp: 1220, monthlyShape: Array(12).fill(1), angle: 35, aspect: 0, orientationGiven: false, place: "street" };
const base = { market: "MD", currency: "MDL", kw: 6, sun, stated: {} };
const check = (o) => checkQuote({ ...base, ...o });

test("the expected year is PVGIS times the size, inside the engine's planning range", () => {
  const r = check({});
  assert.equal(r.production.expectedKwh, 7320);
  assert.equal(r.production.lowKwh, 6734);
  assert.equal(r.production.highKwh, 7906);
  assert.deepEqual(r.planning, { low: 0.92, high: 1.08 });
});

test("a production claim is green inside the range, orange just above it, red well above it", () => {
  assert.equal(check({ claimedKwh: 7500 }).production.code, "prod_in_range");
  assert.equal(check({ claimedKwh: 7500 }).production.verdict, "green");
  assert.equal(check({ claimedKwh: 8300 }).production.code, "prod_above");
  assert.equal(check({ claimedKwh: 8300 }).production.verdict, "orange");
  // 10% over the top of the range is 8,697
  assert.equal(check({ claimedKwh: 8700 }).production.code, "prod_far_above");
  assert.equal(check({ claimedKwh: 8700 }).production.verdict, "red");
});

test("a claim far under the range is orange, a cautious one is green, no claim is gray", () => {
  assert.equal(check({ claimedKwh: 5000 }).production.code, "prod_below");
  assert.equal(check({ claimedKwh: 6000 }).production.code, "prod_in_range", "15% under the bottom is cautious, not a problem");
  assert.equal(check({}).production.code, "prod_no_claim");
  assert.equal(check({}).production.verdict, "gray");
});

test("a system bigger than the year's use is orange, one that matches it green, an unknown use gray", () => {
  assert.equal(check({ kwhYear: 5000 }).sizing.code, "size_over");
  assert.equal(check({ kwhYear: 5000 }).sizing.verdict, "orange");
  assert.equal(check({ kwhYear: 7000 }).sizing.code, "size_ok");
  assert.equal(check({ kwhYear: 7000 }).sizing.coveragePct, 105);
  assert.equal(check({ kwhYear: 40000 }).sizing.code, "size_small");
  assert.equal(check({ kwhYear: 40000 }).sizing.verdict, "green", "small is fine when the roof or budget limits it");
  assert.equal(check({}).sizing.code, "size_unknown");
  assert.equal(check({}).sizing.verdict, "gray");
});

test("a month's bill stands in for the year's use, at the retail tariff", () => {
  const r = check({ billMonthLocal: 1800 });
  // 1,800 lei a month is 21,600 a year, and a kWh is 3.75 lei: 5,760 kWh
  assert.equal(r.sizing.consumptionKwh, 5760);
});

test("the saving per kWh is compared with the tariff the engine uses", () => {
  const ok = check({ claimedKwh: 7500, claimedSavingsLocal: 28000 });          // 3.73 per kWh, the tariff is 3.75
  assert.equal(ok.financial.verdict, "green");
  assert.equal(ok.financial.code, "fin_ok");
  const high = check({ claimedKwh: 7500, claimedSavingsLocal: 36000 });        // 4.80: still inside the highest published tariffs
  assert.equal(high.financial.code, "fin_high");
  assert.equal(high.financial.verdict, "orange");
  const far = check({ claimedKwh: 7500, claimedSavingsLocal: 45000 });         // 6.00 per kWh, 60% over the tariff
  assert.equal(far.financial.code, "fin_far_high");
  assert.equal(far.financial.verdict, "red");
  assert.equal(check({}).financial.code, "fin_no_claim");
  assert.equal(check({}).financial.verdict, "gray");
});

test("a payback far shorter than our optimistic scenario at the same price is orange, even when the tariff is fine", () => {
  const r = check({ claimedKwh: 8300, claimedSavingsLocal: 30000, priceLocal: 95000, kwhYear: 7000 });
  assert.equal(r.financial.paybackAtPrice.opti, 3.9);
  assert.equal(r.financial.claimedPaybackYears, 3.2);
  assert.equal(r.financial.verdict, "orange");
  assert.equal(r.financial.code, "fin_payback_fast");
  assert.ok(r.financial.checks.some((c) => c.code === "fin_ok"), "the per kWh value was fine");
  assert.ok(r.questions.some((q) => q.code === "q_payback_basis"));
  assert.ok(!r.questions.some((q) => q.code === "q_fin_basis"), "the tariff was fine, so the tariff is not what to ask about");
  assert.ok(check({ claimedKwh: 7500, claimedSavingsLocal: 45000 }).questions.some((q) => q.code === "q_fin_basis"));
  // a claim that sits inside our scenarios raises nothing
  const calm = check({ claimedKwh: 7500, claimedSavingsLocal: 26000, priceLocal: 100000, kwhYear: 7000 });
  assert.equal(calm.financial.verdict, "green");
});

test("the price is never judged without a sourced price list: it is gray, with the price per kW shown", () => {
  const r = check({ priceLocal: 95000 });
  assert.equal(r.price.verdict, "gray");
  assert.equal(r.price.code, "price_no_reference");
  assert.equal(r.price.perKwLocal, 15833);
  assert.equal(r.price.perKwEur, 800);
  assert.equal(check({}).price.perKwLocal, null);
});

test("evidence completeness lists what the offer does not state", () => {
  const all = Object.fromEntries(OFFER_ITEMS.map((k) => [k, true]));
  assert.equal(check({ stated: all }).evidence.verdict, "green");
  const some = check({ stated: { panel: true, inverter: true, warranty: false } });
  assert.equal(some.evidence.verdict, "orange");
  assert.deepEqual(some.evidence.missing, ["warranty", "itemised", "assumptions", "scope"]);
  assert.equal(check({}).evidence.verdict, "gray", "nothing ticked is an unanswered question, not an offer with nothing in it");
});

test("technical compatibility is never claimed: it is gray until the datasheets are in", () => {
  const r = check({ claimedKwh: 7500, kwhYear: 7000, stated: Object.fromEntries(OFFER_ITEMS.map((k) => [k, true])) });
  assert.equal(r.dimensions.technical.verdict, "gray");
  assert.equal(r.dimensions.technical.code, "tech_not_assessed");
  assert.ok(r.notAssessed.includes("compatibility") && r.notAssessed.includes("battery") && r.notAssessed.includes("price_market"));
});

test("the four dimensions stay apart: a sound energy answer and a thin evidence answer do not average out", () => {
  const r = check({ claimedKwh: 7500, kwhYear: 7000 });
  assert.equal(r.dimensions.energy.verdict, "green");
  assert.equal(r.dimensions.evidence.verdict, "gray");
  assert.equal(r.dimensions.technical.verdict, "gray");
  assert.ok(!("score" in r) && !("overall" in r), "no single number");
});

test("the energy dimension is the worse of its two checks", () => {
  assert.equal(check({ claimedKwh: 7500, kwhYear: 5000 }).dimensions.energy.verdict, "orange", "claim fine, size over the use");
  assert.equal(check({ claimedKwh: 9000, kwhYear: 7000 }).dimensions.energy.verdict, "red", "size fine, claim far above");
});

test("the questions start with the findings, then always ask for compatibility and other sizes", () => {
  const r = check({ claimedKwh: 9000, kwhYear: 5000, priceLocal: 90000 });
  const codes = r.questions.map((q) => q.code);
  assert.equal(codes[0], "q_prod_basis");
  assert.ok(codes.includes("q_size_over") && codes.includes("q_itemised") && codes.includes("q_equipment") && codes.includes("q_price_basis"));
  assert.ok(codes.includes("q_compat") && codes.includes("q_alt_sizes"));
  const full = check({ claimedKwh: 7500, stated: Object.fromEntries(OFFER_ITEMS.map((k) => [k, true])) });
  assert.ok(!full.questions.some((q) => ["q_equipment", "q_warranty", "q_itemised", "q_scope", "q_assumptions"].includes(q.code)), "nothing to ask about what the offer states");
});

test("confidence reflects the evidence given, in words", () => {
  assert.equal(check({}).confidence.level, "insufficient", "an offer and an address, nothing about the use");
  assert.equal(check({ kwhYear: 7000 }).confidence.level, "low");
  assert.ok(check({}).confidence.improve.includes("bills_12"));
  const more = check({ kwhYear: 7000, sun: { ...sun, orientationGiven: true }, stated: Object.fromEntries(OFFER_ITEMS.map((k) => [k, true])) });
  assert.equal(more.confidence.level, "moderate");
});

test("a euro or lei offer is read in its own currency", () => {
  const eur = check({ currency: "EUR", priceLocal: 4800, claimedKwh: 7500, claimedSavingsLocal: 1400 });
  assert.equal(eur.price.perKwEur, 800);
  assert.equal(eur.financial.retailPerKwh, 0.19, "the retail tariff in euros");
});

test("Romania is checked against its own tariff and in lei", () => {
  const ro = checkQuote({ market: "RO", currency: "RON", kw: 6, sun, stated: {}, claimedKwh: 7500, claimedSavingsLocal: 7800 });
  assert.equal(ro.financial.retailPerKwh, 1.04);
  assert.equal(ro.market, "RO");
});

test("the form's numbers are read safely: decimal commas, blanks as not given, bad values rejected", () => {
  const ok = parseQuoteInput({ country: "MD", address: "Chișinău", kw: "6,5", price: "95 000", claimedKwh: "", stated: { panel: true } });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.kw, 6.5);
  assert.equal(ok.value.priceLocal, 95000);
  assert.equal(ok.value.claimedKwh, null);
  assert.equal(ok.value.stated.panel, true);
  assert.equal(ok.value.stated.inverter, false);
  assert.deepEqual(parseQuoteInput({ address: "x" }).errors, { kw: "required" });
  assert.deepEqual(parseQuoteInput({ address: "x", kw: "0" }).errors, { kw: "range" });
  assert.deepEqual(parseQuoteInput({ kw: 5 }).errors, { address: "required" });
  assert.equal(parseQuoteInput({ address: "x", kw: 5, price: "-4" }).errors.price, "range");
  assert.equal(parseQuoteInput({ address: "x", kw: 5, country: "UA" }).ok, false, "only Moldova and Romania");
  assert.equal(parseQuoteInput({ address: "x", kw: 5, currency: "USD" }).ok, false);
  assert.equal(parseQuoteInput(null).ok, false);
});

test("CODES lists exactly the codes the check can produce, so the page can word every one of them", () => {
  const got = { production: new Set(), sizing: new Set(), financial: new Set(), evidence: new Set(), questions: new Set(), technical: new Set(), price: new Set(), notAssessed: new Set() };
  const all = Object.fromEntries(OFFER_ITEMS.map((k) => [k, true]));
  for (const claimedKwh of [undefined, 5000, 7500, 8300, 9000])
    for (const kwhYear of [undefined, 5000, 7000, 40000])
      for (const claimedSavingsLocal of [undefined, 28000, 36000, 45000])
        for (const priceLocal of [undefined, 95000, 60000, 100000])
          for (const stated of [{}, { panel: true }, all]) {
            const r = check({ claimedKwh, kwhYear, claimedSavingsLocal, priceLocal, stated });
            got.production.add(r.production.code); got.sizing.add(r.sizing.code);
            r.financial.checks.length ? r.financial.checks.forEach((c) => got.financial.add(c.code)) : got.financial.add(r.financial.code);
            got.evidence.add(r.evidence.code); got.technical.add(r.dimensions.technical.code); got.price.add(r.price.code);
            r.questions.forEach((q) => got.questions.add(q.code)); r.notAssessed.forEach((k) => got.notAssessed.add(k));
          }
  for (const k of Object.keys(CODES)) assert.deepEqual([...got[k]].sort(), [...CODES[k]].sort(), k);
});

test("the limits are the ones the page explains", () => {
  assert.equal(LIMITS.claimSlack, 0.10);
  assert.equal(LIMITS.coverOver, 1.10);
});
