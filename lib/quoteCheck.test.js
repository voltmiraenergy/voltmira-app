import { test } from "node:test";
import assert from "node:assert/strict";
import { MARKETS, FX } from "@voltmira/engine";
import { checkQuote, parseQuoteInput, OFFER_ITEMS, LIMITS, CODES } from "./quoteCheck.js";
import { assessFinancial } from "./assessFinancial.js";
import { goodOffer, ctxOf, F, FLAT_SUN, FLAT_REGISTER } from "./assessFixtures.testutil.js";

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

// The money rule works on the share of the production that a claimed saving says is used at home. With the tariffs the check uses
// (a kWh used at home saves 3.75 lei, a kWh sent back earns 2.51), a year of P kWh is worth P x (2.51 + 1.24 x s) when a share s of
// it is used at home. For 7,500 kWh claimed and 7,000 kWh of use: our scenarios put 23 to 47 % of the production to use at home
// (25 and 50 % of each month's use, over the production), and the household cannot use more than 93 % (what it consumes while
// the panels produce). So 22,100 lei a year is a share of 35 %, 24,000 is 55 %, 28,000 is 99 %, and 30,000 is 120 %.
test("a claimed saving is taken apart: the share of the production it says is used at home, against what the use allows and our scenarios", () => {
  const claim = (savings, over) => check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: savings, ...over });
  const ok = claim(22100);
  assert.deepEqual([ok.financial.verdict, ok.financial.code, ok.financial.class], ["green", "fin_ok", "within"]);
  assert.deepEqual([ok.financial.impliedSharePct, ok.financial.physicalSharePct, ok.financial.scenarioSharePct], [35, 93, [23, 47]]);
  const cautious = claim(20000);                                        // 12 %: under our scenarios, which is cautious, not a problem
  assert.deepEqual([cautious.financial.code, cautious.financial.class, cautious.financial.impliedSharePct], ["fin_ok", "below_scenarios", 12]);
  const underValue = claim(15000);                                      // less than selling everything back would earn
  assert.deepEqual([underValue.financial.verdict, underValue.financial.class], ["green", "below_value"]);
  const high = claim(24000);                                            // 55 %: possible, but above every scenario
  assert.deepEqual([high.financial.verdict, high.financial.code, high.financial.class, high.financial.impliedSharePct], ["orange", "fin_high", "above_scenarios", 55]);
  // 28,000 is 3.73 a kWh, which the old rule passed as "within the 3.75 tariff"; but it needs 99 % of the production used at home
  const nearRetail = claim(28000);
  assert.deepEqual([nearRetail.financial.verdict, nearRetail.financial.code, nearRetail.financial.class, nearRetail.financial.impliedSharePct], ["red", "fin_far_high", "impossible", 99]);
  const over = claim(30000);                                            // 4.00 a kWh: every kWh worth more than the retail tariff
  assert.deepEqual([over.financial.verdict, over.financial.code, over.financial.class, over.financial.impliedSharePct], ["red", "fin_over_retail", "exceeds_retail", 120]);
  assert.equal(check({}).financial.code, "fin_no_claim");
  assert.equal(check({}).financial.verdict, "gray");
});

test("without the year's use a saving cannot be placed against what the home allows, except when it is worth more than the tariff", () => {
  const noUse = (savings) => check({ claimedKwh: 7500, claimedSavingsLocal: savings }).financial;
  assert.deepEqual([noUse(22100).verdict, noUse(22100).code, noUse(22100).impliedSharePct], ["gray", "fin_need_use", null]);
  assert.deepEqual([noUse(30000).verdict, noUse(30000).code, noUse(30000).physicalSharePct, noUse(30000).scenarioSharePct], ["red", "fin_over_retail", null, null], "120 % needs no knowledge of the use");
  // the production the saving is divided by is the claimed one, else our expected year
  const expected = check({ kwhYear: 7000, claimedSavingsLocal: 21600 }).financial;
  assert.deepEqual([expected.class, expected.impliedSharePct], ["within", 35], "21,600 over our expected 7,320 kWh");
});

test("only Moldova's rule is known: for another market the money answer says so, and the energy checks still run", () => {
  const ro = checkQuote({ market: "RO", currency: "RON", kw: 6, sun, stated: {}, claimedKwh: 7500, claimedSavingsLocal: 7800, kwhYear: 7000, priceLocal: 25000 });
  assert.deepEqual(ro.financial.checks, [{ verdict: "gray", code: "fin_market" }]);
  assert.deepEqual([ro.financial.verdict, ro.financial.code, ro.financial.paybackAtPrice, ro.financial.claimedPaybackYears], ["gray", "fin_market", null, null]);
  assert.equal(ro.production.code, "prod_in_range");
});

