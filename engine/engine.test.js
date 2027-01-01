/**
 * Engine test suite. Reference values are computed BY HAND in the comments,
 * not by running the engine — so a regression in the engine cannot silently
 * update its own expectations.
 *
 * Run: node --test engine/
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  simulate, quote, effectiveConsumption,
  defaultEngineSettings, legacyEngineSettings, formatMoney, FX, amortizedMonthlyPayment,
} from "./engine.js";

const E = defaultEngineSettings();
// the first method (offers sent before 2026-12-28): its hand calculations below must keep holding, those offers still use it
const E1 = legacyEngineSettings();
// an offer frozen between 2026-12-28 and the Romanian rules of January 2027: today's method, the old 1:1 credit
const E_RO_OLD = { ...E, roRule: 1 };

const BASE = {
  kw: 6, price: 0.21, cons: 5000,
  batt: false, useMonthly: false,
  afmSubsidy: false, market: "RO",
};

/* ------------------------------------------------------------------ *
 * Wind formula — exact spec numbers
 * ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ *
 * Base solar case — every intermediate verified by hand:
 *   cost   = 6 * 1050 = 6300
 *   solar0 = 6 * 1100 * 1.0 = 6600
 *   baseSelf = min(.85, max(.2, (5000/6600)*.55)) = 0.416666…
 *   year1: selfK = 6600*0.41666 = 2750, expK = 3850
 *          imports = 5000-2750 = 2250 → credited 2250, residual 1600
 *          val = 2750*.21 + 2250*.21 + 1600*.036 = 577.5+472.5+57.6 = 1107.6
 *          opex = 6300*0.005 = 31.5 → net year1 = 1076.1
 * ------------------------------------------------------------------ */
test("base case: cost, production, year-1 savings match hand calculation", () => {
  const r = simulate(BASE, E1, "expc");
  assert.equal(r.cost, 6300);
  assert.equal(r.prod0, 6600);
  assert.ok(Math.abs(r.year1 - 1076.1) < 0.05, `year1=${r.year1}`);
  assert.ok(Math.abs(r.self - 5000 / 6600 * 0.55) < 1e-9);
});

test("base case: payback lands between 5 and 6 years (savings grow with 3% inflation)", () => {
  const r = simulate(BASE, E_RO_OLD, "expc");
  assert.ok(r.payback > 5 && r.payback < 6, `payback=${r.payback}`);
});

test("bands are ordered: pessimistic ≥ expected ≥ optimistic payback", () => {
  const q = quote(BASE, E);
  assert.ok(q.p.payback >= q.e.payback);
  assert.ok(q.e.payback >= q.o.payback);
});

test("rows length equals horizon and is cumulative-increasing after year 1", () => {
  const r = simulate(BASE, E, "expc");
  assert.equal(r.rows.length, E.horizon);
  for (let i = 1; i < r.rows.length; i++) assert.ok(r.rows[i] > r.rows[i - 1]);
});

/* ------------------------------------------------------------------ *
 * Battery
 * ------------------------------------------------------------------ */
test("battery: default 10 kWh adds capacity × €/kWh to cost, and lifts self-consumption", () => {
  const noB = simulate({ ...BASE, batt: false }, E, "expc");
  const r = simulate({ ...BASE, batt: true }, E, "expc"); // defaults to 10 kWh
  assert.equal(r.cost, 6300 + 10 * E.batteryCostPerKwh);
  assert.ok(r.self > noB.self, "battery must raise self-consumption");
});

/* ------------------------------------------------------------------ *
 * Wind hybrid: cost = 6300 + 3*2500 = 13800; prod0 = 6600 + 3153.6
 * ------------------------------------------------------------------ */
/* ------------------------------------------------------------------ *
 * Markets: MD net-billing must value exports far lower than RO 1:1.
 * ------------------------------------------------------------------ */
