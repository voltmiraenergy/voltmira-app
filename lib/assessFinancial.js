// lib/assessFinancial.js — what the system would be worth, as RANGES under stated assumptions, and whether the proposal's money claims fit.
//
// Everything here is a thin layer over ONE calculation, engine/economics.js (the same one Discover and the homepage quick check use, so the
// same inputs give the same figures in all three). In order (docs/engineering/methods.md):
//   fin.register   which tariff rule is used, and that how a surplus is credited is UNVERIFIED (lib/tariffRegister.js)
//   fin.flows      production, direct use, battery, import and export by scenario: energy first, then money
//   fin.value      what those flows are worth in a year, per scenario, with the purchases avoided kept apart from the money for the surplus
//   fin.payback    years to pay back the offer's own price, as a range across scenarios, its parts apart, and how it moves with each assumption:
//                  the electricity price, the share used at home (on the scenario path; measured hours replace it), the surplus price; the
//                  gross saving (purchases avoided plus the money for the surplus) apart from the net benefit (less upkeep, less the price)
//   fin.claim      the proposal's promised saving against the VALUE the model gives for the production it promises (never turned into a share)
//   fin.ceiling    only when the saving exceeds what the whole production could be worth at the highest retail price in play
//   fin.stated_*   the proposal's own tariff and self-consumption figures
//   fin.battery    what the battery adds in energy and money, with its losses, against what it costs; the whole offer's payback with and
//                  without it; its power, and whether the model could hold the battery to it
//
// WHAT A VERDICT MAY REST ON. Direct-use shares are illustrative scenarios (they differ by kind of property and are replaced by measured
// hourly use when there is any); how a surplus is credited and what the retail rates include are unverified. So nothing here is a red
// verdict ("problem") unless the rules it rests on are verified (moneyOutcome): today the strongest finding about money is a request for
// clarification. Nothing is a single precise figure: values are rounded, a payback is a range to the half year, null (not within 25 years)
// when it is not reached, and the central case is a labelled scenario.
import { record, input, note, missing, effectiveGrade } from "@voltmira/engine/evidence";
import { economics, sensitivities, compareSaving, comparePayback, moneyOutcome, scenarioSet, roundMoney, roundValue, roundYears, weightedPrice, SITE_KINDS } from "@voltmira/engine/economics";
import { monthlyProduction, valueOf, ROUND_TRIP, HORIZON } from "@voltmira/engine/flows";
import { defaultEngineSettings } from "@voltmira/engine";
import { convertFromMdl } from "./tariffRegister.js";
import { moneyPrices } from "./economicsPrices.js";
import { clipLossPct } from "./clipping.js";
import { round, pvgisSource, field, fv } from "./assessCommon.js";
import { checkLineMath } from "./offerModel.js";

const OPEX_PCT = defaultEngineSettings().opexPct;
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const sum = (a) => a.reduce((x, y) => x + y, 0);
const ZERO_PRICES = { retailDirect: 0, retailBattery: 0, exportMonthly: Array(12).fill(0) };
const SCENARIOS = ["worst", "central", "best"];
/** The sensitivity tables: the retail price as a share of today's, and the share of each month's use that falls while the panels produce. */
export const SENSITIVITY = { priceFactors: [0.8, 1, 1.2, 1.5], directShares: [0.2, 0.3, 0.4, 0.5, 0.6] };

/** Everything the money records share, built once. Null parts mean "not computable", and each record says why. */
function model(ctx) {
  const { sys, sun, use, register, site } = ctx;
  const kwp = sys.dc.value;
  const cur = sys.currency;
  const fx = cur === "MDL" ? 1 : cur ? convertFromMdl(1, cur) : null;
  const kind = SITE_KINDS.includes(site.kind) ? site.kind : "residential";
  const m = { cur, fx, kwp, kind, profile: site.profile || null, ready: false, hourly: false, use: null, useKwh: null };
  // the year's use: hourly (measured), twelve months, or one figure
  if (use.hourly && sun && sun.pvHourlyPerKwp) { m.hourly = true; m.use = { hourly: use.hourly, pvHourlyPerKwp: sun.pvHourlyPerKwp }; m.useKwh = sum(use.hourly); }
  else if (use.monthly) { m.use = { monthly: use.monthly }; m.useKwh = sum(use.monthly); }
  else if (use.kwhYear != null) { m.use = { kwhYear: use.kwhYear }; m.useKwh = use.kwhYear; }
  if (!(m.useKwh > 0)) { m.use = null; m.useKwh = null; }
  const usable = sys.battery.present && sys.battery.usableKwh > 0 ? sys.battery.usableKwh : 0;
  m.battery = usable > 0 ? { usableKwh: usable, roundTrip: ctx.assumptions.roundTrip ?? ROUND_TRIP, ...(sys.battery.powerKw ? { powerKw: sys.battery.powerKw } : {}) } : null;
  m.ready = !!(sun && kwp != null && m.use);
  // prices in the offer's currency, from the supplier's register entry (a person's own price per kWh replaces its retail rates)
  m.prices = register && fx ? moneyPrices({ register, currency: cur, ownRetail: use.retailPerKwh, kind, vatRatePct: sys.vat && sys.vat.ratePct, date: ctx.today }) : null;
  m.clipLossPct = ctx.clipping && sys.ac.value && kwp ? (clipLossPct(ctx.clipping, sys.ac.value / kwp) || { pct: 0 }).pct : 0;
  m.price = sys.price.value != null && sys.price.value > 0 ? sys.price.value : null;
  m.linesFactor = linesFactor(sys, m.price);
  const args =(over = {}) => ({ kwp, yieldPerKwp: sun.yieldPerKwp, shape: sun.monthlyShape, use: m.use, kind, profile: m.profile, battery: m.battery, prices: m.prices ? m.prices.base : ZERO_PRICES, clipLossPct: m.clipLossPct, ...over });
  m.args = args;
  m.econ = m.ready ? economics(args({ capex: m.prices ? m.price : null, opexPct: OPEX_PCT })) : null;
  m.sc = scenarioSet({ kind, profile: m.profile, measured: m.hourly });
  return m;
}

