// lib/assessEnergy.js — what this roof should make, and whether the system suits the home's use. All of it ESTIMATED (a model of the sun
// plus assumptions), never measured, and said so.
//
//   energy.production  the production the proposal claims against PVGIS for this roof, inside the engine's planning band (0.92 to 1.08),
//                      as the brief's production difference, (claim - independent estimate) / independent estimate x 100; month by month and
//                      by season; and, when the roof's tilt or direction is not known, across the roofs that are possible (south, east-west,
//                      nearly flat) instead of one assumed roof
//   energy.sizing      the year's production against the year's use
//   energy.dcac        the panels' size against the inverter's, as a stated fact; and energy.clipping, the energy lost above the
//                      inverter's rating, when PVGIS's hourly curve is available
//
// The limits are the product's own planning assumptions (engine/engine.js bands, lib/quoteCheck.js LIMITS), written beside the rule.
import { record, input, note, missing } from "@voltmira/engine/evidence";
import { defaultEngineSettings } from "@voltmira/engine";
import { DCAC_RANGE, clipLossPct } from "./clipping.js";
import { round, pvgisSource } from "./assessCommon.js";

/**
 * A claim over the band's top needs a clarification, and well over it (more than 10 %) a stronger one; neither is a verdict, because the band is a planning
 * assumption around one typical year, not a limit of physics (system losses, tilt, bifacial modules and trackers all move a legitimate figure). Up to 15 %
 * under the bottom is cautious.
 */
export const PRODUCTION_LIMITS = { claimSlack: 0.10, lowSlack: 0.15 };
/** Production above 110 % of the year's use leaves a surplus worth asking about; under 30 % the system is small for the use. */
export const SIZING_LIMITS = { over: 1.10, small: 0.30 };

const sunInputs = (sun) => [
  input("PVGIS yield for this roof", round(sun.yieldPerKwp, 0), "kWh/kWp/year", "public_data", { place: sun.place || null, angle: sun.angle, aspect: sun.aspect }),
];

/** Seasons as the months they hold (1 to 12): winter is December to February. */
export const SEASONS = { winter: [12, 1, 2], spring: [3, 4, 5], summer: [6, 7, 8], autumn: [9, 10, 11] };

/** The year's expected production spread over the months by PVGIS's monthly shape (12 weights summing to 12), and the seasons' sums. */
export function monthlyExpected(expectedKwh, shape) {
  if (!Array.isArray(shape) || shape.length !== 12) return null;
  const months = shape.map((w) => (expectedKwh * w) / 12);
  const seasons = Object.fromEntries(Object.entries(SEASONS).map(([k, ms]) => [k, ms.reduce((a, m) => a + months[m - 1], 0)]));
  return { months, seasons };
}

/** The brief's production difference: (the installer's estimate - the independent estimate) / the independent estimate x 100. */
export const productionDifferencePct = (claimed, independent) => (claimed == null || !(independent > 0) ? null : ((claimed - independent) / independent) * 100);

/** The mounting notes: what PVGIS was asked for, and how close that is to the offer's mounting. */
function mountingNotes(sun) {
  const m = sun.mounting || "unknown";
  if (m === "roof_integrated") return [note("as_mounting_integrated")];
  if (m === "roof") return [note("as_mounting_roof")];
  if (m === "ground") return [];
  return [note("as_mounting_unknown")];
}

