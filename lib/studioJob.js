// lib/studioJob.js — what a Workshop job costs, makes and saves, at the workspace's own settings.
//
// The Workshop worked with the engine's defaults and a fixed exchange rate, so the same system had one price in Quotes and another here,
// and a job linked to a quote still showed its own made-up price (2026-12-28). A job is now read as a quote row (lib/quoteInput.js) and
// priced with the settings the layout hands down; a job linked to a quote takes the quote's price and yield.
//
// Pure: `ws` is { engine, quotes } as studio/layout.jsx builds it.
import { simulate, MARKETS, FX, defaultEngineSettings, creditsAtRetail, romanianExport } from "@voltmira/engine";
import { rowToQuoteInput } from "./quoteInput.js";
import { startingPrice } from "./retailPrice.js";

// Base specific yield (kWh/kWp/yr) for an optimal plane (~35° south), PVGIS-SARAH3 ballpark per market. Every Workshop surface derives its
// yield from this × the site's roof factor, so the annex, P50/P90 and the job can never give three production numbers for the same system.
// UA: central Ukraine (Kyiv ~1,200; the south is higher).
export const OPTIMAL_YIELD = { MD: 1250, RO: 1300, UA: 1200 };

/** The yield used for a job (kWh/kWp/yr): the linked quote's own, else the market's best plane × the roof factor measured on site. */
export function jobYield(job, ws) {
  const q = Number(ws?.quotes?.[job?.projectId]?.yield);
  if (q > 0) return Math.round(q);
  const base = OPTIMAL_YIELD[job?.market] || OPTIMAL_YIELD.MD;
  const f = Number(job?.roofFactor);
  return Math.round(base * (f > 0 ? f : 1));
}

// What the Workshop itself filled in for a new job until 2026-12-28 (EUR/kWh): nobody typed these.
const OLD_PRICE = { MD: [0.185, 0.18], UA: [0.185, 0.21], RO: [0.185, 0.21] };
/** The price somebody typed for a job (EUR/kWh); null when there is none or the Workshop filled it in. */
export function typedPrice(job) {
  const v = Number(job?.price), market = MARKETS[job?.market] ? job.market : "MD";
  return v > 0 && !(OLD_PRICE[market] || []).some((x) => Math.abs(x - v) < 0.0005) ? v : null;
}
/** The price (EUR/kWh) of a job: the one typed, else the tariff in force where the job is. */
export function jobPrice(job, ws) {
  const market = MARKETS[job?.market] ? job.market : "MD";
  const v = typedPrice(job);
  if (v) return v;
  return startingPrice(market, { address: job?.address, title: job?.name, rules: ws?.engine?.tariffRules, fx: ws?.engine?.fx });
}

/** The engine input of a job, by the same rules as a quote's. `yieldKwh` overrides the yield (the P90 case). */
export function jobInput(job, ws, { yieldKwh, price } = {}) {
  const E = ws?.engine || defaultEngineSettings();
  const batt = (+job?.batteryKwh || 0) > 0;
  return rowToQuoteInput({
    market: MARKETS[job?.market] ? job.market : "MD", address: job?.address, title: job?.name, created_at: null,
    kw: +job?.kw || 0, price: price ?? jobPrice(job, ws), cons: +job?.cons || 0, batt, batt_kwh: batt ? +job.batteryKwh : 0,
    yield_per_kwp: yieldKwh ?? jobYield(job, ws),
  }, E);
}

/** The expected case of a job (engine simulate). */
export const jobSim = (job, ws, opts) => simulate(jobInput(job, ws, opts), ws?.engine || defaultEngineSettings(), "expc");

/** The contract value of a job (EUR): the linked quote's price, else the workspace's price per kW for its size. */
export function jobCost(job, ws) {
  const q = Number(ws?.quotes?.[job?.projectId]?.cost);
  return q > 0 ? q : jobSim(job, ws).grossCost;
}

/** One kWh of the job's output to the client (EUR): used at home at the retail price, the rest at what the market pays for it. */
export function kwhValue(job, ws) {
  const mkt = MARKETS[job?.market] || MARKETS.MD, E = ws?.engine || defaultEngineSettings();
  const sim = jobSim(job, ws), input = jobInput(job, ws);
  const price = input.price;
  const sold = sim.prod0 > 0 && sim.energy?.model === 2 ? sim.energy.exported / sim.prod0 : 1 - sim.self;
  return sim.self * price + sold * (creditsAtRetail(input.market, E) ? price : Number(input.feedOverride) || (input.market === "RO" ? romanianExport(price, E).credit : mkt.feed));
}

/** Lei or hryvnia per euro for a job's market. */
export const localRate = (market, ws) => {
  const cur = market === "RO" ? "RON" : market === "UA" ? "UAH" : "MDL";
  return Number(ws?.engine?.fx?.[cur]) > 0 ? Number(ws.engine.fx[cur]) : FX[cur];
};