test("markets: year-1 savings under RO's old 1:1 > MD net-billing for identical system", () => {
  // At the same price, RO's old 1:1 net metering credited exports at retail while
  // MD's net billing pays the low feed rate — so RO must save more.
  const ro = simulate({ ...BASE, market: "RO" }, E_RO_OLD, "expc").year1;
  const md = simulate({ ...BASE, market: "MD" }, E, "expc").year1;
  assert.ok(ro > md, `RO ${ro} vs MD ${md}`);
});

test("markets: RO's old 1:1 credit is capped at what the household imports", () => {
  // Oversized system: 15kW → solar0 = 16500, selfK small share, exports huge.
  // Credit cannot exceed imports (cons - selfK), rest paid at 0.036.
  const r = simulate({ ...BASE, kw: 15 }, E_RO_OLD, "expc");
  // Hand: solar0=16500, baseSelf=max(.2, (5000/16500)*.55)=0.2 (floor)
  // selfK=3300, expK=13200, imports=1700, credited=1700, residual=11500
  // val = 3300*.21 + 1700*.21 + 11500*.036 = 693+357+414 = 1464
  // opex = 15750*.005 = 78.75 → year1 = 1385.25
  assert.ok(Math.abs(r.year1 - 1385.25) < 0.05, `year1=${r.year1}`);
});

test("MD differentiated tariff: self-consumption values at the day rate, not the flat price", () => {
  const flat = simulate({ ...BASE, market: "MD", price: 0.18 }, E1, "expc");
  const diff = simulate({ ...BASE, market: "MD", price: 0.18, tariffMode: "differentiated" }, E1, "expc");
  const dayRateEur = E1.mdDayRateMdl / FX.MDL; // 3.75/19.8 ≈ 0.189394, above the 0.18 flat price here
  assert.ok(dayRateEur > 0.18);
  assert.ok(diff.year1 > flat.year1, `diff ${diff.year1} should exceed flat ${flat.year1}`);
  // Hand check: solar0=6600, selfK=2750, expK=3850 (same as the feedOverride block below)
  const expectedYear1 = (2750 * dayRateEur + 3850 * 0.127) - 6300 * 0.005;
  assert.ok(Math.abs(diff.year1 - expectedYear1) < 0.01, `year1=${diff.year1} expected=${expectedYear1}`);
});

test("MD differentiated tariff is a no-op outside MD", () => {
  const flatRo = simulate({ ...BASE, market: "RO" }, E, "expc").year1;
  const diffRo = simulate({ ...BASE, market: "RO", tariffMode: "differentiated" }, E, "expc").year1;
  assert.equal(flatRo, diffRo);
});

/* ------------------------------------------------------------------ *
 * feedOverride — pricing exports at a contracted rate.
 * MD, 6 kW, cons 5000, expc:
 *   solar0 = 6 * 1100 = 6600; selfRatio = (5000/6600)*.55 = 0.4166666…
 *   selfK  = 2750; expK = 3850; opex = 6300 * .005 = 31.5
 * ------------------------------------------------------------------ */
test("feedOverride prices exports at a contracted rate, not the market default", () => {
  // default MD feed .127 → 2750*.21 + 3850*.127 − 31.5 = 577.5 + 488.95 − 31.5
  const def = simulate({ ...BASE, market: "MD" }, E1, "expc");
  assert.ok(Math.abs(def.year1 - 1034.95) < 0.05, `default=${def.year1}`);
  // override .05      → 2750*.21 + 3850*.05  − 31.5 = 577.5 + 192.50 − 31.5
  const low = simulate({ ...BASE, market: "MD", feedOverride: 0.05 }, E1, "expc");
  assert.ok(Math.abs(low.year1 - 738.50) < 0.05, `override=${low.year1}`);
});

test("feedOverride ignores junk and falls back to the market feed", () => {
  const base = simulate({ ...BASE, market: "MD" }, E, "expc").year1;
  for (const junk of [0, -0.1, null, undefined, "", NaN, "abc", {}]) {
    const r = simulate({ ...BASE, market: "MD", feedOverride: junk }, E, "expc").year1;
    assert.equal(r, base, `feedOverride=${String(junk)} changed year1`);
  }
});

