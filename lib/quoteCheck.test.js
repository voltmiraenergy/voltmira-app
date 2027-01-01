import { test } from "node:test";
import assert from "node:assert/strict";
import { checkQuote, parseQuoteInput, OFFER_ITEMS, LIMITS, CODES } from "./quoteCheck.js";
import { assessFinancial } from "./assessFinancial.js";
import { registerFor } from "./tariffRegister.js";
import { goodOffer, ctxOf, F, FLAT_SUN } from "./assessFixtures.testutil.js";

// A roof that yields 1,220 kWh per kWp a year (about Chișinău, south at 35 degrees). A 6 kWp system is expected to make 7,320 kWh,
// and the engine's planning range around that is 6,734 to 7,906.
const sun = { yieldPerKwp: 1220, monthlyShape: Array(12).fill(1), angle: 35, aspect: 0, orientationGiven: false, place: "street" };
// worked by hand on version 1 of the tariff rules, in force until 2026-11-26
const DAY = "2026-11-05";
const base = { market: "MD", currency: "MDL", kw: 6, sun, stated: {}, today: DAY };
const check = (o) => checkQuote({ ...base, ...o });

test("the expected year is PVGIS times the size, inside the engine's planning range", () => {
  const r = check({});
  assert.equal(r.production.expectedKwh, 7320);
  assert.equal(r.production.lowKwh, 6734);
  assert.equal(r.production.highKwh, 7906);
  assert.deepEqual(r.planning, { low: 0.92, high: 1.08 });
});

test("a production claim is green inside the range, orange just above it and well above it, never red", () => {
  assert.equal(check({ claimedKwh: 7500 }).production.code, "prod_in_range");
  assert.equal(check({ claimedKwh: 7500 }).production.verdict, "green");
  assert.equal(check({ claimedKwh: 8300 }).production.code, "prod_above");
  assert.equal(check({ claimedKwh: 8300 }).production.verdict, "orange");
  // 10% over the top of the range is 8,697
  assert.equal(check({ claimedKwh: 8700 }).production.code, "prod_far_above");
  assert.equal(check({ claimedKwh: 8700 }).production.verdict, "orange", "a stronger request, not a red verdict: the range is a planning assumption");
  assert.equal(check({ claimedKwh: 20000 }).production.verdict, "orange");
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

// The money rule places a promised saving against the VALUE of the promised production, never against a guess of how much is used at home.
// For 7,500 kWh promised and 7,000 kWh of use, at the register's prices (Premier Energy: 3.75 lei for a kWh used at home, the operator's
// monthly buy-back table for the surplus, 2.57 lei on average), a home's cautious scenario (25 % of its use under the sun) is worth about
// 21,400 lei a year and its generous one (50 %) 23,400, to the nearest 100. The highest retail price in play with no supplier given is
// RED Nord's 4.89 plus 20 % VAT for a home: 5.87 a kWh, or 44,000 lei for the whole production. None of this is a limit of physics.
test("a promised saving is placed against the value of the promised production under illustrative scenarios, and never turned into a share of energy", () => {
  const claim = (savings, over) => check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: savings, ...over }).financial;
  const ok = claim(22100);
  assert.deepEqual([ok.verdict, ok.code, ok.class, ok.valueRange, ok.ceilingValue], ["green", "fin_ok", "within", [21400, 23400], 44000]);
  assert.deepEqual([claim(21300).class, claim(21400).class, claim(23400).class, claim(23500).class], ["below", "within", "within", "above"], "the boundaries are at the precision the figures are shown");
  assert.deepEqual([claim(20000).verdict, claim(20000).code, claim(20000).class], ["green", "fin_ok", "below"], "a cautious figure is not a problem");
  assert.deepEqual([claim(24000).verdict, claim(24000).code, claim(24000).class], ["orange", "fin_high", "above"]);
  // 28,000 (3.73 a kWh) was "within the tariff" under the first rule and "impossible" under the second; here it is a question, with its reason
  assert.deepEqual([claim(28000).verdict, claim(28000).code], ["orange", "fin_high"]);
  assert.deepEqual([claim(30000).verdict, claim(30000).code], ["orange", "fin_high"], "4.00 a kWh is below the highest retail price in play, so a higher tariff, VAT or more daytime use can explain it");
  assert.equal(Object.keys(ok).some((k) => /share|physical/i.test(k)), false, "no inferred self-consumption anywhere in the answer");
  assert.deepEqual(ok.basis, { rulesVerified: false, surplusPct: 58, kind: "residential", calc: "2026-11-05.1" }, "and the answer says what it stands on: an unverified rule, and how much of the value is the surplus");
  assert.equal(check({}).financial.code, "fin_no_claim");
  assert.equal(check({}).financial.verdict, "gray");
});

