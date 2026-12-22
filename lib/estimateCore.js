// lib/estimateCore.js — the free solar estimate for a homeowner: address and
// monthly bill in, recommended system and honest payback bands out. Geocode ->
// real PVGIS yield for that roof -> the same engine as the paid product.
// Shared by the public estimator (app/api/estimate) and the lead assistant
// (lib/leadAgent.js), so the website widget and the chat can never quote
// different numbers for the same house.
import { getSolarYield, geocode, memoryCache } from "@voltmira/engine/pvgis";
import { quote, defaultEngineSettings, MARKETS, FX, amortizedMonthlyPayment } from "@voltmira/engine";
import { economics, roundValue, roundYears, scenarioSet, SITE_KINDS, ECON_VERSION } from "@voltmira/engine/economics";
import { moneyPrices } from "./economicsPrices.js";
import { annualConsFromBill, sizeSystemKw, yearKwhFromMonthlyBill } from "./leadSizing.js";
import { analysisConfidence } from "./confidence.js";
import { parsePeriods, consumptionFromBills } from "./billPeriods.js";

// Retail electricity price (EUR/kWh) used to value self-consumption, per market,
// plus the display currency. The price is the market's own default (engine MARKETS), the very one a quote made
// from this estimate starts with (lib/actions.js), so a bill read here gives the same kWh there: a second,
// lower Moldovan price once made the quote's consumption 29% smaller than the estimate's.
export const MARKET_CFG = {
  RO: { price: MARKETS.RO.defaultPrice, currency: "RON" },
  MD: { price: MARKETS.MD.defaultPrice, currency: "MDL" },
  UA: { price: MARKETS.UA.defaultPrice, currency: "UAH" },
  DE: { price: 0.32, currency: "EUR" },
};

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;

// Cache resilient enough that a DB hiccup can't fail a public estimate.
export function dbCache(admin) {
  const TTL = 30 * 24 * 3600 * 1000;
  return {
    async get(k) {
      try {
        const { data } = await admin.from("pvgis_cache").select("value, created_at").eq("key", k).single();
        if (!data) return null;
        if (Date.now() - new Date(data.created_at).getTime() > TTL) return null;
        return data.value;
      } catch { return null; }
    },
    async set(k, v) {
      try { await admin.from("pvgis_cache").upsert({ key: k, value: v, created_at: new Date().toISOString() }); }
      catch { /* best-effort */ }
    },
  };
}

/**
 * A place the client picked from the address suggestions: used as it is when it lies in Moldova or Romania. The house
 * itself when the street part carries a number ("Strada Ceucari 2/4, Chișinău"), else the street.
 * @returns {{ lat, lon, display, kind } | null}
 */
export function pickedPlace(address, lat, lon) {
  const la = Number(lat), lo = Number(lon);
  if (lat == null || lon == null || lat === "" || lon === "" || !Number.isFinite(la) || !Number.isFinite(lo)) return null;
  if (la < 43.5 || la > 48.5 || lo < 20 || lo > 30.5) return null;
  const street = String(address || "").split(",")[0];
  return { lat: Math.round(la * 1e6) / 1e6, lon: Math.round(lo * 1e6) / 1e6, display: String(address || "").trim(), kind: /\d/.test(street) ? "house" : "road" };
}

/**
 * The roof direction and tilt the visitor chose, made safe: PVGIS takes the tilt from the horizontal (0 flat, 90 a wall) and the
 * azimuth from south (0 south, -90 east, 90 west, 180 north). Anything else falls back to the estimate's own default, a south
 * facing roof at 35 degrees, and says it did.
 * @returns {{ angle: number, aspect: number, given: boolean }}
 */
export function cleanOrientation(angle, aspect) {
  const blank = (v) => v == null || v === "";
  const a = Number(angle), s = Number(aspect);
  const okA = !blank(angle) && Number.isFinite(a) && a >= 0 && a <= 90;
  const okS = !blank(aspect) && Number.isFinite(s) && s >= -180 && s <= 180;
  return { angle: okA ? Math.round(a) : 35, aspect: okS ? Math.round(s) : 0, given: okA || okS };
}

// the fallback when neither a cache nor a database client is given: one per server process
const processCache = memoryCache();

export class EstimateError extends Error {
  constructor(code, message, status) { super(message); this.code = code; this.status = status; }
}

