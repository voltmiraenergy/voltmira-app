// app/p/[code]/offerFigures.js — every figure of the client's offer, worked out once for both of its forms: the PDF
// (PrintSheet.jsx) and the web offer (page.jsx). The two must never disagree, so neither computes a figure of its own.
//
// Nothing here calculates a new financial result: the money comes from the engine's output frozen with the proposal
// (quote.bands, quote.parts, quote.year1, quote.cost); this file only reads it, splits the price into the payment
// stages (whole local units, so the stages add up to the total exactly) and takes VAT out of a VAT-inclusive price.
// Equipment facts come from the maker's catalogue for that exact model, else the installer's own words, never a
// guess; a warranty length only where the catalogue verified it. Financing only when the installer entered a
// monthly instalment for this quote: the engine's 9% / 10-year default is a placeholder, not an offer.
//
// Plain data only (strings, numbers, arrays): the components draw it. Text in the offer's language (./text.js).
import { moneyFormatter, numFor } from "../../../lib/money.js";
import { t } from "../../../lib/i18n.js";
import { isPlaceholderTitle } from "../../../lib/quoteTitle.js";
import { fmtDate } from "../../../lib/tz.js";
import { SOLAR_SEASON, effectiveConsumption, creditsAtRetail } from "@voltmira/engine";
import { designCheck, registerMatch } from "../../../lib/designCheck.js";
import { kindLabel, localSpec } from "../../../lib/quoteAnalysis.js";
import { termsFor, warrantyTable, inverterFacts, productOf } from "../../../lib/offerTerms.js";
import { scheduleOf, splitAmounts } from "../../../lib/milestones.js";
import { compassLabel } from "../../../lib/roofLayout.js";
import { ppt, kwhUnit, kwUnit, panelsN } from "./text.js";

