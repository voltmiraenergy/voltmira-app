// lib/assessOffer.js — the independent, preliminary assessment of a confirmed offer.
//
// What goes in: the offer the person confirmed (lib/offerModel.js), the sun for the roof (the caller fetches it: lib/estimateCore.js
// sunFor), what the person said about their home (use, supplier, how the home is used by day), and optionally the technical values they
// typed. What comes out: EVIDENCE RECORDS (engine/evidence.js), each with a status, an outcome, its inputs and their grades, its
// formula, result, sources, assumptions, limitations and what is missing; the dimensions kept apart (never one score); the questions to
// ask the installer; what was not assessed; and how much evidence the whole rests on.
//
// It is deterministic: no AI, no database, no network. The same inputs give the same assessment, and every record is validated before
// it is returned (a record that claimed more than its inputs allow would be a bug, not a result).
//
// It is a PRELIMINARY screening. It is not a certification, an approval or a design verification, and nothing here may say it is.
import { validateRecords, tally } from "@voltmira/engine/evidence";
import { PROFILES, SITE_KINDS, ECON_VERSION } from "@voltmira/engine/economics";
import { normalizeOffer } from "./offerModel.js";
import { registerFor, OPERATORS } from "./tariffRegister.js";
import { analysisConfidence } from "./confidence.js";
import { yearKwhFromMonthlyBill } from "./leadSizing.js";
import { systemOf, round } from "./assessCommon.js";
import { assessArith } from "./assessArith.js";
import { assessScope } from "./assessScope.js";
import { assessEnergy } from "./assessEnergy.js";
import { assessFinancial } from "./assessFinancial.js";
import { assessTechnical } from "./assessTechnical.js";
import { assessOutage } from "./assessOutage.js";
import { assessTerms } from "./assessTerms.js";
import { buildQuestions } from "./assessQuestions.js";
import { addFindingFieldsAll } from "./findingFields.js";
import { fieldSummary } from "./fieldState.js";
import { ELEC_VERSION } from "@voltmira/engine/electrical";

/**
 * 2 (2026-12-11): every record carries its finding fields (observed, expected, method, confidence, severity, review), and the assessment the states of the offer's fields.
 * 3 (2026-12-13): production month by month, by season and across the roof directions that are possible when they are not known; the
 * mounting sent to PVGIS; a smart meter's hours reach the hourly path; the money's sensitivity to the price and to the use at home, the
 * system with and without its battery, and the gross saving apart from the net benefit.
 */
