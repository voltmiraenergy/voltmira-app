// lib/offerInput.js — the engine input of an offer that was sent: its frozen
// snapshot, with the battery derived from the frozen bill of materials and,
// for an offer issued since tariff rules are versioned, the export price of
// the rule it was issued under (snapshot.tariff, lib/tariffRules.js). An
// offer issued before that has no snapshot.tariff and computes exactly as it
// always did (lib/tariffSnapshot.test.js holds both to it). Pure.
import { bomHasBattery } from "./quoteInput.js";

export function offerQuoteInput(snapshot) {
  // an offer sent with the installer's own price (snapshot.priceIsTotal) has the battery inside that price
  const s = { ...(snapshot || {}), bomHasBattery: !!snapshot?.priceIsTotal || bomHasBattery(snapshot?.bom) };
  const feed = Number(snapshot?.tariff?.feedOverride);
  if (feed > 0) s.feedOverride = feed;
  // the rule's price month by month (offers since 2026-12-28); the engine reads it with the month by month method only
  if (Array.isArray(snapshot?.tariff?.feedMonthly)) s.feedMonthly = snapshot.tariff.feedMonthly;
  return s;
}

/** What the client's page says about the tariff an offer was issued under, or null. */
export function offerTariffNote(snapshot) {
  const t = snapshot?.tariff;
  if (!t || !(Number(t.feedOverride) > 0)) return null;
  return { operator: t.operator, version: t.version, effectiveFrom: t.effectiveFrom, exportMdlPerKwh: t.exportMdlPerKwh ?? null, source: t.source || "" };
}