/* ------------------------------------------------------------------ *
 * AFM subsidy
 * ------------------------------------------------------------------ */
test("defaults: quoteValidityDays is 30", () => {
  assert.equal(defaultEngineSettings().quoteValidityDays, 30);
});

test("subsidy: reduces cost by subsidyAmountRon/4.97", () => {
  const r = simulate({ ...BASE, afmSubsidy: true }, E, "expc");
  const expected = 6300 - 20000 / FX.RON; // 6300 - 4024.14 = 2275.86
  assert.ok(Math.abs(r.cost - expected) < 0.01, `cost=${r.cost}`);
});

test("subsidy: caps cost at 0 and payback is immediate", () => {
  const r = simulate(
    { ...BASE, kw: 2, afmSubsidy: true },
    { ...E, subsidyAmountRon: 100000 },
    "expc"
  );
  assert.equal(r.cost, 0);
  assert.equal(r.payback, 0);
  assert.equal(r.immediate, true);
});

/* ------------------------------------------------------------------ *
 * Monthly profiling
 * ------------------------------------------------------------------ */
test("monthly: effectiveConsumption sums the 12 values, overriding cons", () => {
  const p = { ...BASE, useMonthly: true, consMonthly: Array(12).fill(400) };
  assert.equal(effectiveConsumption(p), 4800);
});

test("monthly: flat profile ≈ annual formula; winter-heavy profile lowers self-consumption", () => {
  const flat = simulate({ ...BASE, useMonthly: true, consMonthly: Array(12).fill(5000 / 12) }, E, "expc");
  // Heavy winter use (heating) when solar is weak → less self-consumed
  const winter = simulate({
    ...BASE, useMonthly: true,
    consMonthly: [900, 800, 500, 300, 150, 100, 100, 150, 300, 500, 800, 900], // 5500 total, winter-skewed
  }, E, "expc");
  assert.ok(winter.self < flat.self, `winter ${winter.self} vs flat ${flat.self}`);
});

/* ------------------------------------------------------------------ *
 * PVGIS override
 * ------------------------------------------------------------------ */
test("yieldOverride replaces baseYield exactly", () => {
  const r = simulate({ ...BASE, yieldOverride: 1287 }, E, "expc");
  assert.equal(r.prod0, 6 * 1287);
});

/* ------------------------------------------------------------------ *
 * Currency display
 * ------------------------------------------------------------------ */
test("formatMoney: EUR / RON / MDL per spec rates", () => {
  assert.equal(formatMoney(1000, "EUR"), "\u20AC1,000");
  assert.equal(formatMoney(1000, "RON"), "lei " + (4970).toLocaleString("ro-RO"));
  assert.equal(formatMoney(1000, "MDL"), "lei " + (19800).toLocaleString("ro-MD"));
});

/* ------------------------------------------------------------------ *
 * Determinism: same inputs → identical outputs (no hidden state)
 * ------------------------------------------------------------------ */
test("engine is pure: repeated calls give identical results", () => {
  const a = JSON.stringify(simulate(BASE, E, "expc"));
  const b = JSON.stringify(simulate(BASE, E, "expc"));
  assert.equal(a, b);
});

/* ------------------------------------------------------------------ *
 * Launch-audit regression tests (2026-07-25). Each locks in a fix.
 * ------------------------------------------------------------------ */

test("self-consumption never exceeds consumption (oversized system)", () => {
  // 20 kW on a 1000 kWh/yr client: solar0 = 20*1100 = 22000. Uncapped selfRatio
  // would credit 0.20*22000 = 4400 kWh at retail; must be capped at 1000.
  const r = simulate({ ...BASE, kw: 20, cons: 1000 }, E, "expc");
  const selfK = r.solar0 * r.self;
  assert.ok(selfK <= 1000 + 1e-9, `selfK ${selfK} must not exceed cons 1000`);
});