/**
 * What a line total weighs in the offer's price: 1 when the lines add up to the price, 1 + VAT when they add up to it once VAT is
 * added (the lines before VAT, the price after, as doc.arith.total reads it, with the same 0.5 % tolerance), null when they do not
 * add up to it, so a share of the price, such as the battery's, cannot be read from its lines.
 */
export function linesFactor(sys, price) {
  const lines = sys.price.linesValue;
  if (price == null || !(lines > 0)) return null;
  const near = (a, b) => Math.abs(a - b) <= 0.005 * Math.max(Math.abs(b), 1e-9);
  if (near(lines, price)) return 1;
  const vat = sys.vat && sys.vat.ratePct != null ? sys.vat.ratePct / 100 : null;
  return vat != null && near(lines * (1 + vat), price) ? 1 + vat : null;
}

/**
 * The battery's lines on the price's basis: their totals x linesFactor, or as printed when the lines do not add up to the price. A battery
 * line whose own arithmetic does not hold (quantity x unit price is not its total, doc.arith.lines) has no price to use: none is used.
 */
function batteryCostOf(sys, m) {
  const costs = sys.battery.lines.map((l) => fv(l.lineTotal));
  if (!sys.battery.lines.length || !costs.every((c) => c != null)) return { cost: null, onPriceBasis: false, printed: null, factor: null, lineOff: false };
  const printed = sum(costs);
  if (sys.battery.lines.some((l) => checkLineMath(l, 0.01).status === "inconsistent")) return { cost: null, onPriceBasis: false, printed, factor: null, lineOff: true };
  return m.linesFactor != null ? { cost: printed * m.linesFactor, onPriceBasis: true, printed, factor: m.linesFactor } : { cost: printed, onPriceBasis: false, printed, factor: null };
}

/** The three illustrative direct-use shares, as inputs to a finding (graded as the assumptions they are; part of the method, `basis: "method"`). */
const shareInputs = (m) => (m.hourly ? [] : [
  input("direct share, pessimistic", m.sc.worst.directShare, "", "assumption", { basis: "method" }),
  input("direct share, central", m.sc.central.directShare, "", "assumption", { basis: "method" }),
  input("direct share, optimistic", m.sc.best.directShare, "", "assumption", { basis: "method" }),
]);

function commonAssumptions(ctx, m) {
  const a = [];
  if (m.hourly) a.push(note("as_hourly_measured"));
  else {
    a.push(note("as_direct_share", { low: m.sc.worst.directShare, mid: m.sc.central.directShare, high: m.sc.best.directShare, kind: m.kind }));
    if (!ctx.use.monthly) a.push(note("as_flat_use"));
    // a meter's hours came, but PVGIS's hours for the roof could not be had: the hours were added up into months
    if (ctx.use.hourly) a.push(note("as_hourly_no_sun"));
  }
  // the roof's tilt or direction is not known: the money runs on the roof the sun was read for, and says how much less the lowest makes
  const cases = ctx.sun && ctx.sun.range && Array.isArray(ctx.sun.range.cases) ? ctx.sun.range.cases : null;
  if (cases && cases.length && ctx.sun.yieldPerKwp > 0) {
    const low = Math.min(...cases.map((c) => c.yieldPerKwp));
    a.push(note("as_orientation_money", { angle: ctx.sun.angle, aspect: ctx.sun.aspect, lessPct: round(Math.max(0, (1 - low / ctx.sun.yieldPerKwp) * 100), 0) }));
  }
  if (ctx.use.basis === "bill") a.push(note("as_use_from_bill"));
  if (m.battery) { a.push(note("as_round_trip", { pct: round(m.battery.roundTrip * 100, 0) })); if (ctx.sys.battery.usableIsAssumed) a.push(note("as_battery_usable", { pct: 90 })); }
  return a;
}

