// lib/assessFinancial.js — what the system would save, as RANGES under stated assumptions, and whether the proposal's money claims fit.
//
// How, in order (docs/engineering/methods.md):
//   fin.register   which tariff rule is used, and that its crediting mechanism is unverified (lib/tariffRegister.js)
//   fin.flows      production, direct use, battery, import and export by scenario (engine/flows.js): energy first, then money
//   fin.value      what those flows are worth in a year, per scenario
//   fin.payback    years to pay back the offer's own price, as a range across scenarios, with how it moves if the surplus were valued differently
//   fin.claim      the proposal's claimed saving, solved for the self-consumed share it implies, against what is physically possible
//   fin.stated_*   the proposal's own tariff and self-consumption assumptions against the register and the scenarios
//   fin.battery    what the battery adds in energy and money, with its losses, against what it costs
//
// Nothing here is a single precise figure: a payback is a range, null (not within 25 years) when it is not reached, and the central case
// is a labelled scenario. Without consumption, a supplier or a price the record is incomplete and says which. Moldova only.
import { record, input, note, missing } from "@voltmira/engine/evidence";
import { flows, monthlyProduction, monthlyConsumption, valueOf, scenarioSet, projectPayback, impliedSelfShare, classifyClaim, checkIdentities, DIRECT_SHARE, ROUND_TRIP, HORIZON } from "@voltmira/engine/flows";
import { defaultEngineSettings } from "@voltmira/engine";
import { convertFromMdl } from "./tariffRegister.js";
import { round, pvgisSource, field, fv } from "./assessCommon.js";

const E = defaultEngineSettings();
const OPEX_PCT = E.opexPct;
const SHARE_INPUTS = () => [
  input("direct share, pessimistic", DIRECT_SHARE.low, "", "assumption"),
  input("direct share, central", DIRECT_SHARE.mid, "", "assumption"),
  input("direct share, optimistic", DIRECT_SHARE.high, "", "assumption"),
];
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);

/** Everything the money records share, built once. Null parts mean "not computable", and each record says why. */
function model(ctx) {
  const { sys, sun, use, register } = ctx;
  const kwp = sys.dc.value;
  const cur = sys.currency;
  const fx = cur === "MDL" ? 1 : cur ? convertFromMdl(1, cur) : null;
  const m = { cur, fx, kwp, ready: false };
  const useMonthly = use.kwhYear != null || use.monthly ? monthlyConsumption({ kwhYear: use.kwhYear, monthly: use.monthly }) : null;
  m.use = useMonthly && useMonthly.reduce((a, b) => a + b, 0) > 0 ? useMonthly : null;
  m.profile = ctx.site.profile || null;
  m.sc = scenarioSet(m.profile);
  m.pv = sun && kwp != null ? monthlyProduction({ kwp, yieldPerKwp: sun.yieldPerKwp, shape: sun.monthlyShape }) : null;
  const usable = sys.battery.present && sys.battery.usableKwh > 0 ? sys.battery.usableKwh : 0;
  m.battery = usable > 0 ? { usableKwh: usable, roundTrip: ctx.assumptions.roundTrip ?? ROUND_TRIP } : null;
  m.ready = !!(m.pv && m.use);
  if (m.ready) {
    m.flows = {};
    for (const k of ["worst", "central", "best"]) {
      const sc = m.sc[k];
      m.flows[k] = flows({ pv: m.pv.map((v) => v * sc.ym), use: m.use, directShare: sc.directShare, battery: m.battery });
      const bad = checkIdentities(m.flows[k]);
      if (bad.length) throw new Error("energy identities broken: " + bad[0]);
    }
  }
  // prices in the offer's currency
  if (register && fx) {
    const known = register.export.monthlyPerKwh.filter((v) => v != null);
    const fill = known.length ? mean(known) : null;
    const exportMonthly = fill == null ? null : register.export.monthlyPerKwh.map((v) => (v == null ? fill : v) * fx);
    const own = use.retailPerKwh;
    m.prices = exportMonthly ? {
      retailDirect: own ?? register.retail.dayPerKwh * fx,
      retailBattery: own ?? (register.retail.nightPerKwh ?? register.retail.dayPerKwh) * fx,
      exportMonthly, retailIsOwn: own != null,
    } : null;
  } else m.prices = null;
  return m;
}