test("beyond what the whole production could be worth at the highest retail price in play, it is the strongest request, and red only once the prices are verified", () => {
  const claim = (savings, kwh = 7500) => check({ claimedKwh: kwh, kwhYear: 7000, claimedSavingsLocal: savings }).financial;
  assert.equal(claim(44000).class, "above", "at the ceiling it is not over it");
  const beyond = claim(44100);
  assert.deepEqual([beyond.verdict, beyond.code, beyond.class], ["orange", "fin_far_high", "ceiling"], "not red: the retail rates, their VAT and the crediting rule are unverified");
  assert.equal(beyond.basis.rulesVerified, false);
  assert.ok(check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 44100 }).questions.some((q) => q.code === "q_fin_basis"));
  // the same 6 lei a kWh for a business, which recovers VAT: its ceiling is 4.89 a kWh, 36,700 for the production
  const biz = check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 36800, kind: "business" }).financial;
  assert.deepEqual([biz.class, biz.ceilingValue], ["ceiling", 36700]);
  assert.equal(check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 36700, kind: "business" }).financial.class, "above");
});

test("a business that works in daylight has its own scenarios: the figure that asks a home a question is inside its range", () => {
  const f = (kind) => check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 25000, kind }).financial;
  assert.deepEqual(f("residential").valueRange, [21400, 23400]);
  assert.deepEqual(f("business").valueRange, [23000, 25500]);
  assert.deepEqual(f("farm").valueRange, [21800, 24300]);
  assert.deepEqual(f("commercial").valueRange, [22600, 25100]);
  assert.deepEqual([f("residential").code, f("business").code, f("farm").code, f("commercial").code], ["fin_high", "fin_ok", "fin_high", "fin_ok"]);
  assert.equal(f("business").basis.kind, "business");
  assert.ok(f("business").basis.surplusPct < f("residential").basis.surplusPct, "a business sends less of its energy to the grid");
  assert.equal(check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 25000 }).kind, "residential", "no kind given is a home");
  assert.equal(check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 25000, kind: "business" }).kind, "business");
});

test("without the year's use a saving cannot be placed in the scenarios; only the ceiling can be told", () => {
  const noUse = (savings) => check({ claimedKwh: 7500, claimedSavingsLocal: savings }).financial;
  assert.deepEqual([noUse(22100).verdict, noUse(22100).code, noUse(22100).class, noUse(22100).valueRange], ["gray", "fin_need_use", null, null]);
  assert.deepEqual([noUse(44100).verdict, noUse(44100).code, noUse(44100).class], ["orange", "fin_far_high", "ceiling"], "worth more than the whole production could be, whatever the use");
  // the production the saving is divided by is the claimed one, else our expected year (7,320 kWh)
  const expected = check({ kwhYear: 7000, claimedSavingsLocal: 21600 }).financial;
  assert.deepEqual([expected.class, expected.impliedPerKwh], ["within", 2.95], "21,600 over our expected 7,320 kWh");
});

test("only Moldova's rule is known: for another market the money answer says so, and the energy checks still run", () => {
  const ro = checkQuote({ market: "RO", currency: "RON", kw: 6, sun, stated: {}, claimedKwh: 7500, claimedSavingsLocal: 7800, kwhYear: 7000, priceLocal: 25000 });
  assert.deepEqual(ro.financial.checks, [{ verdict: "gray", code: "fin_market" }]);
  assert.deepEqual([ro.financial.verdict, ro.financial.code, ro.financial.paybackAtPrice, ro.financial.claimedPaybackYears, ro.financial.basis], ["gray", "fin_market", null, null, null]);
  assert.equal(ro.production.code, "prod_in_range");
});