test("both paths agree exactly when consumption is the binding cap", () => {
  // Deliberately oversized (22 MWh produced against 1.2 MWh used): both paths are
  // clamped to consumption, so this proves the CAP agrees — not the formulas.
  // The formulas themselves are compared in the next test.
  const p = { ...BASE, kw: 20, cons: 1200 };
  const annual = simulate(p, E, "expc");
  const monthly = simulate({ ...p, useMonthly: true, consMonthly: Array(12).fill(100) }, E, "expc");
  assert.ok(Math.abs(annual.self - monthly.self) < 1e-9,
    `annual self ${annual.self} vs monthly ${monthly.self}`);
});

test("first method, KNOWN GAP (closed by method 2): on a normal system a flat monthly profile ≠ the annual formula", () => {
  // Documents real current behaviour rather than hiding it. The annual path takes
  // min(0.85, max(0.2, cons/prod * 0.55)) once; the monthly path applies that same
  // clamped expression twelve times against a seasonal production curve. Because
  // the expression is non-linear, the twelve monthly answers do not average back to
  // the annual one (Jensen), so switching the monthly toggle ON with a perfectly
  // flat profile shifts the numbers by a few percent.
  //
  // The monthly path is the more physically honest of the two (summer surplus
  // genuinely cannot be self-consumed), so it reads LOWER. Unifying on it would
  // move every existing quote, which is why it is recorded here rather than
  // silently changed.
  //
  // MD (net billing) on purpose: only there does the self-consumption ratio carry
  // money. Under RO's 1:1 netting a self-consumed and an exported kWh are worth
  // the same, so the same divergence in `self` produces no divergence in savings.
  const MD = { ...BASE, market: "MD", price: 0.18 };
  const flat = simulate({ ...MD, cons: 6000 }, E1, "expc");
  const even = simulate({ ...MD, cons: 6000, useMonthly: true, consMonthly: Array(12).fill(500) }, E1, "expc");
  const gap = Math.abs(flat.year1 - even.year1) / flat.year1;
  assert.ok(even.year1 < flat.year1, "the monthly path should be the more conservative one");
  assert.ok(gap > 0.005 && gap < 0.05,
    `expected a small known divergence, got ${(gap * 100).toFixed(2)}% (flat €${flat.year1.toFixed(0)} vs monthly €${even.year1.toFixed(0)})`);
});

test("zero consumption yields zero self-consumption (no phantom savings)", () => {
  const r = simulate({ ...BASE, cons: 0 }, E, "expc");
  assert.equal(r.self, 0);
});

test("O&M inflates at the band rate (payback longer than a flat-O&M rebuild)", () => {
  // With infl=3%, inflated O&M costs more over time than flat O&M, so cumulative
  // savings are lower and payback strictly later than the old flat-O&M behaviour.
  const r = simulate(BASE, E, "expc");
  const b = E.bands.expc;
  const opex0 = BASE.kw * E.costPerKw * (E.opexPct / 100);
  // rebuild total with FLAT opex; its payback must be earlier (smaller) than r.payback
  let cum = -r.cost, flatPayback = null;
  for (let y = 1; y <= E.horizon; y++) {
    const prod = r.solar0 * Math.pow(1 - b.degr / 100, y - 1);
    const priceY = BASE.price * Math.pow(1 + b.infl / 100, y - 1);
    const selfK = Math.min(prod * (r.self), BASE.cons);
    const expK = prod - selfK;
    const imports = Math.max(0, BASE.cons - selfK);
    const credited = Math.min(expK, imports);
    const val = selfK * priceY + credited * priceY + (expK - credited) * 0.036;
    const prev = cum; cum += val - opex0;
    if (flatPayback === null && cum >= 0) flatPayback = (y - 1) + (0 - prev) / (cum - prev);
  }
  assert.ok(r.payback > flatPayback, `inflated payback ${r.payback} should exceed flat ${flatPayback}`);
});

