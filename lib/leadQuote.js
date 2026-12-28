// lib/leadQuote.js — what a lead already tells us, as the start of its quote. Pure, no I/O (lib/actions.js createProjectFromLead).
//
// The size: what the client was shown on the estimate page, else what their note asks for ("vrea 6 kW + baterie"), else the bill divided by
// the tariff. With none of the three the quote opens with no size: a made-up household (4,200 kWh a year) used to be written on the quote as
// if the client had said it. The address, e-mail, phone and note always come along, also when the sun data or the map cannot be reached.
import { sizeSystemKw } from "./leadSizing.js";

const num = (v) => { const n = Number(String(v ?? "").replace(",", ".")); return Number.isFinite(n) && n > 0 ? n : null; };

/** The size and the battery a note asks for: { kw, battery, battKwh }. "6 kW", "10,5 kw", "baterie", "battery 10 kWh", "аккумулятор". */
export function wishFromNote(note) {
  const s = String(note || "");
  const kw = /(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:kwp|kw|квт|квтп)(?![\p{L}])/iu.exec(s);
  const battery = /bateri|acumulator|batter|storage|аккумулятор|батаре|акумулятор/iu.test(s);
  const kwh = battery ? /(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{1,2})?)\s*(?:kwh|квт[·*. ]?ч|квт[·*. ]?год)(?![\p{L}])/iu.exec(s) : null;
  const k = kw ? num(kw[1]) : null, b = kwh ? num(kwh[1]) : null;
  return { kw: k && k >= 0.5 && k <= 500 ? k : null, battery, battKwh: b && b <= 200 ? b : null };
}

/** kWh a year from a monthly bill in the market's currency; null without one (never an invented household). */
export function consFromBill(bill, priceEur, perEur) {
  const b = num(bill), p = num(priceEur);
  if (!b || !p) return null;
  return Math.round(Math.min(300000, Math.max(300, ((b / (Number(perEur) || 1)) * 12) / p)));
}

/**
 * @param {object} lead        a leads row
 * @param {object} a
 * @param {number} a.priceEur  the price the quote starts with (lib/startingPriceServer.js)
 * @param {number} a.perEur    the market's currency per euro, today
 * @param {{lat:number, lon:number}|null} [a.place]
 * @param {number|null} [a.yieldPerKwp]
 * @returns {{ kw: number|null, cons: number|null, batt: boolean, battKwh: number|null, notes: string, client_email: string, address: string, from: "estimate"|"note"|"bill"|null }}
 */
export function quoteFromLead(lead, { priceEur, perEur, yieldPerKwp = null } = {}) {
  const l = lead || {};
  const wish = wishFromNote(l.note);
  const est = l.estimate && typeof l.estimate === "object" ? l.estimate : {};
  const cons = num(est.consKwh) ? Math.round(num(est.consKwh)) : consFromBill(l.monthly_bill, priceEur, perEur);
  const shown = num(est.kw);
  // no sun data today: Moldova's planning yield (engine baseYield 1,100) is enough to pick a size the installer will look at anyway
  const byBill = cons ? sizeSystemKw(cons, Number(yieldPerKwp) > 0 ? yieldPerKwp : 1100) : null;
  const kw = shown || wish.kw || byBill;
  const contact = [l.phone ? `Tel: ${String(l.phone).trim()}` : "", String(l.note || "").trim()].filter(Boolean).join("\n");
  return {
    kw: kw ? Math.round(kw * 100) / 100 : null, cons,
    batt: wish.battery, battKwh: wish.battery ? wish.battKwh : null,
    notes: contact.slice(0, 4000), client_email: String(l.email || "").trim().slice(0, 200), address: String(l.address || "").trim().slice(0, 300),
    from: shown ? "estimate" : wish.kw ? "note" : byBill ? "bill" : null,
  };
}