/**
 * The place and its sun: an address (or the pin the client picked) to coordinates, then PVGIS's yield for that roof's tilt and
 * direction. The estimate and the quote check both start here, so they always read the same sun for the same roof.
 * @returns {{ g: object, ori: {angle:number, aspect:number, given:boolean}, precision: "house"|"street"|"area",
 *   yieldPerKwp: number, monthlyShape: number[], variability: object|null, losses: object|null }}
 * @param {string|null} [a.mounting] "free" or "building" (engine/pvgis.js MOUNTING_PLACES), when the caller knows how the panels are mounted
 * @param {object} [a.cache] where PVGIS answers are kept: a cache with get and set. Without one, the answers go to the database through `admin`
 *   (the public estimate's rounded-coordinate cache), and without that to this process's memory. The consumer routes that must not touch the
 *   live database (lib/assessRoute.js) pass their own.
 * @throws {EstimateError} no_address | not_found (anything else, a PVGIS or geocoder failure, passes through)
 */
export async function sunFor({ address, lat = null, lon = null, angle = null, aspect = null, mounting = null, admin, cache = null }) {
  const addr = String(address || "").trim().slice(0, 200);
  if (!addr) throw new EstimateError("no_address", "Enter an address.", 400);
  // the place the client picked from the suggestions (inside Moldova or Romania), else the geocoder's best match for the text
  const g = pickedPlace(addr, lat, lon) || await geocode(addr, { email: process.env.GEOCODER_EMAIL });
  if (!g) throw new EstimateError("not_found", "We couldn't find that address, try adding the city.", 404);
  const ori = cleanOrientation(angle, aspect);
  // `mounting` ("free" or "building", engine/pvgis.js MOUNTING_PLACES) is sent only when the caller knows it; PVGIS's default is free-standing
  const sun = await getSolarYield(g.lat, g.lon, { angle: ori.angle, aspect: ori.aspect, ...(mounting ? { mounting } : {}), cache: cache || (admin ? dbCache(admin) : processCache) });
  // how exact the place is: "house" or "building" is the house itself, "road" the street, anything else the town
  const precision = ["house", "building", "residential", "detached", "apartments"].includes(g.kind) ? "house" : g.kind === "road" ? "street" : "area";
  return { g, ori, precision, ...sun };
}

/**
 * @param {{ address: string, bill?: number, country?: string, admin: object, periods?: string }} a
 *   `periods`: the electricity bills the person confirmed, "2026-01-01:2026-01-31:420;..." (start:end:kWh). When given they replace
 *   the monthly bill: a year of them is the measured year (and month by month), fewer are an estimate of one, and the answer says which.
 * @returns the estimate (see app/api/estimate for the shape)
 * @throws {EstimateError} no_address | not_found | upstream | periods_invalid | periods_overlap | period_length | period_kwh | ...
 */