function commonAssumptions(ctx, m) {
  const a = [note("as_direct_share", { low: DIRECT_SHARE.low, mid: m.sc.central.directShare, high: DIRECT_SHARE.high })];
  if (!ctx.use.monthly) a.push(note("as_flat_use"));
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
  const flowInputs = () => [...sys.dc.inputs.filter(Boolean), input("PVGIS yield for this roof", round(sun.yieldPerKwp, 0), "kWh/kWp/year", "public_data"), input("annual use", round(m.use.reduce((a, b) => a + b, 0), 0), "kWh/year", use.grade || "user_entered"), ...(m.battery ? [...sys.battery.inputs.filter(Boolean)] : []), ...SHARE_INPUTS()];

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
        sources: register.sources, limitations: [note("mechanism_unverified"), note("vat_unrecorded")],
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
    out.push(record({
      dimension: "financial", id: "fin.flows", code: "flows_ok", status: "estimated", outcome: "ok", inputs: flowInputs(),
      rule: { id: "fin.flows", formula: "P = S + X + charged; C = S + I + delivered; S = min(P, C x direct share); the battery charges from the surplus and serves the load left, with round-trip losses reported", parameters: { directShare: DIRECT_SHARE, horizon: HORIZON } },
      result: { scenarios: { worst: totalsOf(m.flows.worst), central: totalsOf(m.flows.central), best: totalsOf(m.flows.best) }, directShares: { worst: m.sc.worst.directShare, central: m.sc.central.directShare, best: m.sc.best.directShare }, battery: m.battery ? { usableKwh: round(m.battery.usableKwh, 2), roundTripPct: round(m.battery.roundTrip * 100, 0) } : null, unit: "kWh/year" },
      assumptions: commonAssumptions(ctx, m), limitations: [note("no_hourly_data")], sources: [pvgisSource(sun)],
    }));
  }

  // ---- the money needs prices
  const needMoney = [...need];
  if (!marketOk) needMoney.push(missing("market_rules", "voltmira", null));
  else if (!register) needMoney.push(missing("operator", "you", null));
  if (!m.fx) needMoney.push(missing("currency", "proposal", null));
  if (m.ready && (!m.prices) && !needMoney.some((x) => x.item === "operator" || x.item === "market_rules" || x.item === "currency")) needMoney.push(missing("prices", "voltmira", null));
  const moneyReady = m.ready && m.prices && !needMoney.length;
  const priceInputs = () => [input(m.prices.retailIsOwn ? "your price per kWh" : "retail price avoided (register, day rate)", round(m.prices.retailDirect, 2), `${m.cur}/kWh`, m.prices.retailIsOwn ? "user_entered" : "public_data"), input("prosumer buy-back (register, by month)", round(mean(m.prices.exportMonthly), 2), `${m.cur}/kWh`, "public_data")];
  const moneyAssumptions = () => [...commonAssumptions(ctx, m), note("as_mechanism_net_billing"), ...(m.cur !== "MDL" ? [note("as_fx_static", { currency: m.cur })] : [])];
  const moneyLimitations = () => [note("mechanism_unverified"), note("no_hourly_data"), ...(m.prices && m.prices.retailIsOwn ? [] : [note("vat_unrecorded")])];

  // ---- the value per year
  let valueBy = null;
  if (!moneyReady) {
    out.push(record({ dimension: "financial", id: "fin.value", code: "value_incomplete", status: "incomplete", outcome: "attention", rule: { id: "fin.value", formula: "purchases avoided + battery delivered x night rate + export x monthly buy-back" }, missing: needMoney, inputs: sys.dc.inputs.filter(Boolean) }));
  } else {
    valueBy = {};
    for (const k of ["worst", "central", "best"]) {
      const v = valueOf(m.flows[k], { retailDirect: m.prices.retailDirect, retailBattery: m.prices.retailBattery, exportPerKwh: m.prices.exportMonthly });
      valueBy[k] = { direct: round(v.direct, 0), battery: round(v.battery, 0), export: round(v.export, 0), total: round(v.total, 0) };
    }
    out.push(record({
      dimension: "financial", id: "fin.value", code: "value_ok", status: "estimated", outcome: "ok", inputs: [...flowInputs(), ...priceInputs()],
      rule: { id: "fin.value", formula: "value = S x retail + delivered x retail (night rate where the register has one) + sum over months of X x monthly buy-back", parameters: {} },
      result: { scenarios: valueBy, range: [valueBy.worst.total, valueBy.best.total], unit: `${m.cur}/year` },
      assumptions: moneyAssumptions(), limitations: moneyLimitations(), sources: [...register.sources, pvgisSource(sun)],
    }));
  }

  // ---- the payback range, and how it moves with the surplus price
  const price = sys.price.value;
  const claimedPayback = sys.claims.paybackYears ?? (price != null && sys.claims.annualSavings ? price / sys.claims.annualSavings : null);
  const paybacks = {};
  if (!moneyReady || price == null || price <= 0) {
    out.push(record({
      dimension: "financial", id: "fin.payback", code: "payback_incomplete", status: "incomplete", outcome: "attention", inputs: sys.price.inputs.filter(Boolean),
      rule: { id: "fin.payback", formula: "years until cumulative savings (net of upkeep) reach the offer's price, per scenario" },
      missing: [...needMoney, ...(price == null || price <= 0 ? [missing("price", "proposal", "q_itemised")] : [])], questions: price == null ? [{ code: "q_itemised" }] : [],
    }));
  } else {
    const run = (k, exportPrices) => projectPayback({ capex: price, pv: m.pv.map((v) => v * m.sc[k].ym), use: m.use, scenario: m.sc[k], prices: { retailDirect: m.prices.retailDirect, retailBattery: m.prices.retailBattery, exportPerKwh: exportPrices }, battery: m.battery, opexPct: OPEX_PCT }).paybackYears;
    for (const k of ["worst", "central", "best"]) paybacks[k] = run(k, m.prices.exportMonthly);
    const sens = {
      register: paybacks.central,
      half: run("central", m.prices.exportMonthly.map((v) => v * 0.5)),
      atRetail: run("central", m.prices.exportMonthly.map(() => m.prices.retailDirect)),
    };
    const bestY = paybacks.best, worstY = paybacks.worst;   // worstY may be null: not within the horizon
    let code = "payback_range", outcome = "ok";
    if (claimedPayback != null && bestY != null) {
      if (claimedPayback < bestY * 0.7) { code = "payback_far_faster"; outcome = "problem"; }
      else if (claimedPayback < bestY) { code = "payback_faster"; outcome = "attention"; }
      else if (worstY != null && claimedPayback > worstY) { code = "payback_slower"; outcome = "ok"; }
      else { code = "payback_in_range"; outcome = "ok"; }
    } else if (claimedPayback != null && bestY == null) { code = "payback_in_range"; outcome = "attention"; }
    out.push(record({
      dimension: "financial", id: "fin.payback", code, status: "estimated", outcome,
      inputs: [...flowInputs(), ...priceInputs(), ...sys.price.inputs.filter(Boolean), ...(sys.claims.fields.paybackYears ? [sys.claims.fields.paybackYears] : [])],
      rule: { id: "fin.payback", formula: "cumulative (value of the year's flows - upkeep) from year 1 to 25; production ages, the retail price grows with the scenario, the surplus price stays at the register's; payback by linear interpolation within the year it is reached", parameters: { horizon: HORIZON, opexPctOfPrice: OPEX_PCT, bands: { worst: [m.sc.worst.ym, m.sc.worst.degr, m.sc.worst.infl], central: [m.sc.central.ym, m.sc.central.degr, m.sc.central.infl], best: [m.sc.best.ym, m.sc.best.degr, m.sc.best.infl] } } },
      result: {
        years: { worst: round(worstY, 1), central: round(paybacks.central, 1), best: round(bestY, 1) },
        range: [round(bestY, 1), round(worstY, 1)], beyondHorizon: { worst: worstY == null, central: paybacks.central == null, best: bestY == null },
        claimedYears: claimedPayback == null ? null : round(claimedPayback, 1), horizon: HORIZON, price: round(price, 0), unit: "years",
        exportSensitivity: { register: round(sens.register, 1), half: round(sens.half, 1), atRetail: round(sens.atRetail, 1) },
      },
      assumptions: [...moneyAssumptions(), note("as_upkeep", { pct: OPEX_PCT }), note("as_no_subsidy")], limitations: moneyLimitations(), sources: [...register.sources, pvgisSource(sun)],
      questions: ["payback_faster", "payback_far_faster"].includes(code) ? [{ code: "q_payback_basis", params: { claimed: round(claimedPayback, 1), best: round(bestY, 1) } }] : [],
    }));
  }

  // ---- the claimed saving, decomposed
  const claimedSavings = sys.claims.annualSavings;
  if (claimedSavings != null) {
    const rule = { id: "fin.claim", formula: "claimed saving = P x (s x retail + (1 - s) x buy-back), solved for s, the share of production used at home; s is compared with the physical ceiling min(P, C) and with the scenario range", parameters: { tolerance: 0.03 } };
    if (!moneyReady) {
      out.push(record({ dimension: "financial", id: "fin.claim", code: "claim_incomplete", status: "incomplete", outcome: "attention", rule, inputs: sys.claims.fields.annualSavings ? [sys.claims.fields.annualSavings] : [], missing: needMoney }));
    } else {
      const expected = m.pv.reduce((a, b) => a + b, 0);
      const production = sys.claims.annualKwh ?? expected;
      const scale = production / expected;
      const pvC = m.pv.map((v) => v * scale);
      const at = (share) => flows({ pv: pvC, use: m.use, directShare: share, battery: m.battery });
      const lo = at(DIRECT_SHARE.low), hi = at(DIRECT_SHARE.high);
      const physical = lo.physicalShare;
      const exportW = pvC.reduce((a, v, i) => a + v * m.prices.exportMonthly[i], 0) / (production || 1);
      const implied = impliedSelfShare({ savingPerYear: claimedSavings, productionKwh: production, retail: m.prices.retailDirect, exportPerKwh: exportW });
      const cls = classifyClaim(implied, { physical, low: lo.selfShare, high: hi.selfShare });
      const outcome = cls == null ? "attention" : cls === "impossible" || cls === "exceeds_retail" ? "problem" : cls === "above_scenarios" ? "attention" : "ok";
      out.push(record({
        dimension: "financial", id: "fin.claim", code: cls ? `claim_${cls}` : "claim_undefined", status: "estimated", outcome,
        inputs: [...(sys.claims.fields.annualSavings ? [sys.claims.fields.annualSavings] : []), ...(sys.claims.fields.annualKwh ? [sys.claims.fields.annualKwh] : []), ...flowInputs(), ...priceInputs()],
        rule, result: {
          claimedSavings, productionKwh: round(production, 0), productionFrom: sys.claims.annualKwh != null ? "claim" : "pvgis", savingPerKwh: round(claimedSavings / production, 2), retailPerKwh: round(m.prices.retailDirect, 2), buybackPerKwh: round(exportW, 2),
          impliedSharePct: implied == null ? null : round(implied * 100, 0), physicalSharePct: round(physical * 100, 0), scenarioSharePct: [round(lo.selfShare * 100, 0), round(hi.selfShare * 100, 0)], class: cls, unit: m.cur,
        },
        assumptions: moneyAssumptions(), limitations: moneyLimitations(), sources: [...register.sources],
        questions: ["above_scenarios", "impossible", "exceeds_retail"].includes(cls) ? [{ code: "q_fin_basis", params: { savings: claimedSavings, sharePct: round(implied * 100, 0) } }] : [],
      }));
    }
  }

  // ---- the proposal's own tariff and self-consumption figures
  if (sys.claims.tariffPerKwh != null && m.prices) {
    const ref = m.prices.retailDirect, stated = sys.claims.tariffPerKwh, ratio = stated / ref;
    out.push(record({
      dimension: "financial", id: "fin.stated_tariff", code: ratio > 1.1 ? "tariff_high" : "tariff_ok", status: "estimated", outcome: ratio > 1.1 ? "attention" : "ok",
      inputs: [sys.claims.fields.tariffPerKwh, ...priceInputs()].filter(Boolean),
      rule: { id: "fin.stated_tariff", formula: "stated tariff / register retail price; more than 10 % over is flagged", parameters: { slack: 0.1 } },
      result: { statedPerKwh: stated, referencePerKwh: round(ref, 2), ratio: round(ratio, 2), unit: `${m.cur}/kWh` }, assumptions: [note(m.prices.retailIsOwn ? "as_own_price_reference" : "as_register_reference"), ...moneyAssumptions().filter((a) => a.code === "as_fx_static")], limitations: [note("vat_unrecorded")], sources: register ? register.sources : [],
      questions: ratio > 1.1 ? [{ code: "q_fin_tariff", params: { stated, reference: round(ref, 2) } }] : [],
    }));
  }
  if (sys.claims.selfConsumptionPct != null && m.ready) {
    const s = sys.claims.selfConsumptionPct / 100;
    const lo = m.flows.worst.selfShare, hi = m.flows.best.selfShare, phys = m.flows.central.physicalShare;
    const cls = s > phys + 1e-9 ? "impossible" : s > hi + 0.03 ? "above_scenarios" : s < lo - 0.03 ? "below_scenarios" : "within";
    out.push(record({
      dimension: "financial", id: "fin.stated_selfshare", code: `selfshare_${cls}`, status: "estimated", outcome: cls === "impossible" ? "problem" : cls === "above_scenarios" ? "attention" : "ok",
      inputs: [sys.claims.fields.selfConsumptionPct, ...flowInputs()].filter(Boolean),
      rule: { id: "fin.stated_selfshare", formula: "stated self-consumption against the physical ceiling min(P, C)/P and the scenario range", parameters: { tolerance: 0.03 } },
      result: { statedPct: sys.claims.selfConsumptionPct, scenarioPct: [round(lo * 100, 0), round(hi * 100, 0)], physicalPct: round(phys * 100, 0), class: cls },
      assumptions: commonAssumptions(ctx, m), limitations: [note("no_hourly_data")],
      questions: cls === "above_scenarios" || cls === "impossible" ? [{ code: "q_selfshare_basis", params: { stated: sys.claims.selfConsumptionPct } }] : [],
    }));
  }

  // ---- what the battery adds
  if (m.battery) {
    const rule = { id: "fin.battery", formula: "added value = value with the battery - value without it, same sun, use and prices; simple payback of the battery = its price / added value per year", parameters: { roundTrip: m.battery.roundTrip } };
    if (!moneyReady) {
      out.push(record({ dimension: "financial", id: "fin.battery", code: "battery_incomplete", status: "incomplete", outcome: "attention", rule, inputs: sys.battery.inputs.filter(Boolean), missing: needMoney }));
    } else {
      const added = {}, addedSingle = {}, energy = {};
      for (const k of ["worst", "central", "best"]) {
        const sc = m.sc[k];
        const without = flows({ pv: m.pv.map((v) => v * sc.ym), use: m.use, directShare: sc.directShare, battery: null });
        const base = { retailDirect: m.prices.retailDirect, exportPerKwh: m.prices.exportMonthly };
        const vWithout = valueOf(without, base).total;
        // what the battery delivers is valued at the register's night rate (a two-rate meter), the lower and the conservative basis;
        // for a single-rate customer it is worth the day rate, shown beside it
        added[k] = valueOf(m.flows[k], { ...base, retailBattery: m.prices.retailBattery }).total - vWithout;
        addedSingle[k] = valueOf(m.flows[k], { ...base, retailBattery: m.prices.retailDirect }).total - vWithout;
        energy[k] = { onSiteExtraKwh: round(m.flows[k].onSite - without.onSite, 0), lossKwh: round(m.flows[k].totals.loss, 0), importAvoidedKwh: round(without.totals.i - m.flows[k].totals.i, 0) };
      }
      const bl = sys.battery.lines;
      const costs = bl.map((l) => fv(l.lineTotal));
      const cost = bl.length && costs.every((c) => c != null) ? costs.reduce((a, b) => a + b, 0) : null;
      const paybackOf = (a) => (cost == null ? null : Object.fromEntries(["worst", "central", "best"].map((k) => [k, a[k] > 0 ? round(cost / a[k], 1) : null])));
      const simple = paybackOf(added), simpleSingle = paybackOf(addedSingle);
      const differs = !m.prices.retailIsOwn && Math.abs(m.prices.retailDirect - m.prices.retailBattery) > 1e-9;
      const warranty = fv(ctx.offer.terms.warrantyBatteryYears);
      const within = (sp) => !!(sp && sp.worst != null && warranty != null && sp.worst <= warranty);
      let outcome = "attention", code = "battery_added";
      if (simple && warranty != null) {
        if (within(simple)) { outcome = "ok"; code = "battery_within_warranty"; }
        else if (differs && within(simpleSingle)) { code = "battery_depends_on_tariff"; }
        else if (simple.best == null) code = "battery_no_gain";
        else code = "battery_beyond_warranty";
      }
      out.push(record({
        dimension: "financial", id: "fin.battery", code, status: "estimated", outcome,
        inputs: [...flowInputs(), ...priceInputs(), ...bl.map((l) => field(`battery line total (${l.id})`, l.lineTotal, m.cur)).filter(Boolean), field("battery warranty", ctx.offer.terms.warrantyBatteryYears, "years")].filter(Boolean),
        rule, result: {
          addedValuePerYear: { worst: round(added.worst, 0), central: round(added.central, 0), best: round(added.best, 0) }, energy, batteryPrice: cost == null ? null : round(cost, 0), simplePaybackYears: simple, warrantyYears: warranty, usableKwh: round(m.battery.usableKwh, 1), unit: m.cur,
          singleRate: differs ? { addedValuePerYear: { worst: round(addedSingle.worst, 0), central: round(addedSingle.central, 0), best: round(addedSingle.best, 0) }, simplePaybackYears: simpleSingle } : null,
        },
        assumptions: [...moneyAssumptions(), note("as_simple_battery_payback"), ...(differs ? [note("as_battery_night_rate")] : [])], limitations: [...moneyLimitations(), note("battery_life_unverified")], sources: register.sources,
        questions: [{ code: "q_battery_usable" }, ...(warranty == null ? [{ code: "q_battery_warranty" }] : [])],
        missing: cost == null ? [missing("battery_price", "proposal", "q_itemised")] : [],
      }));
    }
  }
  return out;
}
