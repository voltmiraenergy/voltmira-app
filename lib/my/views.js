// lib/my/views.js: turning saved rows into what a page shows: dates and numbers in the person's language, a title for an analysis, a one-line
// summary, the recent-activity list. Pure functions of rows and a translator, so they are tested without a page.
import { analysisPath, propertyPath } from "./paths.js";

const LOCALE = { ro: "ro-RO", en: "en-GB", ru: "ru-RU" };
export const TZ = "Europe/Chisinau";

export function fmtDate(iso, lang) {
  if (iso == null || iso === "") return "";   // new Date(null) is 1 January 1970: a missing date is not a date
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const s = new Intl.DateTimeFormat(LOCALE[lang] || LOCALE.ro, { dateStyle: "medium", timeZone: TZ }).format(d);
  // Russian writes "г." (year) after the year; the sentences these dates sit in end with a full stop of their own, which would give "г.."
  return lang === "ru" ? s.replace(/\s*г\.$/u, "") : s;
}
export function fmtNum(n, lang, maxDigits = 1) {
  if (n == null || !Number.isFinite(Number(n))) return "";
  return new Intl.NumberFormat(LOCALE[lang] || LOCALE.ro, { maximumFractionDigits: maxDigits }).format(Number(n));
}
export const fmtMoney = (n, cur, lang) => (n == null || !Number.isFinite(Number(n)) ? "" : `${fmtNum(n, lang, 0)}\u00a0${cur || ""}`.trim());   // no-break: never "8.900" on one line and "MDL" on the next
/** A price per unit, always with two decimals ("2,70" / "2.70"), as on a bill. */
export function fmtPrice(n, lang) {
  if (n == null || !Number.isFinite(Number(n))) return "";
  return new Intl.NumberFormat(LOCALE[lang] || LOCALE.ro, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n));
}
/** The kWh unit as each language writes it ("kWh" / "кВт·ч"). */
export const unitKwh = (lang) => (lang === "ru" ? "кВт·ч" : "kWh");
/** A calendar month ("2026-11" or "2026-11-01") as "noiembrie 2026" / "November 2026" / "ноябрь 2026"; short: "nov. 2026" / "Nov 2026". */
export function fmtMonth(ym, lang, short = false) {
  const m = /^(\d{4})-(\d{2})/.exec(String(ym || ""));
  if (!m) return "";
  // the middle of the month at noon UTC: the same month in every time zone
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15, 12));
  const s = new Intl.DateTimeFormat(LOCALE[lang] || LOCALE.ro, { month: short ? "short" : "long", year: "numeric", timeZone: "UTC" }).format(d);
  return lang === "ru" ? s.replace(/\s*г\.$/u, "") : s;
}
/** A calendar day ("2027-04-10") in the person's language, the same day wherever the server runs. */
export function fmtDay(day, lang) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(String(day || ""))) return "";
  const d = new Date(String(day).slice(0, 10) + "T12:00:00Z");
  const s = new Intl.DateTimeFormat(LOCALE[lang] || LOCALE.ro, { dateStyle: "medium", timeZone: "UTC" }).format(d);
  return lang === "ru" ? s.replace(/\s*г\.$/u, "") : s;
}

/** The first two parts of a place name ("Bulevardul Ștefan cel Mare, Chișinău, sectorul Centru, ..." gives the first two), at most 60 characters. */
export function shortPlace(place) {
  if (typeof place !== "string") return "";
  const s = place.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 2).join(", ");
  return s.length > 60 ? s.slice(0, 59).trimEnd() + "…" : s;
}

/** The name an analysis is shown under: the person's own title, or one made from what it is about. */
export function analysisTitle(row, t, lang) {
  if (row.title) return row.title;
  const s = row.summary || {};
  if (row.kind === "discover") {
    const place = shortPlace(s.place);
    const kw = fmtNum(s.recommendedKw, lang);
    if (kw) return place ? t("title_discover", { place, kw }) : t("title_discover_np", { kw });
  }
  if (row.kind === "verify") {
    const kwp = fmtNum(s.dcKwp, lang);
    if (kwp) return t("title_verify", { kwp });
    return t("title_verify_np");
  }
  return t("kind_" + row.kind);
}

/** The words for a Verify state (the page's own wording from /verify): ok, attention, problem, incomplete, none. */
export const stateLabel = (state, vt) => (vt && vt["as_st_" + state]) || "";

const VERIFY_GROUPS = [["document", ["document"]], ["energy", ["energy"]], ["financial", ["register", "financial"]], ["technical", ["technical"]], ["evidence", ["evidence", "price"]]];
const RANK = { problem: 4, attention: 3, ok: 2, incomplete: 1, none: 0 };
/** The five questions of a Verify result (the same grouping as the results page) with the worst state found in each: [{ id, state }]. */
export function groupStates(groups) {
  const g = groups && typeof groups === "object" ? groups : {};
  return VERIFY_GROUPS.map(([id, dims]) => ({ id, state: dims.map((d) => g[d]).filter(Boolean).reduce((a, b) => ((RANK[b] ?? 0) > (RANK[a] ?? 0) ? b : a), "none") }));
}

