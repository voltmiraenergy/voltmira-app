// lib/roScheme.js: the words for how a market credits exported energy. A Romanian offer frozen before the rules of January 2027 was computed
// with the 1:1 credit and keeps saying so; every other offer names the scheme in force. Pure.
import { creditsAtRetail } from "@voltmira/engine";

/** The lib/i18n.js key for an offer's export scheme. @param {string} market @param {object} E the offer's engine settings (or its public assumptions) */
export function marketKey(market, E) {
  const m = String(market || "RO").toUpperCase();
  return "market_" + m.toLowerCase() + (creditsAtRetail(m, E) ? "_old" : "");
}
