// lib/startingPriceServer.js — SERVER only: the price a new quote starts with, from the tariff rules in force (lib/tariffStore.js) at today's
// rate (lib/fx.js). Never throws: with no rules or no rate, the code's own tariff and static rate apply (lib/retailPrice.js).
import { loadTariffRules } from "./tariffStore.js";
import { getFxRates } from "./fx.js";
import { startingPrice, isOldDefaultPrice } from "./retailPrice.js";

/** What startingPrice() needs from outside: { rules, fx }. */
export async function priceSources() {
  const [rules, fx] = await Promise.all([
    loadTariffRules().then((r) => r.rows).catch(() => undefined),
    getFxRates().then((r) => r.rates).catch(() => undefined),
  ]);
  return { rules, fx };
}

/** EUR/kWh for a new quote in a market, for the operator of its address. `saved`: a price kept earlier (a template's), used unless it is the old default. */
export async function newQuotePrice(market, where = {}, saved = null) {
  if (Number(saved) > 0 && !isOldDefaultPrice(market, saved)) return Number(saved);
  return startingPrice(market, { ...where, ...(await priceSources()) });
}