/** One line about what an analysis found. `vt`: the Verify strings of the language. */
export function summaryLine(row, t, lang, vt) {
  const s = row.summary || {};
  if (row.kind === "discover" && s.payback && s.payback.opti != null && s.payback.pess != null) {
    return t("sum_discover", { lo: fmtNum(s.payback.opti, lang), hi: fmtNum(s.payback.pess, lang) });
  }
  if (row.kind === "verify" && s.worst && s.worst !== "none") {
    const label = stateLabel(s.worst, vt);
    if (label) return t("sum_verify", { state: label.toLowerCase() });
  }
  return "";
}

/**
 * The method version of a saved analysis ("econ 2026-11-05.1; assess 1; asOf 2026-11-06", as methodVersion in lib/my/snapshots.js wrote it) in
 * words a person can read, in their language. A part it does not know is shown as it was saved: nothing is dropped.
 */
export function methodLine(stored, t) {
  const NAMES = { econ: "mv_econ", elec: "mv_elec", assess: "mv_assess", asOf: "mv_asof", inputs: "mv_inputs" };
  return String(stored || "").split(";").map((s) => s.trim()).filter(Boolean).map((part) => {
    const i = part.indexOf(" ");
    const key = i < 0 ? part : part.slice(0, i), value = i < 0 ? "" : part.slice(i + 1);
    return NAMES[key] ? t(NAMES[key], { v: value }) : part;
  }).join(", ");
}

/** Recent activity: saved analyses by when they were saved, properties by when they were added or last changed. Newest first. */
export function activityFeed({ analyses = [], properties = [] }, t, lang, limit = 6) {
  const items = [];
  for (const a of analyses) items.push({ at: a.created_at, href: analysisPath(a.id), text: t("act_analysis_saved", { title: analysisTitle(a, t, lang) }) });
  for (const p of properties) {
    const added = Math.abs(new Date(p.updated_at) - new Date(p.created_at)) < 60_000;
    items.push({ at: added ? p.created_at : p.updated_at, href: propertyPath(p.id), text: t(added ? "act_property_added" : "act_property_updated", { name: p.name }) });
  }
  return items.filter((i) => i.at).sort((x, y) => new Date(y.at) - new Date(x.at)).slice(0, limit).map((i) => ({ ...i, date: fmtDate(i.at, lang) }));
}

/** What the dashboard suggests next, from facts only. Returns a copy key and its parameters, or null. */
export function nextStep({ properties, analyses, unlinked }) {
  if (properties === 0) return { key: "next_add_property" };
  if (analyses === 0) return { key: "next_first_analysis" };
  if (unlinked > 0) return { key: "next_unlinked", params: { n: unlinked } };
  return null;
}

/** The yearly-use line of a property: the figure and where it came from, or that it was not provided. */
export function energyUseLine(p, t, lang) {
  if (p.annual_kwh == null) return t("pr_kwh_none");
  return `${t("pr_kwh", { kwh: fmtNum(p.annual_kwh, lang, 1) })}, ${t("src_" + (p.consumption_source || "user_entered"))}`;
}

// JSON for a <script type="application/json"> block: nothing in it can close the tag or break the script. The angle brackets, the ampersand and the
// two unicode line separators are written as escapes. The block is data: it is read with JSON.parse and never run.
const BS = String.fromCharCode(92);
const UNSAFE = new RegExp("[<>&" + String.fromCharCode(0x2028, 0x2029) + "]", "g");
export const safeJson = (value) => JSON.stringify(value).replace(UNSAFE, (c) => BS + "u" + c.charCodeAt(0).toString(16).padStart(4, "0"));

/**
 * Where a property stands on its way to solar, from its own rows only (no new data is asked for, and nothing is guessed):
 *   explore   nothing checked yet for it
 *   offer     one offer checked
 *   compare   two or more offers checked: they can be read side by side
 *   solar     the property already has panels (its profile says how many kWp)
 * With the one next thing worth doing, as a copy key and the action it leads to.
 * @param {{ id: string, characteristics?: object }} p
 * @param {{ property_id: string|null, kind: string }[]} analyses   the person's saved analyses (any property)
 */
export const JOURNEY = ["explore", "offer", "compare", "solar"];
export function journeyOf(p, analyses = []) {
  const mine = analyses.filter((a) => a && a.property_id === p.id);
  const offers = mine.filter((a) => a.kind === "verify").length;
  const estimates = mine.filter((a) => a.kind === "discover").length;
  const ch = (p && p.characteristics) || {};
  const stage = Number(ch.solarKwp) > 0 ? "solar" : offers >= 2 ? "compare" : offers === 1 ? "offer" : "explore";
  const next = stage === "solar" ? { key: "jn_next_solar", action: "property" }
    : stage === "compare" ? { key: "jn_next_compare", action: "property", params: { n: offers } }
    : stage === "offer" ? { key: "jn_next_offer", action: "verify" }
    : estimates ? { key: "jn_next_verify", action: "verify" } : { key: "jn_next_discover", action: "discover" };
  return { stage, index: JOURNEY.indexOf(stage), offers, estimates, next };
}
