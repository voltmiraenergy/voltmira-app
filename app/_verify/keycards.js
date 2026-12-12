// app/_verify/keycards.js: "the numbers that matter". Eight cards above the full review form: the price, the size of the panels, the inverter
// and the battery, the type of system, and what the offer promises (production, saving, payback). Each says where its value came from (read
// on a page, with the printed words; typed by the person; or not in the offer; or, with several documents, that they disagree). They follow
// the form: a correction made below shows here.
// Everything goes in with textContent.
import { el, clear, formatter } from "./dom.js";
import { offerTotals } from "../../lib/offerModel.js";
import { yearsWord } from "../../lib/plural.js";

/** Two or more documents gave different values, and none is chosen yet: the card says so, and never shows a total of the lines instead. */
const disputed = (f) => !!f && Array.isArray(f.conflict) && f.conflict.length > 1 && (f.value == null || f.value === "");

/** The eight cards: [label key, the Field (or null), unit, fallback value from the lines]. */
function cardsOf(o, kwh) {
  const tt = offerTotals(o);
  const cur = (o.currency && o.currency.value) || "";
  const usable = o.stated.batteryKwhUsable;
  const bat = usable.value != null || disputed(usable) ? usable : o.stated.batteryKwhNominal;
  return [
    ["kc_price", o.stated.priceTotal, cur, tt.linesTotal],
    ["kc_kwp", o.stated.dcKwp, "kWp", tt.dcKwp.value],
    ["kc_ac", o.stated.acKw, "kW", tt.acKw.value],
    ["kc_battery", bat, kwh, tt.batteryKwh.value],
    ["kc_topology", null, "", null],
    ["kc_kwh", o.claims.annualKwh, kwh, null],
    ["kc_save", o.claims.annualSavings, cur, null],
    ["kc_payback", o.claims.paybackYears, "", null],
  ];
}

/**
 * @param {HTMLElement} root
 * @param {object} o  the offer being reviewed
 * @param {{ t: Function, lang: string, onFix?: Function }} ctx
 */
export function renderKeyCards(root, o, { t, lang, onFix }) {
  const fmt = formatter(lang);
  clear(root);
  if (!o) return;
  el("h3", "vh3", root, t("kc_h"));
  const grid = el("div", "kc-grid", root);
  for (const [key, f, unit, fromLines] of cardsOf(o, t("un_kwh"))) {
    const card = el("div", "kc", grid);
    el("span", "kc-l", card, t(key));
    let value, src = null, quote = "";
    if (key === "kc_topology") {
      value = o.topology && o.topology !== "unknown" ? t("tp_" + o.topology) : null;
      src = value ? t("kc_set") : null;
    } else if (disputed(f)) {
      value = null;
      src = t("kc_conflict_s", { n: f.conflict.length });
    } else if (f && f.value != null) {
      const yrs = key === "kc_payback" ? " " + yearsWord(f.value, t, lang) : "";
      value = `${fmt(f.value)} ${unit}`.trim() + yrs;
      const s = f.source || {};
      if (s.kind === "user") src = t("kc_typed");
      else if (s.kind === "proposal" || s.kind === "scan") {
        // with several documents, the card names the one the value was read in
        const doc = s.doc && (o.documents || []).length > 1 ? (o.documents.find((d) => d.id === s.doc) || {}).name : null;
        src = doc ? t(s.page ? "kc_read_doc" : "kc_read_doc_file", { doc, n: s.page }) : s.page ? t("kc_read", { n: s.page }) : t("kc_read_file");
        quote = s.quote || "";
      }
    } else if (fromLines != null) {
      value = `${fmt(fromLines)} ${unit}`.trim();
      src = t("kc_lines");
    } else value = null;
    el("b", "kc-v" + (value == null ? " kc-none" : ""), card, value == null ? t(disputed(f) ? "kc_conflict" : "kc_missing") : value);
    if (src) el("span", "kc-s", card, src);
    if (quote) el("span", "kc-q", card, quote);
  }
  if (onFix) {
    const b = el("button", "blink kc-fix", root, t("kc_fix"));
    b.type = "button";
    b.addEventListener("click", onFix);
  }
}