const totalsOf = (f) => ({
  productionKwh: round(f.totals.p, 0), directKwh: round(f.totals.s, 0), batteryKwh: round(f.totals.delivered, 0), importKwh: round(f.totals.i, 0), exportKwh: round(f.totals.x, 0),
  batteryLossKwh: round(f.totals.loss, 0), selfSharePct: round(f.selfShare * 100, 0), physicalSharePct: round(f.physicalShare * 100, 0), coveragePct: round(f.coverage * 100, 0), useKwh: round(f.totals.c, 0),
});

export function assessFinancial(ctx) {
  const { sys, sun, use, register } = ctx;
  const out = [];
  const m = model(ctx);
  const marketOk = ctx.site.market === "MD";
  const verified = !!(m.prices && m.prices.rulesVerified);
  // when most of the value is the money for the surplus, the result leans on how a surplus is credited, which is not verified: say so
  const cv = m.econ ? m.econ.scenarios.central.value : null;
  const exportShare = cv && cv.total > 0 ? cv.export / cv.total : 0;
  const surplusHeavy = !verified && exportShare > 0.5;
  const flowInputs = () => [
    ...sys.dc.inputs.filter(Boolean), input("PVGIS yield for this roof", round(sun.yieldPerKwp, 0), "kWh/kWp/year", "public_data"),
    input("annual use", round(m.useKwh, 0), "kWh/year", use.grade || "user_entered", use.basis === "meter" ? { basis: "meter" } : {}), ...(m.battery ? [...sys.battery.inputs.filter(Boolean)] : []), ...shareInputs(m),
  ];

  // ---- the rule in use
  {
    const rule = { id: "fin.register", formula: "the tariff rule in force for this market and operator on the date of the check, from the in-code register" };
    if (!marketOk) {
      out.push(record({ dimension: "register", id: "fin.register", code: "reg_market_unsupported", status: "incomplete", outcome: "attention", rule, missing: [missing("market_rules", "voltmira", null)], limitations: [note("moldova_only")] }));
    } else if (!register) {
      out.push(record({ dimension: "register", id: "fin.register", code: "reg_operator_unknown", status: "incomplete", outcome: "attention", rule, missing: [missing("operator", "you", null)] }));
    } else {
      out.push(record({
        dimension: "register", id: "fin.register", code: register.verified ? "reg_verified" : "reg_unverified", status: "stated", outcome: register.verified ? "ok" : "attention",
        inputs: [input("retail rate, day", register.retail.dayPerKwh, "MDL/kWh", "public_data", { verification: register.retail.verification }), input("retail rate, night", register.retail.nightPerKwh, "MDL/kWh", "public_data", { verification: register.retail.verification }), input("prosumer buy-back, 12 months", round(mean(register.export.monthlyPerKwh.filter((v) => v != null)), 2), "MDL/kWh", "public_data", { verification: register.export.verification })],
        rule, result: { operator: register.operator, ruleId: register.ruleId, version: register.version, effectiveFrom: register.effectiveFrom, retail: register.retail, exportMonthly: register.export.monthlyPerKwh, mechanism: register.mechanism, currency: register.currency },
        sources: register.sources, limitations: [note("mechanism_unverified"), note("conditions_unverified"), note("vat_unrecorded")],
      }));
    }
  }

  const need = [];
  if (!sun) need.push(missing("site_address", "you", null));
  if (sys.dc.value == null) need.push(missing("dc_capacity", "proposal", "q_equipment"));
  if (!m.use) need.push(missing("annual_use", "you", null));

  // ---- the flows
  if (!m.ready) {
    out.push(record({ dimension: "financial", id: "fin.flows", code: "flows_incomplete", status: "incomplete", outcome: "attention", rule: { id: "fin.flows", formula: "monthly production, direct use, battery, import and export" }, missing: need, inputs: sys.dc.inputs.filter(Boolean) }));
  } else {
    const sc = m.econ.scenarios;
    out.push(record({
      dimension: "financial", id: "fin.flows", code: m.hourly ? "flows_measured" : "flows_ok", status: "estimated", outcome: "ok", inputs: flowInputs(),
      rule: { id: "fin.flows", formula: "P = S + X + charged; C = S + I + delivered; S = min(P, C x direct share) by month, or min(P, C) by hour when the use is measured hourly; the battery charges from the surplus and serves the load left, with round-trip losses reported", parameters: { kind: m.kind, directShare: m.hourly ? null : [m.sc.worst.directShare, m.sc.central.directShare, m.sc.best.directShare], horizon: HORIZON } },
      result: { scenarios: Object.fromEntries(SCENARIOS.map((k) => [k, totalsOf(sc[k].flows)])), directShares: Object.fromEntries(SCENARIOS.map((k) => [k, sc[k].directShare])), kind: m.kind, measured: m.hourly, clipLossPct: round(m.clipLossPct, 1), battery: m.battery ? { usableKwh: round(m.battery.usableKwh, 2), roundTripPct: round(m.battery.roundTrip * 100, 0) } : null, unit: "kWh/year", calc: m.econ.version },
      assumptions: commonAssumptions(ctx, m), limitations: m.hourly ? [] : [note("no_hourly_data")], sources: [pvgisSource(sun), ...(m.hourly && sun.hourlyYear ? [{ name: `PVGIS 5.2 hourly series (European Commission JRC), ${sun.hourlyYear.year}${sun.hourlyYear.db ? ", " + sun.hourlyYear.db : ""}`, url: "https://re.jrc.ec.europa.eu/pvg_tools/en/", date: "", verification: "verified" }] : [])],
    }));
  }

  // ---- the money needs prices
  const needMoney = [...need];
  if (!marketOk) needMoney.push(missing("market_rules", "voltmira", null));
  else if (!register) needMoney.push(missing("operator", "you", null));
  if (!m.fx) needMoney.push(missing("currency", "proposal", null));
  if (m.ready && !m.prices && !needMoney.some((x) => x.item === "operator" || x.item === "market_rules" || x.item === "currency")) needMoney.push(missing("prices", "voltmira", null));
  const moneyReady = m.ready && !!m.prices && !needMoney.length;
  const P = () => m.prices.base;
  const priceInputs = () => [input(P().retailIsOwn ? "your price per kWh" : "retail price avoided (register, day rate)", round(P().retailDirect, 2), `${m.cur}/kWh`, P().retailIsOwn ? "user_entered" : "public_data", P().retailIsOwn ? {} : { verification: register.retail.verification }), input("prosumer buy-back (register, by month)", round(mean(P().exportMonthly), 2), `${m.cur}/kWh`, "public_data", { verification: register.export.verification })];
  const moneyAssumptions = () => [...commonAssumptions(ctx, m), note("as_mechanism_net_billing"), ...(m.cur !== "MDL" ? [note("as_fx_static", { currency: m.cur })] : [])];
  const moneyLimitations = () => [note("mechanism_unverified"), note("conditions_unverified"), ...(surplusHeavy ? [note("export_dependent", { pct: round(exportShare * 100, 0) })] : []), ...(m.hourly ? [] : [note("no_hourly_data")]), ...(P().retailIsOwn ? [] : [note("vat_unrecorded")])];
  const money = (v) => roundMoney(v, m.cur);

  // ---- the value per year, each part on its own
  if (!moneyReady) {
    out.push(record({ dimension: "financial", id: "fin.value", code: "value_incomplete", status: "incomplete", outcome: "attention", rule: { id: "fin.value", formula: "purchases avoided + battery delivered x night rate + export x monthly buy-back" }, missing: needMoney, inputs: sys.dc.inputs.filter(Boolean) }));
  } else {
    const sc = m.econ.scenarios;
    const by = Object.fromEntries(SCENARIOS.map((k) => [k, roundValue(sc[k].value, m.cur)]));
    out.push(record({
      dimension: "financial", id: "fin.value", code: "value_ok", status: "estimated", outcome: surplusHeavy ? "attention" : "ok", inputs: [...flowInputs(), ...priceInputs()],
      rule: { id: "fin.value", formula: "value = S x retail + delivered x retail (night rate where the register has one) + sum over months of X x monthly buy-back; the purchases avoided and the money for the surplus are kept apart", parameters: {} },
      result: { scenarios: by, range: [by.worst.total, by.best.total], unit: `${m.cur}/year`, calc: m.econ.version },
      assumptions: moneyAssumptions(), limitations: moneyLimitations(), sources: [...register.sources, pvgisSource(sun)],
      questions: surplusHeavy ? [{ code: "q_fin_surplus" }] : [],
    }));
  }

  // ---- the payback range, its parts, and how it moves with each assumption
  const price = m.price;
  const claimedPayback = sys.claims.paybackYears ?? (price != null && sys.claims.annualSavings ? price / sys.claims.annualSavings : null);
  if (!moneyReady || price == null) {
    out.push(record({
      dimension: "financial", id: "fin.payback", code: "payback_incomplete", status: "incomplete", outcome: "attention", inputs: sys.price.inputs.filter(Boolean),
      rule: { id: "fin.payback", formula: "years until cumulative savings (net of upkeep) reach the offer's price, per scenario" },
      missing: [...needMoney, ...(price == null ? [missing("price", "proposal", "q_itemised")] : [])], questions: price == null ? [{ code: "q_itemised" }] : [],
    }));
  } else {
    const sc = m.econ.scenarios;
    const years = Object.fromEntries(SCENARIOS.map((k) => [k, roundYears(sc[k].payback)]));
    const bw = comparePayback({ claimed: roundYears(claimedPayback), best: years.best, worst: years.worst });
    // a battery replaced at the end of its stated warranty, at the offer's own price for it: both numbers are the document's (the
    // battery's lines on the price's basis, with VAT when the lines are before VAT and the price after)
    const warranty = fv(ctx.offer.terms.warrantyBatteryYears);
    const batteryCost = batteryCostOf(sys, m).cost;
    const replacement = m.battery && warranty != null && warranty > 0 && warranty < HORIZON && batteryCost != null ? { year: warranty, cost: batteryCost } : null;
    const sens = sensitivities(m.args({ capex: price, opexPct: OPEX_PCT, replacement }));
    // one assumption at a time, on the central case: the retail price (today's x a factor; the surplus price stays the register's), and the
    // share of the use that falls while the panels produce (only where it is a scenario: measured hours replace it)
    const central = (over) => economics(m.args({ capex: price, opexPct: OPEX_PCT, only: ["central"], ...over })).scenarios.central;
    const priceTable = SENSITIVITY.priceFactors.map((f) => {
      const c = f === 1 ? sc.central : central({ prices: { ...P(), retailDirect: P().retailDirect * f, retailBattery: (P().retailBattery ?? P().retailDirect) * f } });
      return { factor: f, retailPerKwh: round(P().retailDirect * f, 2), years: roundYears(c.payback), firstYearValue: money(c.value.total) };
    });
    const shares = [...new Set([...SENSITIVITY.directShares, m.sc.central.directShare])].sort((a, b) => a - b);
    const shareTable = m.hourly ? null : shares.map((d) => {
      const c = central({ directShare: d });
      return { share: d, years: roundYears(c.payback), firstYearValue: money(c.value.total), central: Math.abs(d - m.sc.central.directShare) < 1e-9 };
    });
    // gross saving and net benefit over the horizon, by scenario, in today's money and NOT discounted
    const lifetime = Object.fromEntries(SCENARIOS.map((k) => [k, {
      gross: money(sc[k].lifetimeGross), upkeep: money(sc[k].lifetimeUpkeep), net: money(sc[k].lifetimeNet), netAfterPrice: money(sc[k].lifetimeNet - price),
    }]));
    const code = bw === "faster" ? "payback_faster" : bw === "slower" ? "payback_slower" : bw === "inside" ? "payback_in_range" : "payback_range";
    const outcome = bw === "faster" || (claimedPayback != null && years.best == null) || surplusHeavy ? "attention" : "ok";
    const c1 = sc.central;
    out.push(record({
      dimension: "financial", id: "fin.payback", code, status: "estimated", outcome,
      inputs: [...flowInputs(), ...priceInputs(), ...sys.price.inputs.filter(Boolean), ...(sys.claims.fields.paybackYears ? [sys.claims.fields.paybackYears] : [])],
      rule: { id: "fin.payback", formula: "cumulative (value of the year's flows - upkeep) from year 1 to 25; production ages, the retail price grows with the scenario, the surplus price stays at the register's; payback by linear interpolation within the year it is reached", parameters: { horizon: HORIZON, opexPctOfPrice: OPEX_PCT, bands: Object.fromEntries(SCENARIOS.map((k) => [k, [sc[k].ym, sc[k].degr, sc[k].infl]])) } },
      result: {
        years, range: [years.best, years.worst], beyondHorizon: Object.fromEntries(SCENARIOS.map((k) => [k, sc[k].payback == null])),
        claimedYears: claimedPayback == null ? null : round(claimedPayback, 1), horizon: HORIZON, price: money(price), unit: "years",
        // the parts of the first year in the central case, apart: what is avoided, what the surplus earns, what the upkeep takes
        firstYear: (() => { const v = roundValue(c1.value, m.cur), up = money(c1.upkeep); return { avoidedPurchases: v.direct + v.battery, surplusMoney: v.export, upkeep: up, net: v.total - up }; })(),
        exportSensitivity: { register: roundYears(sens.register), half: roundYears(sens.exportHalf), atRetail: roundYears(sens.exportAtRetail) },
        noUpkeep: roundYears(sens.noUpkeep),
        batteryReplacement: replacement ? { year: replacement.year, cost: money(replacement.cost), payback: roundYears(sens.withReplacement) } : null,
        sensitivity: { price: priceTable, directShare: shareTable, centralShare: m.hourly ? null : m.sc.central.directShare, measured: m.hourly },
        gross: (() => { const v = roundValue(c1.value, m.cur), up = money(c1.upkeep); return { firstYear: v.total, upkeep: up, net: v.total - up }; })(),
        lifetime, discounted: false,
        calc: m.econ.version,
      },
      assumptions: [...moneyAssumptions(), note("as_upkeep", { pct: OPEX_PCT }), note("as_no_subsidy"), note("as_not_discounted", { years: HORIZON })], limitations: moneyLimitations(), sources: [...register.sources, pvgisSource(sun)],
      questions: code === "payback_faster" ? [{ code: "q_payback_basis", params: { claimed: round(claimedPayback, 1), best: years.best } }] : [],
    }));
  }

  // ---- the promised saving, against the value the model gives for the production that was promised
  const claimedSavings = sys.claims.annualSavings;
  if (claimedSavings != null) {
    const rule = { id: "fin.claim", formula: "the promised yearly saving is placed against the value of the promised production under the cautious and the generous direct-use scenario (purchases avoided plus money for the surplus); it is not turned into a share of energy used at home", parameters: { kind: m.kind } };
    if (!moneyReady) {
      out.push(record({ dimension: "financial", id: "fin.claim", code: "claim_incomplete", status: "incomplete", outcome: "attention", rule, inputs: sys.claims.fields.annualSavings ? [sys.claims.fields.annualSavings] : [], missing: needMoney }));
    } else {
      const expected = sum(monthlyProduction({ kwp: m.kwp, yieldPerKwp: sun.yieldPerKwp, shape: sun.monthlyShape }));
      const production = sys.claims.annualKwh ?? expected;
      const at = economics(m.args({ annualKwh: production, capex: null }));
      const cmp = compareSaving({ claimed: money(claimedSavings), cautious: roundValue(at.scenarios.worst.value, m.cur).total, generous: roundValue(at.scenarios.best.value, m.cur).total, productionKwh: production, ceilingPerKwh: m.prices.ceilingPerKwh, round: money });
      const code = cmp.class === "within" ? "claim_within" : cmp.class === "below" ? "claim_below_scenarios" : "claim_above_scenarios";
      const asked = cmp.class === "above" || cmp.class === "ceiling";
      out.push(record({
        dimension: "financial", id: "fin.claim", code, status: "estimated", outcome: asked ? "attention" : "ok",
        inputs: [...(sys.claims.fields.annualSavings ? [sys.claims.fields.annualSavings] : []), ...(sys.claims.fields.annualKwh ? [sys.claims.fields.annualKwh] : []), ...flowInputs(), ...priceInputs()],
        rule, result: {
          claimedSavings, productionKwh: round(production, 0), productionFrom: sys.claims.annualKwh != null ? "claim" : "pvgis", perKwhProduced: round(cmp.perKwh, 2),
          valueRange: [cmp.low, cmp.high], central: roundValue(at.scenarios.central.value, m.cur).total, class: cmp.class, kind: m.kind, measured: m.hourly, unit: m.cur, calc: m.econ.version,
          retailPerKwh: round(P().retailDirect, 2), buybackPerKwh: round(weightedPrice(P().exportMonthly, at.scenarios.central.flows.months.map((x) => x.x)), 2),
        },
        assumptions: moneyAssumptions(), limitations: moneyLimitations(), sources: [...register.sources],
        questions: asked ? [{ code: "q_fin_basis", params: { savings: claimedSavings } }] : [],
      }));
      // over what the whole production could be worth at the highest retail price in play: the one comparison that can be a contradiction
      if (cmp.class === "ceiling") {
        const ceilingIn = input("highest retail price considered", round(m.prices.ceilingPerKwh, 2), `${m.cur}/kWh`, "public_data", { verification: register.retail.verification });
        const ceilingInputs = [sys.claims.fields.annualSavings, sys.claims.fields.annualKwh || input("expected production", round(production, 0), "kWh/year", "public_data"), ceilingIn].filter(Boolean);
        // a figure nobody confirmed cannot carry a red verdict either
        const firm = ceilingInputs.every((i) => effectiveGrade(i) !== "assumption");
        out.push(record({
          dimension: "financial", id: "fin.ceiling", code: "ceiling_exceeded", status: "estimated", outcome: moneyOutcome("problem", verified && firm),
          inputs: ceilingInputs,
          rule: { id: "fin.ceiling", formula: "ceiling = promised production x the highest retail price in play (the dearest supplier's rate when the supplier is not known, plus VAT for a home); no crediting rule that pays at most the retail price for a kWh can give more", parameters: { vatPct: m.prices.ceiling.vatPct, maxRetail: round(m.prices.ceiling.maxRetailPerKwh, 2), own: m.prices.ceiling.own } },
          result: { claimedSavings, productionKwh: round(production, 0), ceilingPerKwh: round(m.prices.ceilingPerKwh, 2), ceilingValue: money(cmp.ceiling), perKwhProduced: round(cmp.perKwh, 2), unit: m.cur, rulesVerified: verified },
          assumptions: [note("as_register_reference")], limitations: [...(verified ? [] : [note("mechanism_unverified"), note("vat_unrecorded")])], sources: [...register.sources],
          questions: [{ code: "q_fin_basis", params: { savings: claimedSavings } }],
        }));
      }
    }
  }

  // ---- the proposal's own tariff and self-consumption figures
  if (sys.claims.tariffPerKwh != null && m.prices) {
    const ceil = m.prices.ceilingPerKwh, stated = sys.claims.tariffPerKwh;
    const high = round(stated, 2) > round(ceil, 2);
    out.push(record({
      dimension: "financial", id: "fin.stated_tariff", code: high ? "tariff_high" : "tariff_ok", status: "estimated", outcome: high ? "attention" : "ok",
      inputs: [sys.claims.fields.tariffPerKwh, ...priceInputs()].filter(Boolean),
      rule: { id: "fin.stated_tariff", formula: "stated tariff against the highest retail price in play (the supplier's rate, plus VAT for a home); only a tariff above that is flagged", parameters: { vatPct: m.prices.ceiling.vatPct } },
      result: { statedPerKwh: stated, referencePerKwh: round(P().retailDirect, 2), ceilingPerKwh: round(ceil, 2), unit: `${m.cur}/kWh` },
      assumptions: [note(P().retailIsOwn ? "as_own_price_reference" : "as_register_reference"), ...moneyAssumptions().filter((a) => a.code === "as_fx_static")], limitations: [note("vat_unrecorded")], sources: register ? register.sources : [],
      questions: high ? [{ code: "q_fin_tariff", params: { stated, reference: round(P().retailDirect, 2) } }] : [],
    }));
  }
  if (sys.claims.selfConsumptionPct != null && m.ready) {
    const s = Math.round(sys.claims.selfConsumptionPct);
    const shares = SCENARIOS.map((k) => Math.round(m.econ.scenarios[k].flows.selfShare * 100));
    const lo = Math.min(...shares), hi = Math.max(...shares), phys = Math.round(m.econ.scenarios.central.flows.physicalShare * 100);
    // compared as whole percentages, the precision it is shown at; above what the use allows is a question about the definition, not a contradiction
    const cls = s > phys ? "above_use" : s > hi ? "above_scenarios" : s < lo ? "below_scenarios" : "within";
    out.push(record({
      dimension: "financial", id: "fin.stated_selfshare", code: `selfshare_${cls}`, status: "estimated", outcome: cls === "above_use" || cls === "above_scenarios" ? "attention" : "ok",
      inputs: [sys.claims.fields.selfConsumptionPct, ...flowInputs()].filter(Boolean),
      rule: { id: "fin.stated_selfshare", formula: "stated self-consumption against the scenario range of the share of production used at home, and against min(P, C)/P, what the use allows as direct use", parameters: { kind: m.kind } },
      result: { statedPct: sys.claims.selfConsumptionPct, scenarioPct: [lo, hi], physicalPct: phys, class: cls, measured: m.hourly },
      assumptions: commonAssumptions(ctx, m), limitations: m.hourly ? [] : [note("no_hourly_data")],
      questions: cls === "above_scenarios" || cls === "above_use" ? [{ code: "q_selfshare_basis", params: { stated: sys.claims.selfConsumptionPct } }] : [],
    }));
  }

  // ---- what the battery adds
  if (m.battery) {
    const rule = { id: "fin.battery", formula: "added value = value with the battery - value without it, same sun, use and prices; simple payback of the battery = its price / added value per year; its price = its line totals x (1 + VAT) when the lines are before VAT and the offer price after; the offer without it = the price less that, only when the lines add up to the price", parameters: { roundTrip: m.battery.roundTrip, linesFactor: m.linesFactor == null ? null : round(m.linesFactor, 4) } };
    if (!moneyReady) {
      out.push(record({ dimension: "financial", id: "fin.battery", code: "battery_incomplete", status: "incomplete", outcome: "attention", rule, inputs: sys.battery.inputs.filter(Boolean), missing: needMoney }));
    } else {
      const without = economics(m.args({ battery: null, capex: null }));
      const prices = { retailDirect: P().retailDirect, exportPerKwh: P().exportMonthly };
      const added = {}, addedSingle = {}, energy = {};
      for (const k of SCENARIOS) {
        const w = without.scenarios[k], b = m.econ.scenarios[k];
        // what the battery delivers is valued at the register's night rate (a two-rate meter), the lower and the conservative basis;
        // for a single-rate customer it is worth the day rate, shown beside it
        added[k] = b.value.total - w.value.total;
        addedSingle[k] = valueOf(b.flows, { ...prices, retailBattery: P().retailDirect }).total - w.value.total;
        energy[k] = { onSiteExtraKwh: round(b.flows.onSite - w.flows.onSite, 0), lossKwh: round(b.flows.totals.loss, 0), importAvoidedKwh: round(w.flows.totals.i - b.flows.totals.i, 0) };
      }
      // the battery's price on the offer price's basis (its lines x (1 + VAT) when they are before VAT and the price after); when the
      // lines do not add up to the price the printed totals are used for its own payback, as before, and the offer is not priced without it
      const bc = batteryCostOf(sys, m), cost = bc.cost;
      const paybackOf = (a) => (cost == null ? null : Object.fromEntries(SCENARIOS.map((k) => [k, a[k] > 0 ? roundYears(cost / a[k]) : null])));
      const simple = paybackOf(added), simpleSingle = paybackOf(addedSingle);
      const differs = !P().retailIsOwn && Math.abs(P().retailDirect - P().retailBattery) > 1e-9;
      const warranty = fv(ctx.offer.terms.warrantyBatteryYears);
      // the whole offer with its battery and without it: the same model, the price less the battery's lines (the upkeep, a share of the
      // price, shrinks with it); only when the battery is priced on its own and costs less than the whole
      const system = cost != null && bc.onPriceBasis && m.price != null && cost < m.price ? (() => {
        const w = economics(m.args({ battery: null, capex: m.price - cost, opexPct: OPEX_PCT }));
        const yrs = (e) => Object.fromEntries(SCENARIOS.map((k) => [k, roundYears(e.scenarios[k].payback)]));
        return { withBattery: yrs(m.econ), withoutBattery: yrs(w), priceWith: money(m.price), priceWithout: money(m.price - cost) };
      })() : null;
      // the battery's power: the hourly path holds the battery to it; the monthly path cannot, and says so
      const powerKw = m.battery.powerKw || null;
      const power = { powerKw: powerKw == null ? null : round(powerKw, 1), hoursToFill: powerKw ? round(m.battery.usableKwh / powerKw, 1) : null, heldTo: !!(powerKw && m.hourly) };
      const within = (sp) => !!(sp && sp.worst != null && warranty != null && sp.worst <= warranty);
      // without a price that can be used the battery's value is still shown, in a sentence that names no price
      let outcome = "attention", code = cost == null ? "battery_added_unpriced" : "battery_added";
      if (simple && warranty != null) {
        if (within(simple)) { outcome = "ok"; code = "battery_within_warranty"; }
        else if (differs && within(simpleSingle)) { code = "battery_depends_on_tariff"; }
        else if (simple.best == null) code = "battery_no_gain";
        else code = "battery_beyond_warranty";
      }
      out.push(record({
        dimension: "financial", id: "fin.battery", code, status: "estimated", outcome,
        inputs: [...flowInputs(), ...priceInputs(), ...sys.battery.lines.map((l) => field(`battery line total (${l.id})`, l.lineTotal, m.cur)).filter(Boolean), ...(bc.factor != null && bc.factor !== 1 ? [field("VAT rate", ctx.offer.vatRatePct, "%")] : []), field("battery warranty", ctx.offer.terms.warrantyBatteryYears, "years")].filter(Boolean),
        rule, result: {
          addedValuePerYear: Object.fromEntries(SCENARIOS.map((k) => [k, money(added[k])])), energy, batteryPrice: cost == null ? null : money(cost), batteryPriceBasis: bc.lineOff ? "line_off" : cost == null ? null : bc.onPriceBasis ? (bc.factor === 1 ? "as_price" : "with_vat") : "printed", simplePaybackYears: simple, warrantyYears: warranty, usableKwh: round(m.battery.usableKwh, 1), unit: m.cur,
          singleRate: differs ? { addedValuePerYear: Object.fromEntries(SCENARIOS.map((k) => [k, money(addedSingle[k])])), simplePaybackYears: simpleSingle } : null,
          system, power,
        },
        assumptions: [...moneyAssumptions(), note("as_simple_battery_payback"), ...(differs ? [note("as_battery_night_rate")] : [])],
        limitations: [...moneyLimitations(), note("battery_life_unverified"), ...(bc.lineOff ? [note("battery_line_off")] : cost != null && !bc.onPriceBasis ? [note("battery_price_basis")] : []), ...(!powerKw ? [note("battery_power_not_stated")] : !m.hourly ? [note("battery_power_monthly", { powerKw: round(powerKw, 1) })] : [])],
        sources: register.sources,
        questions: [{ code: "q_battery_usable" }, ...(warranty == null ? [{ code: "q_battery_warranty" }] : [])],
        missing: cost == null && !bc.lineOff ? [missing("battery_price", "proposal", "q_itemised")] : [],
      }));
    }
  }
  return out;
}