export const ASSESSMENT_VERSION = 3;
/** The dimensions, in the order the page shows them. Each is judged on its own: an offer can be sound on the energy and thin on the evidence. */
export const DIMENSIONS = ["document", "energy", "financial", "outage", "technical", "evidence", "price", "register"];

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
/** Twelve monthly totals of a measured hourly year (the hours counted from 1 January, as engine/flows.js counts them). */
const monthsOfHours = (h) => { const out = []; let i = 0; for (const d of DAYS) { let s = 0; for (let k = 0; k < d * 24; k++, i++) s += h[i]; out.push(s); } return out; };
const num = (v, lo, hi) => { const n = typeof v === "string" ? Number(v.replace(/\s/g, "").replace(",", ".")) : Number(v); return v !== "" && v != null && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
const text = (v, max) => String(v ?? "").trim().slice(0, max);

/** What the caller sent about the home, made safe. Anything blank is "not given", never zero. */
export function cleanInput(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const site = r.site && typeof r.site === "object" ? r.site : {};
  const use = r.use && typeof r.use === "object" ? r.use : {};
  const tech = r.tech && typeof r.tech === "object" ? r.tech : null;
  const monthly = Array.isArray(use.monthly) && use.monthly.length === 12 ? use.monthly.map((x) => num(x, 0, 1e6)) : null;
  // a smart meter's year, hour by hour (lib/meterFile.js, read in the browser): 8,760 figures in kWh, each a sane hour for a home or a business
  const hourly = Array.isArray(use.hourly) && use.hourly.length === 8760 ? use.hourly.map((x) => num(x, 0, 1e4)) : null;
  const cleanBlock = (o, keys) => Object.fromEntries(keys.map((k) => [k, num(o && o[k], -1000, 1e6)]).filter(([, v]) => v != null));
  return {
    site: {
      market: ["MD", "RO"].includes(String(site.market || "MD").toUpperCase()) ? String(site.market || "MD").toUpperCase() : "MD",
      operator: OPERATORS.includes(site.operator) ? site.operator : null,
      profile: Object.keys(PROFILES).includes(site.profile) ? site.profile : null,
      kind: SITE_KINDS.includes(site.kind) ? site.kind : "residential",
      address: text(site.address, 200),
    },
    use: {
      kwhYear: num(use.kwhYear, 100, 5e6), billMonth: num(use.billMonth, 1, 1e7),
      monthly: monthly && monthly.every((x) => x != null) ? monthly : null,
      ...(hourly && hourly.every((x) => x != null) && hourly.some((x) => x > 0) ? { hourly } : {}),
      retailPerKwh: num(use.retailPerKwh, 0.01, 1000),
    },
    assumptions: { roundTrip: num(r.assumptions && r.assumptions.roundTrip, 0.5, 1) },
    tech: tech ? {
      module: cleanBlock(tech.module, ["voc", "vmp", "isc", "imp", "pmax", "tcVocPct", "tcVmpPct", "tcPmaxPct", "noct", "maxSystemV"]),
      inverter: cleanBlock(tech.inverter, ["maxDcV", "mpptMinV", "mpptMaxV", "maxInputA", "maxIscA", "maxDcKw", "acKw"]),
      layout: cleanBlock(tech.layout, ["modulesPerString", "stringsPerMppt", "mpptsUsed"]),
      design: cleanBlock(tech.design, ["coldC", "hotCellC"]),
    } : null,
  };
}

const rank = { problem: 3, attention: 2, ok: 1 };

/** The state of one dimension: the worst real finding, else ok when something was checked, else incomplete. Never merged with another. */
function dimensionState(records) {
  if (!records.length) return { state: "none", total: 0, incomplete: 0 };
  const real = records.filter((r) => r.status !== "incomplete");
  const worst = real.reduce((a, r) => (rank[r.outcome] > rank[a] ? r.outcome : a), "ok");
  return { state: real.length ? worst : "incomplete", total: records.length, incomplete: records.length - real.length };
}

/**
 * @param {object} i
 * @param {object} i.offer        the confirmed offer
 * @param {object} i.site         { market, operator, profile, address }
 * @param {object|null} i.sun     { yieldPerKwp, monthlyShape, angle, aspect, orientationGiven, place, precision, variability, losses }
 * @param {object} i.use          { kwhYear, billMonth, monthly, retailPerKwh }
 * @param {object|null} [i.tech]  { module, inverter, layout, design }
 * @param {object|null} [i.climate]   { tMinC, tMaxC, period, db } (context only)
 * @param {object|null} [i.clipping]  PVGIS hourly clipping curve
 * @param {string} [i.today]
 * @returns {{ ok: true, assessment: object } | { ok: false, code: "internal", problems: string[] }}
 */
export function assessOffer({ offer: rawOffer, site: rawSite, sun = null, use: rawUse, tech = null, assumptions = {}, climate = null, clipping = null, today = new Date().toISOString().slice(0, 10) }) {
  const offer = normalizeOffer(rawOffer);
  const sys = systemOf(offer);
  const site = { market: "MD", operator: null, profile: null, kind: "residential", address: "", ...(rawSite || {}) };
  const register = registerFor({ market: site.market, operator: site.operator, date: today });
  // a month's bill stands for the year at the price avoided (the person's own price, else the register's day rate), as the quick check does
  const retailForBill = (rawUse && rawUse.retailPerKwh) || (register && sys.currency === "MDL" ? register.retail.dayPerKwh : null);
  const sumOf = (a) => (Array.isArray(a) ? a.reduce((x, y) => x + (Number(y) || 0), 0) : null);
  // the year's use: the figure given, else the twelve measured months or the measured hours added up, else a month's bill spread over the year
  const kwhYear = (rawUse && rawUse.kwhYear) ?? (rawUse && rawUse.monthly ? sumOf(rawUse.monthly) : null) ?? (rawUse && rawUse.hourly ? sumOf(rawUse.hourly) : null)
    ?? (rawUse && rawUse.billMonth && retailForBill ? yearKwhFromMonthlyBill(rawUse.billMonth, retailForBill) : null);
  const hourly = (rawUse && Array.isArray(rawUse.hourly) && rawUse.hourly.length === 8760 && rawUse.hourly) || null;
  const use = {
    // measured hours are also measured months: when PVGIS's hours cannot be had, the money runs on those months
    kwhYear: kwhYear != null ? kwhYear : null, monthly: (rawUse && rawUse.monthly) || (hourly ? monthsOfHours(hourly) : null), hourly,
    source: hourly ? "meter" : rawUse && rawUse.monthly ? "months" : rawUse && rawUse.kwhYear == null && rawUse.billMonth ? "bill" : "year",
    retailPerKwh: (rawUse && rawUse.retailPerKwh) || null,
    // where the figure comes from (the grade stays the person's own either way: nothing here is verified by anyone)
    basis: hourly ? "meter" : rawUse && rawUse.kwhYear == null && !rawUse.monthly && !rawUse.hourly && rawUse.billMonth ? "bill" : "typed", grade: "user_entered",
  };
  const ctx = { offer, sys, site, sun, use, tech, climate, clipping, register, today, assumptions: assumptions || {} };

  // what each check found and expected, and its confidence, severity and review from the written rules (engine/evidence.js)
  const records = addFindingFieldsAll([...assessArith(ctx), ...assessScope(ctx), ...assessTerms(ctx), ...assessEnergy(ctx), ...assessFinancial(ctx), ...assessOutage(ctx), ...assessTechnical(ctx)]);
  const problems = validateRecords(records);
  if (problems.length) return { ok: false, code: "internal", problems };

  const by = Object.fromEntries(DIMENSIONS.map((d) => [d, records.filter((r) => r.dimension === d)]));
  const dimensions = Object.fromEntries(DIMENSIONS.map((d) => [d, dimensionState(by[d])]));

  const offerItems = [
    offer.lines.some((l) => l.category === "panel" && l.maker && l.model), offer.lines.some((l) => l.category === "inverter" && l.maker && l.model),
    ["warrantyPanelProductYears", "warrantyInverterYears"].some((k) => offer.terms[k].value != null), offer.lines.some((l) => l.lineTotal.value != null),
    ["annualKwh", "annualSavings", "paybackYears", "tariffPerKwh"].some((k) => offer.claims[k].value != null),
    Object.values(offer.scope).some((e) => e.status === "included"),
  ].filter(Boolean).length;
  const confidence = analysisConfidence({
    billMonths: use.monthly || use.hourly ? 12 : use.kwhYear != null ? 1 : 0, profile: use.monthly || use.hourly ? "measured" : "estimated", hourly: !!use.hourly, orientationKnown: !!(sun && sun.orientationGiven), place: sun ? sun.precision : null,
    equipmentVerified: false, tariffSpecific: !!register || use.retailPerKwh != null, offerItems,
  });

  return {
    ok: true,
    assessment: {
      version: ASSESSMENT_VERSION, asOf: today, market: site.market, currency: sys.currency, operator: site.operator,
      system: {
        dcKwp: round(sys.dc.value, 3), dcSource: sys.dc.source, acKw: round(sys.ac.value, 3), acSource: sys.ac.source,
        battery: sys.battery.present ? { nominalKwh: round(sys.battery.nominalKwh, 2), usableKwh: round(sys.battery.usableKwh, 2), usableIsAssumed: sys.battery.usableIsAssumed } : null,
        price: round(sys.price.value, 2), priceSource: sys.price.source, vat: sys.vat,
      },
      site: sun ? { place: sun.place || null, precision: sun.precision || null, orientationGiven: !!sun.orientationGiven, angle: sun.angle, aspect: sun.aspect, yieldPerKwp: round(sun.yieldPerKwp, 0) } : null,
      use: { kwhYear: round(use.kwhYear, 0), measured: !!(use.monthly || use.hourly), hourly: !!use.hourly, hourlyPath: !!(use.hourly && sun && sun.pvHourlyPerKwp), source: use.source, basis: use.basis },
      kind: site.kind, calc: { economics: ECON_VERSION, electrical: ELEC_VERSION }, origin: offer.origin,
      fields: fieldSummary(offer),
      records, dimensions, tally: tally(records), questions: buildQuestions(records, { battery: sys.battery.present || offer.topology === "hybrid" }),
      notAssessed: ["certification", "design_verification", "price_market", ...(records.some((r) => r.id.startsWith("tech.string.") && r.status !== "incomplete") ? [] : ["compatibility"])],
      confidence,
    },
  };
}
