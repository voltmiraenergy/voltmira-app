// app/_verify/understood.js: Verify Phase 7, "what we understood". One plain sentence above the numbers of step 2, built from the offer as it
// stands (lib/clarify.js understoodOf): the panels, the inverter, the battery, the price, the seller and the place, each only when the
// documents give it. A second line says what comes next: how many questions about the home (at most three), or none. It follows the form:
// a correction made below shows here. Everything goes in with textContent.
import { el, clear, formatter } from "./dom.js";
import { understoodOf } from "../../lib/clarify.js";

/**
 * @param {HTMLElement} root
 * @param {object} offer   the offer being reviewed
 * @param {{ t: Function, lang: string, asked?: number|null }} ctx  asked: how many questions step 3 will put (null: not known yet)
 */
export function renderUnderstood(root, offer, { t, lang, asked = null }) {
  clear(root);
  const u = understoodOf(offer);
  const fmt = formatter(lang);
  const parts = [];
  if (u) {
    if (u.panels && u.panels.count != null && u.panels.watt != null && u.dcKwp != null) parts.push(t("un_panels", { n: fmt(u.panels.count), w: fmt(u.panels.watt), kwp: fmt(u.dcKwp) }));
    else if (u.dcKwp != null) parts.push(t("un_kwp", { kwp: fmt(u.dcKwp) }));
    if (u.inverters && u.inverters.kw != null) parts.push(u.inverters.count > 1 ? t("un_inverters", { n: fmt(u.inverters.count), kw: fmt(u.inverters.kw) }) : t("un_inverter", { kw: fmt(u.inverters.kw) }));
    if (u.batteryKwh != null) parts.push(t("un_battery", { kwh: fmt(u.batteryKwh) }));
    else if (u.topology === "on_grid") parts.push(t("un_no_battery"));
    if (u.price != null) parts.push(t(u.vatIncluded === true ? "un_price_vat" : u.vatIncluded === false ? "un_price_novat" : "un_price", { price: fmt(u.price), cur: u.currency || "" }).trim());
    if (u.seller) parts.push(t("un_seller", { seller: u.seller }));
    if (u.place) parts.push(t("un_place", { place: u.place }));
  }
  // nothing read about the system itself: the cards below say what is missing, and this says nothing
  if (!parts.length || (u.dcKwp == null && u.price == null)) { root.hidden = true; return; }
  root.hidden = false;
  el("p", "un-sum", root, t("un_lead", { what: parts.join(", ") }));
  if (asked != null) el("p", "fine un-next", root, asked > 0 ? t("un_next", { n: asked }) : t("un_next_none"));
}
