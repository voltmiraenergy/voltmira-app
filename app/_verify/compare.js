// app/_verify/compare.js: up to three checked offers side by side (lib/offerCompare.js gives the rows). The offers are kept only in this
// browser tab (sessionStorage) until the tab is closed or the list is cleared; nothing is sent anywhere. Everything goes in with textContent.
import { el, clear } from "./dom.js";
import { formats } from "./facts.js";
import { compareOffers, MAX_COMPARE } from "../../lib/offerCompare.js";
import { yearsWord } from "../../lib/plural.js";

const KEY = "voltmira-compare";
export function loadCompare() { try { const v = JSON.parse(sessionStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v.slice(0, MAX_COMPARE) : []; } catch { return []; } }
function store(list) { try { sessionStorage.setItem(KEY, JSON.stringify(list)); return true; } catch { return false; } }
/** @returns {{ ok: true, n: number } | { ok: false, code: "full"|"storage" }} */
export function addToCompare(entry) {
  const list = loadCompare();
  if (list.length >= MAX_COMPARE) return { ok: false, code: "full" };
  list.push(entry);
  return store(list) ? { ok: true, n: list.length } : { ok: false, code: "storage" };
}
export function removeFromCompare(i) { const list = loadCompare(); list.splice(i, 1); store(list); return list.length; }
export function clearCompare() { store([]); }

/** The table. `onRemove(i)` takes an offer out of the comparison. */
export function renderCompare(root, { t, lang, onRemove }) {
  const { n0, n1 } = formats(lang);
  const kwh = t("un_kwh");
  clear(root);
  const entries = loadCompare();
  if (!entries.length) { el("p", "vtext", root, t("cp_empty")); return 0; }
  const { columns, sameHome, currencies } = compareOffers(entries);
  if (!sameHome) el("p", "vnote vnote-warn", root, t("cp_not_same_home"));
  if (currencies.length > 1) el("p", "vnote vnote-warn", root, t("cp_currencies"));
  // a figure the check computes and could not: too little data (a figure the offer states and does not: not given)
  const range = (r, unit = "") => (r && r[0] != null && r[1] != null ? t("as_to", { a: n0(r[0]), b: n0(r[1]) }) + (unit ? " " + unit : "") : t("as_st_incomplete"));
  const yrs = (r) => (r && r[0] != null ? t("as_to", { a: n1(r[0]), b: r[1] == null ? t("as_beyond_horizon", { years: 25 }) : n1(r[1]) }) + " " + yearsWord(r[1] == null ? r[0] : r[1], t, lang) : t("as_st_incomplete"));
  const v = (x, unit = "") => (x == null ? t("none") : `${n0(x)}${unit ? " " + unit : ""}`);
  const v1 = (x, unit = "") => (x == null ? t("none") : `${n1(x)}${unit ? " " + unit : ""}`);
  const ROWS = [
    ["cp_r_headline", (c) => t(c.headline, { problems: n0(c.problems), questions: n0(c.questions) })],
    ["cp_r_price", (c) => v(c.price, c.currency || "")],
    ["cp_r_perkwp", (c) => v(c.perKwp, c.currency || "")],
    ["cp_r_kwp", (c) => v1(c.dcKwp, "kWp")],
    ["cp_r_ac", (c) => v1(c.acKw, "kW")],
    ["cp_r_battery", (c) => v1(c.batteryKwh, kwh)],
    ["cp_r_claimed_kwh", (c) => v(c.claimedKwh, kwh)],
    ["cp_r_expected_kwh", (c) => range(c.expectedKwh, kwh)],
    ["cp_r_claimed_payback", (c) => (c.claimedPayback == null ? t("none") : `${n1(c.claimedPayback)} ${yearsWord(c.claimedPayback, t, lang)}`)],
    ["cp_r_payback", (c) => yrs(c.paybackRange)],
    ["cp_r_value", (c) => range(c.valueRange, c.currency || "")],
    ["cp_r_outage", (c) => (c.outage ? t("cp_out_" + c.outage.code) : t("none"))],
    ["cp_r_warranty", (c) => { const w = [c.warrantyPanel, c.warrantyInverter, c.workmanship]; const last = [...w].reverse().find((x) => x != null); return w.map((x) => (x == null ? "?" : n0(x))).join(" / ") + " " + yearsWord(last, t, lang); }],
    ["cp_r_scope", (c) => (c.scopeGaps == null ? t("none") : n0(c.scopeGaps))],
    ["cp_r_questions", (c) => t("cp_q_total", { n: n0(c.questions), all: n0(c.questionsAll) })],
  ];
  const wrap = el("div", "mini-wrap cp-wrap", root);
  const tb = el("table", "mini cp", wrap);
  const hr = el("tr", "", el("thead", "", tb));
  el("th", "", hr, "");
  columns.forEach((c, i) => {
    const th = el("th", "", hr);
    el("span", "cp-name", th, c.label || t("cp_offer_n", { n: i + 1 }));
    if (onRemove) { const b = el("button", "blink cp-rm", th, t("cp_remove")); b.type = "button"; b.addEventListener("click", () => onRemove(i)); }
  });
  const body = el("tbody", "", tb);
  for (const [key, f] of ROWS) {
    const tr = el("tr", "", body);
    el("th", "", tr, t(key));
    for (const c of columns) el("td", "", tr, f(c));
  }
  el("p", "fine", root, t("cp_note"));
  return columns.length;
}