export async function estimateSavings({ address, bill, kwh, country = "RO", admin, monthlyPayment = false, lat = null, lon = null, angle = null, aspect = null, periods = null, kind = "residential" }) {
  const addr = String(address || "").trim().slice(0, 200);
  const cc = String(country || "RO").toUpperCase();
  if (!addr) throw new EstimateError("no_address", "Enter an address.", 400);
  const cfg = MARKET_CFG[cc] || MARKET_CFG.RO;
  const mkt = MARKETS[cc] || MARKETS.RO;
  const fx = FX[cfg.currency] || 1;
  // Moldova's prices come from the tariff register (lib/economicsPrices.js), the same day rate the offer check turns a bill into kWh with,
  // so one bill gives one year's use in both (2026-12-22); the other markets keep the engine's market price
  const siteKindEarly = SITE_KINDS.includes(kind) ? kind : "residential";
  const mdPrices = cc === "MD" ? moneyPrices({ market: "MD", currency: cfg.currency, kind: siteKindEarly }) : null;
  const priceEur = mdPrices ? mdPrices.base.retailDirect / fx : cfg.price;
  // a monthly use in kWh instead of a bill: priced at the market's own tariff, as the lead assistant does
  const kwhRaw = parseFloat(kwh);
  const billRaw = parseFloat(bill) > 0 ? parseFloat(bill) : kwhRaw > 0 ? Math.round(kwhRaw * priceEur * fx) : NaN;

  // confirmed bills, checked before any network call: a list that overlaps or makes no sense is refused, never repaired
  let fromBills = null;
  if (periods != null && String(periods).trim() !== "") {
    const parsed = parsePeriods(periods);
    const used = parsed.ok ? consumptionFromBills(parsed.list) : parsed;
    if (!used.ok) throw new EstimateError(used.code, "These bills cannot be used together (" + used.code + ").", 400);
    fromBills = used;
  }

  try {
    // 1) address -> coordinates, and 2) real PVGIS yield for that roof: the direction and tilt the visitor gave, else south at
    //    35° (a sensible residential default)
    const { g, ori, precision, yieldPerKwp, monthlyShape, variability, losses } = await sunFor({ address: addr, lat, lon, angle, aspect, admin });

    // 3) derive annual consumption from the monthly bill (or a typical household),
    //    and 4) size the system to roughly cover it — lib/leadSizing.js, so this
    //    stays identical to how lib/actions.js sizes the same lead later if it's
    //    converted into a project.
    const annualCons = fromBills ? Math.min(2_000_000, Math.max(200, fromBills.annualKwh)) : (mdPrices && billRaw > 0
      ? Math.min(30000, Math.max(800, yearKwhFromMonthlyBill(billRaw, mdPrices.base.retailDirect)))
      : annualConsFromBill(billRaw, cfg.price, fx));
    const recommendedKw = sizeSystemKw(annualCons, yieldPerKwp);
    // the quick estimate sizes a home (2 to 15 kW); a larger use is said to be larger, not silently cut to fit
    const uncappedKw = Math.round((annualCons / yieldPerKwp) * 2) / 2;

    // 5) run the SAME engine as the paid product
    const E = defaultEngineSettings();
    const p = {
      kw: recommendedKw, price: cfg.price, cons: annualCons, batt: false,
      market: cc in MARKETS ? cc : "RO",
      yieldOverride: yieldPerKwp, monthlyYieldShape: monthlyShape,
      // a measured year of bills drives self-consumption month by month
      ...(fromBills?.monthly ? { useMonthly: true, consMonthly: fromBills.monthly } : {}),
    };
    const q = quote(p, E);
    const pb = (x) => (x.payback == null ? null : round1(x.payback));

    // The money. Moldova runs on the shared financial model (engine/economics.js), the very calculation the homepage quick check and the
    // independent check on /verify use, so one house gets one set of figures wherever it is asked about: energy flows first, then what
    // each is worth at the register's prices, then the payback as a range, with direct use an illustrative scenario (never measured here).
    // The other markets keep the engine's own estimate until their rules are in the register; the evidence block says which one ran.
    const siteKind = SITE_KINDS.includes(kind) ? kind : "residential";
    const shared = mdPrices;
    const useArg = fromBills && fromBills.monthly ? { monthly: fromBills.monthly } : { kwhYear: annualCons };
    /** The financial figures of one size, from the model that applies to this market. */
    const figures = (qq, kw) => {
      const e = qq.e;
      if (!shared) {
        return {
          coversPct: annualCons > 0 ? Math.min(100, Math.round(((e.self * e.prod0) / annualCons) * 100)) : 0, exportKwh: Math.round(e.prod0 * (1 - e.self)),
          year1: { eur: Math.round(e.year1), local: Math.round(e.year1 * fx) }, payback: { pess: pb(qq.p), expc: pb(e), opti: pb(qq.o) }, self: e.self, econ: null,
        };
      }
      const ec = economics({ kwp: kw, yieldPerKwp, shape: monthlyShape, use: useArg, kind: siteKind, prices: shared.base, capex: e.cost * fx, opexPct: E.opexPct });
      const c = ec.scenarios.central, v = roundValue(c.value, cfg.currency);
      return {
        coversPct: annualCons > 0 ? Math.min(100, Math.round((c.flows.onSite / annualCons) * 100)) : 0, exportKwh: Math.round(c.flows.totals.x),
        year1: { eur: Math.round(v.total / fx), local: v.total },
        payback: { pess: roundYears(ec.scenarios.worst.payback), expc: roundYears(c.payback), opti: roundYears(ec.scenarios.best.payback) },
        self: c.flows.selfShare, econ: ec,
      };
    };
    const main = figures(q, recommendedKw);

    // Three sizes side by side, same engine and same sun, only the size changes: a smaller system, the recommendation and a
    // larger one. Doing nothing is the fourth choice, and `baseline` is what it costs.
    const half = (v) => Math.round(v * 2) / 2;
    const sizes = [...new Set([Math.max(1, half(recommendedKw * 0.6)), recommendedKw, Math.min(30, half(recommendedKw * 1.4))])];
    const options = sizes.map((kw) => {
      const qq = kw === recommendedKw ? q : quote({ ...p, kw }, E);
      const e = qq.e;
      const f = kw === recommendedKw ? main : figures(qq, kw);
      return {
        kw, role: kw === recommendedKw ? "recommended" : kw < recommendedKw ? "smaller" : "larger",
        prodKwh: Math.round(e.prod0),
        // the share of your use the panels cover directly, and the surplus that goes back to the grid
        coversPct: f.coversPct,
        exportKwh: f.exportKwh,
        cost: { eur: Math.round(e.cost), local: Math.round(e.cost * fx) },
        year1: f.year1,
        payback: f.payback,
      };
    });
    const billGiven = !!fromBills || parseFloat(bill) > 0 || kwhRaw > 0;
    const measured = fromBills?.basis === "bills_year";

    return {
      location: g.display,
      lat: g.lat, lon: g.lon,
      precision,
      market: cc, marketName: mkt.name, scheme: mkt.scheme,
      currency: cfg.currency,
      yieldPerKwp: Math.round(yieldPerKwp),
      recommendedKw,
      annualConsKwh: Math.round(annualCons),
      prodKwh: Math.round(q.e.prod0),
      // the year's production month by month, January first (PVGIS's own monthly shape for this roof)
      monthlyKwh: (Array.isArray(monthlyShape) && monthlyShape.length === 12 ? monthlyShape : Array(12).fill(1)).map((f) => Math.round((q.e.prod0 * f) / 12)),
      cost: { eur: Math.round(q.e.cost), local: Math.round(q.e.cost * fx) },
      annualSavings: main.year1,
      payback: main.payback,
      orientation: ori,
      options,
      // what doing nothing costs: this year's electricity at today's tariff
      baseline: { annualLocal: Math.round(annualCons * priceEur * fx), annualEur: Math.round(annualCons * priceEur) },
      // everything the numbers rest on, so each one can be traced (and checked) rather than trusted
      evidence: {
        asOf: new Date().toISOString().slice(0, 10),
        sun: {
          source: "PVGIS", api: "5.2", yieldPerKwp: Math.round(yieldPerKwp), angle: ori.angle, aspect: ori.aspect, systemLossPct: losses?.system ?? 14,
          db: variability?.db || null, years: variability?.years || null, sdPct: variability?.sdPct ?? null,
        },
        bands: Object.fromEntries(["pess", "expc", "opti"].map((k) => [k, { yield: E.bands[k].ym, degradationPct: E.bands[k].degr, tariffGrowthPct: E.bands[k].infl }])),
        tariff: shared
          ? { scheme: mkt.scheme, retail: round2(shared.base.retailDirect), export: round2(shared.base.exportMonthly.reduce((a, b) => a + b, 0) / 12), currency: cfg.currency }
          : { scheme: mkt.scheme, retail: round2(cfg.price * fx), export: round2(mkt.feed * fx), currency: cfg.currency },
        cost: { eurPerKw: E.costPerKw, kind: "assumption" },
        consumption: {
          annualKwh: Math.round(annualCons),
          basis: fromBills ? fromBills.basis : parseFloat(bill) > 0 ? "bill" : kwhRaw > 0 ? "kwh" : "default",
          ...(fromBills ? { bills: fromBills.bills, months: fromBills.months, coverageDays: fromBills.coverageDays } : {}),
        },
        // the share of the solar energy the estimate puts to use at home. Hourly data does not exist here, so it is an assumption: shown, not
        // hidden. On the shared model (Moldova) it comes from three illustrative direct-use scenarios, with the range they give; on the engine's
        // own estimate (other markets) it is one propensity that none of the three scenarios changes.
        selfUse: shared
          ? { pct: Math.round(main.self * 100), range: [Math.round(main.econ.scenarios.worst.flows.selfShare * 100), Math.round(main.econ.scenarios.best.flows.selfShare * 100)],
              useShares: (({ worst, central, best }) => [worst.directShare, central.directShare, best.directShare])(scenarioSet({ kind: siteKind })).map((v) => Math.round(v * 100)), kind: "assumption", model: "flows" }
          : { pct: Math.round(q.e.self * 100), kind: "assumption", model: "propensity" },
        model: shared ? { name: "flows", calc: ECON_VERSION, property: siteKind } : { name: "engine" },
        sizing: { recommendedKw, uncappedKw, capped: uncappedKw > recommendedKw && recommendedKw >= 15 },
      },
      confidence: analysisConfidence({
        // twelve months with a gap are an estimate of a year, so they are counted as eleven; a typed monthly bill is one month
        billMonths: fromBills ? (measured ? fromBills.months : Math.min(fromBills.months, 11)) : billGiven ? 1 : 0,
        profile: measured ? "measured" : "estimated", orientationKnown: ori.given, place: precision,
      }),
      // an indicative loan payment, only where the offer shows financing (the caller decides)
      ...(monthlyPayment ? {
        monthly: (() => {
          const eur = amortizedMonthlyPayment(q.e.cost, E.financeRatePct, E.financeTermYears);
          return eur > 0 ? { eur: Math.round(eur), local: Math.round(eur * fx), years: E.financeTermYears, ratePct: E.financeRatePct } : null;
        })(),
      } : {}),
      savingsMonthly: { eur: Math.round(main.year1.eur / 12), local: Math.round(main.year1.local / 12) },
    };
  } catch (e) {
    if (e instanceof EstimateError) throw e;
    const err = new EstimateError("upstream", "The sun-data service is busy — try again in a moment.", 502);
    err.detail = String(e && e.message || e);
    throw err;
  }
}