// The payback is a range from the same flows as the independent check on /verify: the engine's pessimistic, central and optimistic
// scenarios, each with its own share used at home, ageing and price growth, over 25 years, with upkeep. A claimed payback is held
// against the best of them. The claimed payback itself is the price over the claimed saving.
test("a payback shorter than the best case of our scenarios at the same price needs a clarification, far shorter is a potential issue", () => {
  const pay = (savings, price) => check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: savings, priceLocal: price });
  const fine = pay(22100, 100000);
  assert.deepEqual(fine.financial.paybackAtPrice, { pess: 5.5, expc: 4.7, opti: 4.1 });
  assert.equal(fine.financial.claimedPaybackYears, 4.5);
  assert.deepEqual(fine.financial.checks.map((c) => [c.verdict, c.code]), [["green", "fin_ok"], ["green", "fin_payback_ok"]]);
  assert.equal(fine.financial.verdict, "green", "a claim inside our scenarios raises nothing");
  assert.ok(!fine.questions.some((q) => q.code === "q_fin_basis" || q.code === "q_payback_basis"));
  // 25,000 is a 66 % share (above our scenarios), and 60,000 / 25,000 = 2.4 years is shorter than the best case at that price (2.5)
  const fast = pay(25000, 60000);
  assert.deepEqual(fast.financial.paybackAtPrice, { pess: 3.2, expc: 2.8, opti: 2.5 });
  assert.deepEqual([fast.financial.claimedPaybackYears, fast.financial.class], [2.4, "above_scenarios"]);
  assert.deepEqual(fast.financial.checks.map((c) => [c.verdict, c.code]), [["orange", "fin_high"], ["orange", "fin_payback_fast"]]);
  assert.ok(fast.questions.some((q) => q.code === "q_payback_basis") && fast.questions.some((q) => q.code === "q_fin_basis"));
  // 40,000 a year on 40,000 is a year to pay back; more than 30 % under the best case (1.7)
  const far = pay(40000, 40000);
  assert.deepEqual(far.financial.checks.map((c) => [c.verdict, c.code]), [["red", "fin_over_retail"], ["red", "fin_payback_fast"]]);
  // the home example: 8,300 kWh claimed for a 6 kWp roof, 30,000 lei a year on 95,000
  const home = check({ claimedKwh: 8300, claimedSavingsLocal: 30000, priceLocal: 95000, kwhYear: 7000 });
  assert.deepEqual(home.financial.paybackAtPrice, { pess: 5.2, expc: 4.5, opti: 3.9 });
  assert.equal(home.financial.claimedPaybackYears, 3.2);
  assert.deepEqual([home.financial.verdict, home.financial.code, home.financial.class], ["red", "fin_far_high", "impossible"], "89 % used at home from a house that can use 84 %");
  assert.deepEqual(home.financial.checks.map((c) => c.code), ["fin_far_high", "fin_payback_fast"]);
  // a payback beyond 25 years at the pessimistic end is shown as not reached, never as a number
  assert.equal(pay(22100, 400000).financial.paybackAtPrice.pess, null);
  // no payback range without the price or the use
  assert.equal(check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 22100 }).financial.paybackAtPrice, null);
  assert.equal(check({ claimedKwh: 7500, claimedSavingsLocal: 22100, priceLocal: 100000 }).financial.paybackAtPrice, null);
});

test("the quick check and the independent check judge one offer the same way when they are given the same prices", () => {
  const exportMdl = MARKETS.MD.feed * FX.MDL;
  const register = { ...FLAT_REGISTER, retail: { ...FLAT_REGISTER.retail, dayPerKwh: 3.75 }, export: { ...FLAT_REGISTER.export, monthlyPerKwh: Array(12).fill(exportMdl) } };
  for (const savings of [14000, 20000, 24900, 27000, 33000]) for (const price of [60000, 95000, 200000]) {
    const quick = checkQuote({ market: "MD", currency: "MDL", kw: 6.6, sun: FLAT_SUN, stated: {}, claimedKwh: 8300, kwhYear: 7000, claimedSavingsLocal: savings, priceLocal: price }).financial;
    const offer = goodOffer((o) => { o.lines = o.lines.filter((l) => l.category !== "battery"); o.stated.batteryKwhNominal = F(null); o.stated.priceTotal = F(price); o.claims.annualSavings = F(savings); o.claims.paybackYears = F(null); });
    const recs = Object.fromEntries(assessFinancial(ctxOf(offer, { sun: FLAT_SUN, register })).map((r) => [r.id, r]));
    const claim = recs["fin.claim"].result, pay = recs["fin.payback"].result;
    const where = `saving ${savings}, price ${price}`;
    assert.equal(quick.class, claim.class, where);
    assert.equal(quick.impliedSharePct, claim.impliedSharePct, where);
    assert.equal(quick.physicalSharePct, claim.physicalSharePct, where);
    assert.deepEqual(quick.scenarioSharePct, claim.scenarioSharePct, where);
    assert.deepEqual(quick.paybackAtPrice, { pess: pay.years.worst, expc: pay.years.central, opti: pay.years.best }, where);
    const outcome = { fin_ok: "ok", fin_high: "attention", fin_far_high: "problem", fin_over_retail: "problem" }[quick.checks[0].code];
    assert.equal(outcome, recs["fin.claim"].outcome, where);
  }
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

test("a Romanian offer is read in lei, against Romania's own tariff reference", () => {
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
  for (const market of ["MD", "RO"])
   for (const claimedKwh of [undefined, 5000, 7500, 8300, 9000])
    for (const kwhYear of [undefined, 5000, 7000, 40000])
      for (const claimedSavingsLocal of [undefined, 15000, 22000, 24000, 28000, 45000])
        for (const priceLocal of [undefined, 95000, 60000, 100000])
          for (const stated of [{}, { panel: true }, all]) {
            const r = check({ market, currency: market === "RO" ? "RON" : "MDL", claimedKwh, kwhYear, claimedSavingsLocal, priceLocal, stated });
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