export function assessEnergy(ctx) {
  const { sys, sun, use } = ctx;
  const out = [];
  const E = defaultEngineSettings().bands;
  const kwp = sys.dc.value;
  const needSun = [], needSize = [];
  if (!sun) needSun.push(missing("site_address", "you", null));
  if (kwp == null) needSize.push(missing("dc_capacity", "proposal", "q_equipment"));

  // ---- production
  {
    const rule = {
      id: "energy.production",
      formula: "expected = DC kWp x PVGIS yield; planning band = expected x 0.92 to 1.08; production difference (%) = (installer estimate - independent estimate) / independent estimate x 100; when the roof's tilt or direction is not known, the band runs from the lowest possible roof's expected x 0.92 to the highest's x 1.08; months by PVGIS's monthly shape",
      parameters: { low: E.pess.ym, high: E.opti.ym, ...PRODUCTION_LIMITS },
    };
    if (needSun.length || needSize.length) {
      out.push(record({ dimension: "energy", id: "energy.production", code: "prod_incomplete", status: "incomplete", outcome: "attention", rule, inputs: sys.dc.inputs.filter(Boolean), missing: [...needSun, ...needSize], questions: needSize.length ? [{ code: "q_equipment" }] : [] }));
    } else {
      const yieldKwp = sun.yieldPerKwp;
      const expected = kwp * yieldKwp;
      // the roofs that are possible when the tilt or the direction is not known: the band covers all of them
      const cases = sun.range && Array.isArray(sun.range.cases) && sun.range.cases.length ? sun.range.cases.map((c) => ({ ...c, expectedKwh: kwp * c.yieldPerKwp })) : null;
      const lowest = cases ? Math.min(...cases.map((c) => c.expectedKwh)) : expected, highest = cases ? Math.max(...cases.map((c) => c.expectedKwh)) : expected;
      const low = lowest * E.pess.ym, high = highest * E.opti.ym;
      const claimed = sys.claims.annualKwh;
      const per = monthlyExpected(expected, sun.monthlyShape);
      let code, outcome;
      if (claimed == null) { code = "prod_no_claim"; outcome = "attention"; }
      else if (claimed > high * (1 + PRODUCTION_LIMITS.claimSlack)) { code = "prod_far_above"; outcome = "attention"; }
      else if (claimed > high) { code = "prod_above"; outcome = "attention"; }
      else if (claimed < low * (1 - PRODUCTION_LIMITS.lowSlack)) { code = "prod_below"; outcome = "attention"; }
      else { code = "prod_in_range"; outcome = "ok"; }
      const inputs = [...sys.dc.inputs.filter(Boolean), ...sunInputs(sun), input("planning band", [E.pess.ym, E.opti.ym], "", "assumption", { basis: "method" })];
      if (cases) for (const c of cases.filter((x) => !(x.angle === sun.angle && x.aspects.length === 1 && x.aspects[0] === sun.aspect))) inputs.push(input(`PVGIS yield, ${c.key} roof`, round(c.yieldPerKwp, 0), "kWh/kWp/year", "public_data", { angle: c.angle, aspect: c.aspects }));
      if (sys.claims.fields.annualKwh) inputs.push(sys.claims.fields.annualKwh);
      out.push(record({
        dimension: "energy", id: "energy.production", code, status: "estimated", outcome, inputs, rule,
        result: {
          expectedKwh: round(expected, 0), range: [round(low, 0), round(high, 0)], claimedKwh: claimed, unit: "kWh/year",
          vsExpectedPct: claimed == null ? null : round((claimed / expected - 1) * 100, 0),
          // the brief's formula, against the roof the sun was read for (the same figure as vsExpectedPct)
          differencePct: claimed == null ? null : round(productionDifferencePct(claimed, expected), 0),
          specificYield: round(yieldKwp, 0), claimedSpecificYield: claimed == null ? null : round(claimed / kwp, 0),
          kwp: round(kwp, 2), kwpSource: sys.dc.source,
          monthlyKwh: per ? per.months.map((v) => round(v, 0)) : null,
          seasonsKwh: per ? Object.fromEntries(Object.entries(per.seasons).map(([k, v]) => [k, round(v, 0)])) : null,
          orientation: cases ? {
            angleGiven: !!sun.angleGiven, aspectGiven: !!sun.aspectGiven,
            cases: cases.map((c) => ({ key: c.key, angle: c.angle, aspects: c.aspects, yieldPerKwp: round(c.yieldPerKwp, 0), expectedKwh: round(c.expectedKwh, 0), differencePct: claimed == null ? null : round(productionDifferencePct(claimed, c.expectedKwh), 0) })),
            expectedRange: [round(lowest, 0), round(highest, 0)],
          } : null,
          mounting: sun.mounting || "unknown", pvgisMounting: sun.pvgisMounting || "free",
        },
        assumptions: [
          note("as_planning_band", { low: E.pess.ym, high: E.opti.ym }),
          ...(cases ? [note("as_orientation_range", { angle: sun.angle, aspect: sun.aspect })] : (sun.angleGiven === false || sun.aspectGiven === false || !sun.orientationGiven) && !(sun.angleGiven && sun.aspectGiven) ? [note("as_orientation_default", { angle: sun.angle, aspect: sun.aspect })] : []),
          ...mountingNotes(sun),
        ],
        limitations: [note("no_shading_model"), note("pvgis_typical_year", { lossPct: sun.losses && sun.losses.system != null ? sun.losses.system : 14 }), ...(claimed != null ? [note("yearly_claim_only")] : [])],
        sources: [pvgisSource(sun)],
        questions: code === "prod_no_claim" ? [{ code: "q_prod_missing" }] : ["prod_above", "prod_far_above", "prod_below"].includes(code) ? [{ code: "q_prod_basis", params: { claimed, low: round(low, 0), high: round(high, 0) } }] : [],
      }));
    }
  }

  // ---- sizing against the year's use
  {
    const rule = { id: "energy.sizing", formula: "coverage = expected production / the year's use", parameters: { ...SIZING_LIMITS } };
    const useKwh = use.kwhYear;
    if (needSun.length || needSize.length || useKwh == null) {
      out.push(record({
        dimension: "energy", id: "energy.sizing", code: "size_incomplete", status: "incomplete", outcome: "attention", rule, inputs: sys.dc.inputs.filter(Boolean),
        missing: [...needSun, ...needSize, ...(useKwh == null ? [missing("annual_use", "you", null)] : [])],
      }));
    } else {
      const expected = kwp * sun.yieldPerKwp;
      const cover = expected / useKwh;
      const code = cover > SIZING_LIMITS.over ? "size_over" : cover < SIZING_LIMITS.small ? "size_small" : "size_ok";
      out.push(record({
        dimension: "energy", id: "energy.sizing", code, status: "estimated", outcome: code === "size_over" ? "attention" : "ok",
        inputs: [...sys.dc.inputs.filter(Boolean), ...sunInputs(sun), input("annual use", round(useKwh, 0), "kWh/year", use.grade || "user_entered", use.basis === "meter" ? { basis: "meter" } : {})],
        rule, result: { expectedKwh: round(expected, 0), useKwh: round(useKwh, 0), coveragePct: round(cover * 100, 0), range: [round(cover * E.pess.ym * 100, 0), round(cover * E.opti.ym * 100, 0)], unit: "kWh/year" },
        assumptions: [...(use.monthly ? [] : [note("as_flat_use")]), ...(use.basis === "bill" ? [note("as_use_from_bill")] : [])],
        limitations: use.hourly ? [] : [note("no_hourly_data")], sources: [pvgisSource(sun)],
        questions: code === "size_over" ? [{ code: "q_size_over", params: { coveragePct: round(cover * 100, 0) } }] : [],
      }));
    }
  }

  // ---- DC to AC
  {
    const ac = sys.ac.value;
    if (kwp != null && ac != null && ac > 0) {
      const ratio = kwp / ac;
      const code = ratio > DCAC_RANGE[1] ? "dcac_high" : ratio < DCAC_RANGE[0] ? "dcac_low" : "dcac_ok";
      out.push(record({
        dimension: "energy", id: "energy.dcac", code, status: "validated", outcome: code === "dcac_high" ? "attention" : "ok",
        inputs: [...sys.dc.inputs.filter(Boolean), ...sys.ac.inputs.filter(Boolean)],
        rule: { id: "energy.dcac", formula: "DC/AC = DC kWp / inverter AC kW; usual range read without a question: 1.0 to 1.6", parameters: { range: DCAC_RANGE } },
        result: { ratio: round(ratio, 2), dcKwp: round(kwp, 2), acKw: round(ac, 2), range: DCAC_RANGE },
        questions: code === "dcac_high" ? [{ code: "q_dcac", params: { ratio: round(ratio, 2) } }] : [],
      }));
      // the energy lost above the inverter's rating, from PVGIS's hourly curve when it is there
      const loss = ctx.clipping ? clipLossPct(ctx.clipping, ac / kwp) : null;
      if (loss) {
        out.push(record({
          dimension: "energy", id: "energy.clipping", code: loss.pct >= 5 ? "clip_notable" : loss.pct < 0.05 ? "clip_none" : "clip_small", status: "estimated", outcome: loss.pct >= 5 ? "attention" : "ok",
          inputs: [...sys.dc.inputs.filter(Boolean), ...sys.ac.inputs.filter(Boolean), input("PVGIS hourly clipping curve", round(loss.pct, 1), "%", "public_data")],
          rule: { id: "energy.clipping", formula: "energy lost = share of the year's hourly production above the inverter's AC rating, read on PVGIS's hourly curve at AC kW per kWp", parameters: { acPerKwp: round(ac / kwp, 3) } },
          result: { lossPct: round(loss.pct, 1), floor: loss.below },
          assumptions: [note("as_one_weather_year")], limitations: [note("clipping_first_year")], sources: ctx.sun ? [pvgisSource(ctx.sun)] : [],
        }));
      }
    }
  }
  return out;
}
