// lib/leadProject.js: what a contact already told you, turned into the fields of an offer (2026-12-26).
//
// It used to be all or nothing: when the map did not know the address or the sun data was down, the offer came back
// empty and the client's address and bill were lost with it. Now each piece is kept on its own: the address as typed,
// its place when the map finds it, the roof's own yield when PVGIS answers, their phone and note, and a size from the
// estimate they saw, their note or their bill (lib/leadQuote.js; with the average yield from Settings when the place has
// none). Never throws.
import { powerPatch } from "./panelSizing.js";
import { quoteFromLead } from "./leadQuote.js";
import { batteryFor } from "./quoteOptions.js";

/**
 * @param {object} lead   a leads row
 * @param {{ price: number, fx: number, baseYield: number, locate: Function, sun: Function, bom: Function, system?: {kw: number, batt?: boolean, cons?: number}|null }} d
 *   price EUR/kWh and fx of the market; locate(address) -> {lat, lon}|null; sun(lat, lon) -> {yieldPerKwp, monthlyShape};
 *   system: a saved template, when the offer starts from one: its power and battery instead of a size from the bill
 * @returns {Promise<object>} project columns; `kw` only when there was something to size it from
 */
export async function fieldsFromLead(lead, { price, fx, baseYield, locate, sun, bom, system = null }) {
  const out = {};
  const address = String(lead?.address || "").trim();
  if (address) out.address = address;
  const email = String(lead?.email || "").trim();
  if (email) out.client_email = email.slice(0, 160);

  // a lead with no place has lat/lon null, and Number(null) is 0: that is the Gulf of Guinea, which PVGIS refuses
  let lat = lead?.lat == null ? NaN : Number(lead.lat), lon = lead?.lon == null ? NaN : Number(lead.lon);
  if ((!Number.isFinite(lat) || !Number.isFinite(lon)) && address) {
    const g = await Promise.resolve().then(() => locate(address)).catch((e) => { console.error("[lead->project] address not placed:", e?.message || e); return null; });
    lat = g ? Number(g.lat) : NaN; lon = g ? Number(g.lon) : NaN;
  }
  let own = 0;
  if (Number.isFinite(lat) && Number.isFinite(lon)) {
    out.lat = lat; out.lon = lon;
    const y = await Promise.resolve().then(() => sun(lat, lon)).catch((e) => { console.error("[lead->project] no sun data:", e?.message || e); return null; });
    if (y?.yieldPerKwp > 0) {
      own = y.yieldPerKwp;
      out.yield_per_kwp = Math.round(own);
      out.monthly_yield_shape = Array.isArray(y.monthlyShape) ? y.monthlyShape : null;
    }
  }
  // what the client was shown on the estimate page, else what their note asks for ("6 kW + baterie"), else their bill (lib/leadQuote.js).
  // With none of the three the offer has no size yet: a made-up household used to be written on it as if they had said it
  const q = quoteFromLead(lead, { priceEur: price, perEur: fx, yieldPerKwp: own || baseYield });
  if (q.notes) out.notes = q.notes;
  if (Number(system?.kw) > 0) {
    out.kw = Number(system.kw); out.batt = !!system.batt;
    if (out.batt && Number(system.battKwh) > 0) out.batt_kwh = Number(system.battKwh);
    out.cons = q.cons || Number(system.cons) || 5000;
    return out;
  }
  if (q.cons) out.cons = q.cons;
  if (!q.kw) return out;
  out.kw = q.kw;
  if (q.batt) { out.batt = true; out.batt_kwh = q.battKwh || batteryFor(q.cons || 5000); return out; }
  out.bom = bom(out.kw);
  // the size is what those panels add up to (10 x 440 W is 4.4 kW, not the 4.5 asked for), as everywhere in the editor
  Object.assign(out, powerPatch(out.bom));
  return out;
}