export const LOCS = { en: "en-IE", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

export function offerFigures({ code = "", company = {}, inputs = {}, quote: q, lang = "ro", sentAt = null, bom = [], roofOrientation = null,
  roofPlanes = null, vatRatePct = 0, options = [], paySchedule = null, terms = null, photos = {}, fx = null, now = Date.now() }) {
  const loc = LOCS[lang] || LOCS.en;
  // Lei for a Moldovan installer at the rate frozen with the proposal (lib/money.js); decimals with a comma.
  const fmt = moneyFormatter({ currency: company.currency, lang, fx });
  const nf = numFor(lang);
  const p = (k, v) => ppt(k, lang, v);
  const E = q.assumptions || {};
  const hz = q.horizon;
  const bands = q.bands;
  const kw = Number(inputs.kw) || 0;
  const kwU = kwUnit(lang);
  const kwhU = kwhUnit(lang);
  const kwp = `${nf(kw, 2)}\u00a0${lang === "ru" || lang === "uk" ? "кВт" : "kWp"}`;
  const kwh = (v) => `${Math.round(v).toLocaleString(loc)}\u00a0${kwhU}`;

  const rowsE = bands.expc.rows || [];
  const lifeNet = rowsE.length ? rowsE[rowsE.length - 1] : 0;
  const mSave = q.year1 / 12;
  const loan = Number(inputs.loan) || 0;
  const loanNet = mSave - loan;

  const consEff = Math.max(0, Number(effectiveConsumption(inputs)) || 0);
  const priceY = Number(inputs.price) || 0;
  const inflPct = Number(E.bands?.expc?.infl ?? 0);
  const degrPct = Number(E.bands?.expc?.degr ?? 0.5);

  // ---- what the client is buying: the real parts when a bill of materials exists. Never the unit cost: the BOM
  // carries the installer's purchase price and margin (lib/proposalPublic.js strips them).
  // the installer's labour line (their cost of the job) is never listed to the client, even in the installer's own preview
  const lines = (Array.isArray(bom) ? bom : []).filter((l) => (Number(l.qty) || 0) > 0 && l.kind !== "labour");
  const battKwh = inputs.batt ? (Number(inputs.battKwh) || 0) : 0;
  // the panels the mounting holds, so a set priced per kWp reads as one set for them ("1 set, pentru 14 panouri")
  const panelCount = lines.filter((l) => l.kind === "panel").reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const items = lines.map((l) => {
    const pr = productOf(l);
    // the maker's catalogue for this exact model, else the installer's own words for it
    const cat = pr ? (l.kind === "panel" ? [pr.watt ? `${pr.watt} W` : "", pr.eff ? p("g_eff", { e: nf(pr.eff, 1) }) : ""]
      : l.kind === "inverter" ? [pr.kw ? `${nf(pr.kw, 1)} ${kwU} AC` : "", pr.type === "hybrid" ? p("g_hybrid") : pr.type === "string" ? p("g_string") : "", pr.phases === 3 ? p("g_ph3") : pr.phases === 1 ? p("g_ph1") : ""]
        : l.kind === "battery" ? [pr.kwh ? `${nf(pr.kwh, 2)} ${kwhU}` : "", pr.chem || ""]
          : [localSpec(pr.type || l.spec || "", lang)]).filter(Boolean).join(", ") : "";
    const warranty = pr && pr.warrantyYears > 0 && pr.warrantyVerified !== false ? pr.warrantyYears : null;
    // the starter equipment (lib/supplierCatalog.js autoBom, lib/quoteOptions.js catalogBom) counts mounting per kWp of the
    // system it holds: shown as one set for the panels ("1 set, pentru 14 panouri"), or for the power when no panel line
    // names them ("1 set, pentru 6,60 kWp"), never as "× 6.6" pieces
    const perKwp = l.kind === "mounting" && kw > 0 && Math.abs(Number(l.qty) - Math.round(kw * 10) / 10) < 1e-9;
    return {
      kind: l.kind, label: kindLabel(l.kind, lang), name: [l.brand, l.model].filter(Boolean).join(" ").trim() || localSpec(l.spec, lang),
      spec: cat || localSpec(l.brand || l.model ? l.spec : "", lang), fromCat: !!cat, qty: Number(l.qty), qtyText: perKwp ? p("g_mount_set", { p: (panelCount > 0 ? panelsN(panelCount, lang) : kwp).replace(/ /g, "\u00a0") }) : `× ${Number(l.qty)}`, warranty,
      photo: pr ? photos?.[pr.photoUrl] || null : null, photoUrl: pr?.photoUrl || null, productUrl: pr?.productUrl || null,
    };
  });

  // ---- the technical summary, from the quoted equipment where it says so; otherwise "to be confirmed" (null), never a guess
  // with the roof's strings frozen in the offer (lib/proposalSnapshot.js roofWiring), the checks run on them; an offer sent
  // before they were kept has none, and keeps its even split
  const dc = designCheck({ bom: lines, kw, battKwh, consKwh: consEff, market: inputs.market, roof: inputs.roofWiring && typeof inputs.roofWiring === "object" ? inputs.roofWiring : null });
  // AC power: every inverter of the order, each from the datasheet register, else the maker's catalogue for that exact model (the
  // same source the equipment list prints "6,0 kW AC" from); one with neither leaves it "to be confirmed", never the line's own
  // words or a guess
  const invLines = lines.filter((l) => l.kind === "inverter");
  const unitAc = (l) => { const m = registerMatch(l, "inverter"); return Number(m && m.status === "exact" ? m.entry.rating : productOf(l)?.kw) || 0; };
  const acKw = invLines.length && invLines.every((l) => unitAc(l) > 0)
    ? invLines.reduce((s, l) => s + unitAc(l) * Math.max(1, Math.round(Number(l.qty) || 0)), 0) : null;
  const ratio = acKw > 0 ? kw / acKw : null;
  const panelQty = lines.filter((l) => l.kind === "panel").reduce((s, l) => s + (Number(l.qty) || 0), 0);
  const inv = inverterFacts(lines);
  const orient = roofOrientation ? `${Math.round(roofOrientation.tiltDeg)}°, ${compassLabel(roofOrientation.azimuthDeg, lang)}`
    : Array.isArray(roofPlanes) && roofPlanes.length > 1 ? t("pdf_orient_varies", lang) : null;
  const config = inv && (inv.phases || inv.hybrid != null)
    ? [inv.phases === 3 ? p("g_ph3") : inv.phases === 1 ? p("g_ph1") : "", inv.hybrid === true ? p("g_hybrid") : inv.hybrid === false ? p("g_string") : ""].filter(Boolean).join(", ")
    : null;
  const sysType = battKwh > 0 ? p("q4_hybrid") : p("q4_ongrid");
  const yieldUsed = Math.round(Number(q.yieldPerKwp) || Number(E.baseYield) || 0);
  const pvgis = !!inputs.yieldOverride;

  // ---- energy, month by month (PVGIS's own monthly shape when looked up)
  const shape = Array.isArray(inputs.monthlyYieldShape) && inputs.monthlyYieldShape.length === 12 ? inputs.monthlyYieldShape : SOLAR_SEASON;
  const shapeSum = shape.reduce((a, b) => a + (Number(b) || 0), 0) || 1;
  const prodMonthly = shape.map((f) => (q.prod0 * (Number(f) || 0)) / shapeSum);
  const consMonthly = (inputs.useMonthly && Array.isArray(inputs.consMonthly) && inputs.consMonthly.length === 12)
    ? inputs.consMonthly.map((v) => Number(v) || 0) : new Array(12).fill(consEff / 12);
  const selfPct = Math.round((q.self || 0) * 100);
  const selfKwh = (q.self || 0) * q.prod0;
  const fromSolar = Math.min(selfKwh, consEff);
  const coverPct = consEff > 0 ? Math.round((fromSolar / consEff) * 100) : 0;
  // an offer worked out month by month says itself what is sold and bought, the battery's losses taken off; an older one has only the share
  const en = q.energy?.model === 2 ? q.energy : null;
  const expKwh = en ? Math.max(0, en.exported) : Math.max(0, q.prod0 - selfKwh);
  const impKwh = en ? Math.max(0, en.imported) : Math.max(0, consEff - fromSolar);
  const expPct = q.prod0 > 0 ? Math.round((expKwh / q.prod0) * 100) : 0;
  // the engine's split of the expected case (bill reduction, export payments, upkeep); absent from an older response
  const parts = q.parts && q.parts.year1 && q.parts.total ? q.parts : null;
  const isMD = inputs.market === "MD";
  // where the first year's exports have one price of their own to show: Moldova, and Romania under the rules of 2027
  const pricedExport = (isMD && inputs.tariffMode !== "differentiated") || (inputs.market === "RO" && !creditsAtRetail("RO", E));
  const expPrice = parts && pricedExport && expKwh > 0 && parts.year1.export > 0 ? fmt.perKwh(parts.year1.export / expKwh) : null;

  // ---- the three scenarios: what changes, and what each gives (first-year savings = the first year's cash position
  // minus the investment's, both from the engine's own rows)
  const SC = [["pess", "q4_cons"], ["expc", "q4_expc"], ["opti", "q4_opti"]].map(([k, labelKey]) => {
    const b = bands[k], par = E.bands?.[k] || {};
    const rows = b.rows || [];
    const dy = Math.round((Number(par.ym ?? 1) - 1) * 100);
    return {
      k, label: p(labelKey), dashed: k !== "expc",
      yld: dy === 0 ? p("q4_sc_ref") : `${dy > 0 ? "+" : "−"}${Math.abs(dy)}%`,
      degr: p("q4_pyr", { n: nf(Number(par.degr ?? 0), 1) }), infl: p("q4_pyr", { n: nf(Number(par.infl ?? 0), 1) }),
      save1: rows.length ? rows[0] + q.cost : null, payback: b.payback, net: rows.length ? rows[rows.length - 1] : null,
    };
  });

  // ---- dates: the offer was issued when its link was made; valid for the company's window from then
  const validityDays = E.quoteValidityDays || 30;
  const validBase = sentAt ? new Date(sentAt).getTime() : now;
  const validTs = validBase + validityDays * 864e5;
  const validUntil = fmtDate(new Date(validTs), loc);
  const issuedOn = fmtDate(new Date(validBase), loc);
  const headline = isPlaceholderTitle(inputs.title) ? t("pdf_auto_title", lang, { kw: nf(kw, 1) }) : inputs.title;
  const ref = code ? p("pv_ref", { c: code }) : "";

  // ---- VAT: prices are VAT-inclusive (lib/invoiceMath.js); a 0 rate (not VAT-registered) shows no VAT line
  const vatRate = Math.max(0, Number(vatRatePct) || 0);
  const vatEur = vatRate > 0 ? q.cost - q.cost / (1 + vatRate / 100) : 0;

  // ---- the payment schedule, split in whole local units so the stages add up to the shown total exactly
  const sched = scheduleOf(paySchedule);
  const totalLocal = Math.round(fmt.toLocal(q.cost));
  const stageAmts = splitAmounts(totalLocal * 100, sched.steps.map((s) => s.pct)).map((m) => fmt.fromLocal(m / 100));

  const scope = termsFor(terms, lang);
  const wRows = warrantyTable(lines, { installYears: Number(company?.installWarrantyYears) || 0, lang });
  const opts = (Array.isArray(options) ? options : []).filter((o) => Number(o?.kw) > 0);

  return {
    loc, fmt, nf, kw, kwU, kwhU, kwp, kwh, E, hz, bands, rowsE, lifeNet, mSave, loan, loanNet,
    consEff, priceY, inflPct, degrPct, lines, battKwh, items, many: items.length > 6,
    dc, acKw, ratio, panelQty, inv, orient, config, sysType, yieldUsed, pvgis,
    prodMonthly, consMonthly, selfPct, selfKwh, coverPct, expKwh, expPct, impKwh, parts, isMD, expPrice,
    SC, validityDays, validTs, validUntil, issuedOn, headline, ref, vatRate, vatEur, sched, stageAmts, scope, wRows, opts,
  };
}