test("garbage inputs never leak NaN into the result", () => {
  const cases = [
    { ...BASE, kw: NaN },
    { ...BASE, price: undefined },
    { ...BASE, cons: null },
    { ...BASE, kw: -5 },
    { ...BASE, price: -0.2 },
    { ...BASE, market: "XX" },
  ];
  for (const p of cases) {
    const r = simulate(p, E, "expc");
    for (const k of ["cost", "year1", "self", "solar0"]) {
      assert.ok(Number.isFinite(r[k]), `${k} is ${r[k]} for input ${JSON.stringify(p.kw ?? p.price ?? p.cons)}`);
    }
    // payback and roi are deliberately nullable: no break-even inside the horizon,
    // and no outlay to earn a return on. Anything else must be a finite number.
    if (r.payback !== null) assert.ok(Number.isFinite(r.payback));
    if (r.roi !== null) assert.ok(Number.isFinite(r.roi), `roi is ${r.roi}`);
  }
});

test("roi is null (not a 999 sentinel) when a grant covers the whole system", () => {
  const r = simulate({ ...BASE, kw: 1, market: "RO", afmSubsidy: true }, E, "expc");
  assert.equal(r.cost, 0);
  assert.equal(r.roi, null);        // 999 used to render as a literal "ROI 999%"
  assert.equal(r.payback, 0);
  assert.equal(r.immediate, true);
});

test("negative system size is clamped to zero, not treated as a discount", () => {
  const r = simulate({ ...BASE, kw: -6 }, E, "expc");
  assert.equal(r.cost, 0);           // no negative cost
  assert.equal(r.solar0, 0);         // no negative production
});

test("battery: cost and self-consumption scale with capacity, then payback worsens when oversized", () => {
  const P = (kwh) => ({ ...BASE, market: "MD", price: 0.14, batt: kwh > 0, battKwh: kwh });
  const b0 = simulate(P(0), E, "expc");
  const b5 = simulate(P(5), E, "expc");
  const b10 = simulate(P(10), E, "expc");
  const b20 = simulate(P(20), E, "expc");
  // cost scales linearly with kWh (€/kWh)
  assert.ok(b5.cost < b10.cost && b10.cost < b20.cost, "battery cost must scale with kWh");
  assert.equal(Math.round(b10.cost - b0.cost), 10 * E.batteryCostPerKwh);
  // self-consumption rises with capacity but saturates (can't shift more than evening use)
  assert.ok(b5.self < b10.self, "more capacity → more self-consumption (until saturated)");
  assert.ok(Math.abs(b20.self - b10.self) < 0.03, "self-consumption saturates past evening usage");
  // an oversized battery adds cost with no extra benefit → strictly worse payback
  assert.ok(b20.payback > b10.payback, "oversized battery must lengthen payback");
});

test("battery: legacy batt=true with no capacity falls back to 10 kWh", () => {
  const legacy = simulate({ ...BASE, batt: true }, E, "expc");
  const explicit = simulate({ ...BASE, batt: true, battKwh: 10 }, E, "expc");
  assert.equal(legacy.cost, explicit.cost);
  assert.ok(Math.abs(legacy.self - explicit.self) < 1e-9);
});

test("costOverride: a BOM total replaces the kW x rate estimate", () => {
  const base = simulate({ ...BASE }, E, "expc");
  const over = simulate({ ...BASE, costOverride: 9999 }, E, "expc");
  assert.equal(over.cost, 9999);                                // override wins
  assert.notEqual(base.cost, 9999);
  // zero / missing override falls back to the estimate (backward compatible)
  assert.equal(simulate({ ...BASE, costOverride: 0 }, E, "expc").cost,
               simulate({ ...BASE }, E, "expc").cost);
});

test("costOverride + battery: the BOM only covers the battery if it prices one", () => {
  // A BOM that DOES contain a battery line already includes its cost.
  const priced = simulate({ ...BASE, batt: true, battKwh: 10, costOverride: 9999, bomHasBattery: true }, E, "expc");
  assert.equal(priced.cost, 9999);

  // A BOM of panels + inverter with the battery toggle ON must still be charged
  // for the battery. Otherwise the client is quoted the battery's extra
  // self-consumption for free and the payback comes out years too short.
  const unpriced = simulate({ ...BASE, batt: true, battKwh: 10, costOverride: 9999 }, E, "expc");
  assert.equal(unpriced.cost, 9999 + 10 * E.batteryCostPerKwh);
  assert.ok(unpriced.payback > priced.payback,
    `unpaid-for battery must not shorten payback (${unpriced.payback} vs ${priced.payback})`);

  // Both see the same energy benefit — only the cost differs.
  assert.ok(Math.abs(unpriced.self - priced.self) < 1e-9);

  // No battery at all: the flag is irrelevant.
  assert.equal(simulate({ ...BASE, costOverride: 9999 }, E, "expc").cost,
               simulate({ ...BASE, costOverride: 9999, bomHasBattery: true }, E, "expc").cost);
});