// The payback is a range from the same flows as the independent check on /verify: the engine's pessimistic, central and optimistic scenarios,
// each with its own direct use, ageing and price growth, over 25 years, with upkeep, shown to the half year. A claimed payback (the price over
// the claimed saving) is held against the best of the range at that precision, with no margin of its own, and is never a red verdict.
test("a payback shorter than the best case of our scenarios needs a clarification, however much shorter", () => {
  const pay = (savings, price) => check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: savings, priceLocal: price }).financial;
  const fine = pay(22100, 100000);
  assert.deepEqual(fine.paybackAtPrice, { pess: 5.5, expc: 4.5, opti: 4 });
  assert.equal(fine.claimedPaybackYears, 4.5);
  assert.deepEqual(fine.checks.map((c) => [c.verdict, c.code]), [["green", "fin_ok"], ["green", "fin_payback_ok"]]);
  assert.equal(fine.verdict, "green", "a claim inside our scenarios raises nothing");
  assert.ok(!check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 22100, priceLocal: 100000 }).questions.some((q) => q.code === "q_fin_basis" || q.code === "q_payback_basis"));
  // 40,000 a year on 40,000 is a year to pay back; our best case at that price is a year and a half
  const fast = pay(40000, 40000);
  assert.deepEqual(fast.paybackAtPrice, { pess: 2, expc: 2, opti: 1.5 });
  assert.deepEqual(fast.checks.map((c) => [c.verdict, c.code]), [["orange", "fin_high"], ["orange", "fin_payback_fast"]]);
  assert.ok(check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 40000, priceLocal: 40000 }).questions.some((q) => q.code === "q_payback_basis"));
  assert.equal(fast.verdict, "orange", "never red, however fast: the figures stand on an unverified rule");
  // at the half year it is shown to, 1.7 and 1.5 are the same: not faster
  assert.equal(pay(24000, 40000).checks.find((c) => c.code.startsWith("fin_payback")).code, "fin_payback_ok");
  // the home example: 8,300 kWh promised for a 6 kWp roof, 30,000 lei a year on 95,000
  const home = check({ claimedKwh: 8300, claimedSavingsLocal: 30000, priceLocal: 95000, kwhYear: 7000 }).financial;
  assert.deepEqual(home.paybackAtPrice, { pess: 5, expc: 4.5, opti: 4 });
  assert.equal(home.claimedPaybackYears, 3.2);
  assert.deepEqual(home.checks.map((c) => [c.verdict, c.code]), [["orange", "fin_high"], ["orange", "fin_payback_fast"]], "a request for clarification on both counts, not a red verdict");
  assert.equal(home.verdict, "orange");
  // a payback beyond 25 years at the pessimistic end is shown as not reached, never as a number
  assert.equal(pay(22100, 400000).paybackAtPrice.pess, null);
  // no payback range without the price or the use
  assert.equal(check({ claimedKwh: 7500, kwhYear: 7000, claimedSavingsLocal: 22100 }).financial.paybackAtPrice, null);
  assert.equal(check({ claimedKwh: 7500, claimedSavingsLocal: 22100, priceLocal: 100000 }).financial.paybackAtPrice, null);
});

test("the quick check and the independent check give one offer the same answer: same classes, same value range, same payback", () => {
  const premier = registerFor({ market: "MD", operator: "premier", date: DAY });
  for (const kind of ["residential", "business", "farm", "commercial"]) for (const savings of [14000, 20000, 24900, 27000, 33000, 60000]) for (const price of [60000, 95000, 200000]) {
    const quick = checkQuote({ today: DAY, market: "MD", currency: "MDL", kw: 6.6, sun: FLAT_SUN, stated: {}, kind, claimedKwh: 8300, kwhYear: 7000, claimedSavingsLocal: savings, priceLocal: price }).financial;
    const offer = goodOffer((o) => { o.lines = o.lines.filter((l) => l.category !== "battery"); o.stated.batteryKwhNominal = F(null); o.stated.priceTotal = F(price); o.claims.annualKwh = F(8300); o.claims.annualSavings = F(savings); o.claims.paybackYears = F(null); });
    const recs = Object.fromEntries(assessFinancial(ctxOf(offer, { sun: FLAT_SUN, register: premier, site: { kind } })).map((r) => [r.id, r]));
    const claim = recs["fin.claim"], pay = recs["fin.payback"].result;
    const where = `${kind}, saving ${savings}, price ${price}`;
    assert.deepEqual(quick.valueRange, claim.result.valueRange, where);
    assert.equal({ within: "claim_within", below: "claim_below_scenarios", above: "claim_above_scenarios", ceiling: "claim_above_scenarios" }[quick.class], claim.code, where);
    // the supplier is known to the independent check and not to the quick one, which then takes the dearest: it can only be the less strict
    if (quick.class === "ceiling") assert.ok(recs["fin.ceiling"], where);
    assert.deepEqual(quick.paybackAtPrice, { pess: pay.years.worst, expc: pay.years.central, opti: pay.years.best }, where);
    assert.equal(quick.claimedPaybackYears, pay.claimedYears, where);
    assert.equal(quick.basis.calc, recs["fin.value"].result.calc, "the same version of the calculation");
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
  assert.equal(check({ claimedKwh: 9000, kwhYear: 7000 }).dimensions.energy.verdict, "orange", "size fine, claim far above: a request, not a red verdict");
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
  const ro = checkQuote({ market: "RO", currency: "RON", kw: 6, sun, stated: {}, claimedKwh: 7500, claimedSavingsLocal: 7800 });   // its money is not covered, its tariff reference is shown
  assert.equal(ro.financial.retailPerKwh, 1.26);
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
  assert.equal(parseQuoteInput({ address: "x", kw: 5 }).value.kind, "residential", "no kind is a home");
  assert.equal(parseQuoteInput({ address: "x", kw: 5, kind: "business" }).value.kind, "business");
  assert.deepEqual(parseQuoteInput({ address: "x", kw: 5, kind: "castle" }).errors, { kind: "range" });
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
            const r = check({ market, currency: market === "RO" ? "RON" : "MDL", claimedKwh, kwhYear, claimedSavingsLocal, priceLocal, stated, kind: ["residential", "business", "farm", "commercial"][(claimedKwh || 0) % 4] });
            assert.ok(r.financial.checks.every((c) => c.verdict !== "red"), "no red verdict about money while the rules are unverified");
            assert.ok(r.production.verdict !== "red", "nor about the production band");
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
