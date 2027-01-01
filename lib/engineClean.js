// lib/engineClean.js: the calculation settings a workspace may keep (companies.engine). Pure; the server cleans every save with it.
//
// Only what the owner set is kept. The Settings page used to save the whole set, the untouched defaults with it, so a workspace that once
// changed its price per kW also froze that day's electricity tariff, buy-back rules and loan terms, and no later correction of a default
// reached it (2026-12-28). A value outside its range is brought inside it; one that is not a number is left out, so the default applies.
import { defaultEngineSettings } from "@voltmira/engine";
import { cleanOfferTerms } from "./offerTerms.js";

export const ENGINE_BOUNDS = {
  costPerKw: [200, 5000], batteryCost: [0, 100000], batteryCostPerKwh: [0, 5000], baseYield: [400, 2500], opexPct: [0, 10], horizon: [5, 40],
  subsidyAmountMdl: [0, 10000000], quoteValidityDays: [1, 365],
  mdDayRateMdl: [0.5, 30], mdNightRateMdl: [0.5, 30], financeRatePct: [0, 60], financeTermYears: [1, 30], uaFitUah: [0, 100], uaFeedAfterUah: [0, 100],
  roVatPct: [0, 40], roRegulatedRon: [0, 5], roSupplyRon: [0, 5], roExportRon: [0, 10], roAfterRon: [0, 10],
};
export const BAND_BOUNDS = { ym: [0.5, 1.5], degr: [0, 5], infl: [-5, 25] };
const WHOLE = new Set(["horizon", "quoteValidityDays", "financeTermYears"]);
// worked out by the app, never a workspace's choice
const NOT_KEPT = ["fx", "tariffRules", "selfModel", "roRule", "useShares", "subsidyAmountRon"];

const within = (v, [lo, hi]) => (v === "" || v == null || !Number.isFinite(Number(v)) ? null : Math.min(hi, Math.max(lo, Number(v))));

export function cleanEngine(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const e = { ...raw };
  for (const k of NOT_KEPT) delete e[k];
  for (const [k, b] of Object.entries(ENGINE_BOUNDS)) {
    if (!(k in e)) continue;
    const v = within(e[k], b);
    if (v == null) delete e[k]; else e[k] = WHOLE.has(k) ? Math.round(v) : v;
  }
  // the three cases are read together, so they are kept whole or not at all
  if ("bands" in e) {
    const def = defaultEngineSettings().bands;
    if (e.bands && typeof e.bands === "object") {
      e.bands = Object.fromEntries(Object.entries(def).map(([band, d]) => [band, Object.fromEntries(Object.entries(d).map(([k, dv]) => {
        const v = BAND_BOUNDS[k] ? within(e.bands[band]?.[k], BAND_BOUNDS[k]) : null;
        return [k, v == null ? dv : v];
      }))]));
    } else delete e.bands;
  }
  if ("offerTerms" in e) {
    const terms = cleanOfferTerms(e.offerTerms);
    if (terms) e.offerTerms = terms; else delete e.offerTerms;
  }
  return e;
}