/* ------------------------------------------------------------------ *
 * amortizedMonthlyPayment — the standard formula, checked against a
 * well-known textbook example ($10,000 at 6% APR over 5 years = $193.33/mo),
 * not against the function's own output.
 * ------------------------------------------------------------------ */
test("amortizedMonthlyPayment matches the standard textbook example", () => {
  const m = amortizedMonthlyPayment(10000, 6, 5);
  assert.ok(Math.abs(m - 193.33) < 0.05, `expected ~193.33, got ${m}`);
});

test("amortizedMonthlyPayment at 0% is a plain division, not a div-by-zero", () => {
  assert.equal(amortizedMonthlyPayment(1200, 0, 1), 100);
});

test("amortizedMonthlyPayment returns 0 for a non-positive principal or term", () => {
  assert.equal(amortizedMonthlyPayment(0, 9, 10), 0);
  assert.equal(amortizedMonthlyPayment(-500, 9, 10), 0);
  assert.equal(amortizedMonthlyPayment(10000, 9, 0), 0);
  assert.equal(amortizedMonthlyPayment(10000, 9, -3), 0);
});

test("amortizedMonthlyPayment rises with a higher rate or a shorter term", () => {
  const base = amortizedMonthlyPayment(10000, 9, 10);
  assert.ok(amortizedMonthlyPayment(10000, 15, 10) > base, "a higher rate must cost more per month");
  assert.ok(amortizedMonthlyPayment(10000, 9, 5) > base, "a shorter term must cost more per month");
});

test("amortizedMonthlyPayment never returns NaN or a negative figure for junk input", () => {
  for (const bad of [NaN, undefined, null, "x", -1]) {
    const m = amortizedMonthlyPayment(10000, bad, 10);
    assert.ok(Number.isFinite(m) && m >= 0, `rate=${bad} produced ${m}`);
  }
});

/* ---------------- Ukraine: green tariff with monthly netting ---------------- */
// A flat year so the arithmetic stays checkable by hand: 5 kW × 1,200 kWh/kWp
// = 6,000 kWh, 500 a month; consumption 3,600 kWh, 300 a month; no O&M.
// Tariffs: retail €0.08, green tariff 6 UAH at 50 UAH/EUR = €0.12,
// after 2030 2.5 UAH = €0.05.
const UA_E = { ...defaultEngineSettings(), opexPct: 0, uaFitUah: 6, uaFeedAfterUah: 2.5, fx: { UAH: 50 } };
const UA = {
  kw: 5, price: 0.08, cons: 3600, batt: false, useMonthly: false, afmSubsidy: false,
  market: "UA", yieldOverride: 1200, monthlyYieldShape: Array(12).fill(1 / 12),
};

test("UA: each month's production first cancels consumption, the rest earns the green tariff", () => {
  // Every month: 300 kWh offset at retail (€24) + 200 kWh surplus at €0.12 (€24)
  // = €48; × 12 = €576. Year 1 has no degradation or inflation yet.
  const r = simulate({ ...UA, startYear: 2026 }, UA_E, "expc");
  assert.ok(Math.abs(r.year1 - 576) < 1e-6, `year1 ${r.year1}`);
});

test("UA: a battery adds no saving while the green tariff runs", () => {
  // Netting is monthly, so moving a kWh from noon to evening changes nothing.
  const a = simulate({ ...UA, startYear: 2026 }, UA_E, "expc");
  const b = simulate({ ...UA, startYear: 2026, batt: true, battKwh: 10 }, UA_E, "expc");
  assert.ok(Math.abs(a.year1 - b.year1) < 1e-6);
  assert.ok(b.cost > a.cost, "the battery still costs money");
});

test("UA: after 2030 the surplus is valued at the market price, not the green tariff", () => {
  // Starting in 2031: no green-tariff share. Self-consumption follows the
  // engine's own propensity model, so check against the two bounds instead:
  // below the green-tariff year, above a year where everything sells at €0.05.
  const fit = simulate({ ...UA, startYear: 2026 }, UA_E, "expc").year1;
  const after = simulate({ ...UA, startYear: 2031 }, UA_E, "expc").year1;
  assert.ok(after < fit, `after ${after} vs fit ${fit}`);
  assert.ok(after > 6000 * 0.05, "self-consumed kWh are still worth retail");
});

test("UA: a year that straddles 1 January 2030 is split by the share inside the tariff", () => {
  // Start mid-2029: year 1 is half green tariff, half after.
  const full = simulate({ ...UA, startYear: 2026 }, UA_E, "expc").year1;
  const none = simulate({ ...UA, startYear: 2031 }, UA_E, "expc").year1;
  const half = simulate({ ...UA, startYear: 2029.5 }, UA_E, "expc").year1;
  assert.ok(Math.abs(half - (full + none) / 2) < 1e-6, `half ${half}`);
});

test("UA: above 30 kW there is no green tariff, even before 2030", () => {
  // A 40 kW plant built in 2026 is valued exactly like a plant built after the
  // tariff ended: per kW, the same as a small system starting in 2031.
  const big = { ...UA, kw: 40, cons: 3600 * 8 };
  const early = simulate({ ...big, startYear: 2026 }, UA_E, "expc").year1;
  const late = simulate({ ...big, startYear: 2031 }, UA_E, "expc").year1;
  assert.ok(Math.abs(early - late) < 1e-6, `early ${early} late ${late}`);
  // and 30 kW exactly still earns it
  const edge = { ...UA, kw: 30, cons: 3600 * 6 };
  assert.ok(simulate({ ...edge, startYear: 2026 }, UA_E, "expc").year1 > simulate({ ...edge, startYear: 2031 }, UA_E, "expc").year1);
});

test("UA: the tariffs convert at the frozen NBU rate", () => {
  // Same UAH tariffs at 60 UAH/EUR are worth less in EUR: surplus €0.10.
  // Month: €24 + 200 × €0.10 = €44; × 12 = €528.
  const r = simulate({ ...UA, startYear: 2026 }, { ...UA_E, fx: { UAH: 60 } }, "expc");
  assert.ok(Math.abs(r.year1 - 528) < 1e-6, `year1 ${r.year1}`);
});

test("UA: formatMoney shows hryvnia", () => {
  assert.equal(formatMoney(100, "UAH").replace(/\s/g, " "), "5 100 грн");
});

// The value split the proposal shows (simulate().parts) is read off the same loop: bill reduction plus export
// payments less upkeep is the first year's saving, and over the horizon it is the final cash position plus the cost.
test("parts: the value split adds back up to the engine's own figures, in every market", () => {
  for (const market of ["MD", "RO", "UA"]) {
    for (const extra of [{}, { batt: true, battKwh: 10 }, { tariffMode: "differentiated" }]) {
      const p = { ...BASE, market, ...extra };
      const Em = market === "UA" ? UA_E : E;
      const r = simulate(p, Em, "expc");
      const y1 = r.parts.year1, tot = r.parts.total;
      assert.ok(Math.abs(y1.bill + y1.export - y1.opex - r.year1) < 1e-6, `${market} year 1`);
      assert.ok(Math.abs(tot.bill + tot.export - tot.opex - r.cost - r.rows[r.rows.length - 1]) < 1e-6, `${market} horizon`);
      assert.ok(y1.bill >= 0 && y1.export >= -1e-9 && y1.opex >= 0, `${market} signs`);
    }
  }
});
