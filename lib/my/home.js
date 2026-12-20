// lib/my/home.js: the home after the check (supabase/consumer/002_my_home.sql). What a person types about their bills, their panels'
// production, their equipment and their questions to the installer is checked here; and what the pages show from those rows is worked out
// here, from the rows and the person's own saved analyses only. Pure: no database, no network, no clock but the one passed in.
//
// The rules the figures keep (docs/verify, "no red from assumptions"):
//   - a bill's price is the person's own: the amount they paid over the kWh they were billed, never a tariff we chose;
//   - what solar "would have saved" is the saved estimate's own production and its own share used at home, priced at that own price, and is
//     said to be an estimate; with no saved estimate there is no such line;
//   - a production month is compared with the month the offer promised (its yearly figure spread over the year by the roof's own monthly
//     shape), and, where the month's sun is known, with what that month's sun could give. The words state the gap; they never call it a fault.
import { cleanText, toNumber } from "./validate.js";

export const ITEM_KINDS = ["panels", "inverter", "battery", "meter", "mounting", "other"];
export const QUESTION_STATUS = ["asked", "answered", "settled"];
export const BILL_CURRENCIES = ["MDL", "RON", "EUR"];
// a month within this much of the promise is "on" it; beyond, the gap is stated in per cent
export const NEAR_PCT = 5;
// reminders: a warranty ending within 90 days, a service due within 30
export const WARRANTY_SOON_DAYS = 90;
export const SERVICE_SOON_DAYS = 30;

const pad = (n) => String(n).padStart(2, "0");
const empty = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const r1 = (n) => Math.round(n * 10) / 10;
const r2 = (n) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- months and days
/** "2026-05" (or "2026-05-01") as "2026-05-01", if it is a real month from 2000 up to the month after `today`; otherwise null. */
export function cleanMonth(raw, today = new Date()) {
  const m = /^(\d{4})-(\d{2})(?:-01)?$/.exec(String(raw || "").trim());
  if (!m) return null;
  const y = Number(m[1]), mo = Number(m[2]);
  if (mo < 1 || mo > 12 || y < 2000) return null;
  const limit = today.getUTCFullYear() * 12 + today.getUTCMonth() + 1;   // up to next month: a bill can arrive early
  if (y * 12 + (mo - 1) > limit) return null;
  return `${y}-${pad(mo)}-01`;
}
/** "2026-05-01" or "2026-05" as { y: 2026, m: 4 } (month 0-based). */
export const monthOf = (s) => { const [y, m] = String(s).slice(0, 7).split("-").map(Number); return { y, m: m - 1 }; };
/** A calendar date "2026-05-17" if it is a real one within [lo, hi]; otherwise null. */
export function cleanDay(raw, lo = "1990-01-01", hi = "2100-12-31") {
  const s = String(raw || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(s + "T00:00:00Z");
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) return null;
  return s >= lo && s <= hi ? s : null;
}
const dayDiff = (a, b) => Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 864e5);

// ---------------------------------------------------------------- what a person types
/** A bill as the form sends it. @returns {{ok:true,row}|{ok:false,errors}} row: { month, kwh, amount, currency } */
export function cleanBill(input, { today = new Date(), currency = "MDL" } = {}) {
  const i = isObj(input) ? input : {};
  const errors = {};
  const month = cleanMonth(i.month, today);
  if (!month) errors.month = empty(i.month) ? "required" : "invalid";
  const kwh = toNumber(i.kwh);
  if (empty(i.kwh)) errors.kwh = "required"; else if (kwh == null) errors.kwh = "invalid"; else if (kwh < 0 || kwh > 1_000_000) errors.kwh = "out_of_range";
  const amount = toNumber(i.amount);
  if (empty(i.amount)) errors.amount = "required"; else if (amount == null) errors.amount = "invalid"; else if (amount < 0 || amount > 10_000_000) errors.amount = "out_of_range";
  const cur = empty(i.currency) ? currency : String(i.currency).toUpperCase();
  if (!BILL_CURRENCIES.includes(cur)) errors.currency = "invalid";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, row: { month, kwh: r1(kwh), amount: r2(amount), currency: cur } };
}

/** A production reading. @returns {{ok:true,row}|{ok:false,errors}} row: { month, kwh } */
export function cleanReading(input, { today = new Date() } = {}) {
  const i = isObj(input) ? input : {};
  const errors = {};
  const month = cleanMonth(i.month, today);
  if (!month) errors.month = empty(i.month) ? "required" : "invalid";
  const kwh = toNumber(i.kwh);
  if (empty(i.kwh)) errors.kwh = "required"; else if (kwh == null) errors.kwh = "invalid"; else if (kwh < 0 || kwh > 1_000_000) errors.kwh = "out_of_range";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, row: { month, kwh: r1(kwh) } };
}

const TEXT_LIMITS = { maker: 80, model: 120, serial: 120, installer: 120, installerContact: 160, note: 500 };
const COLS = { installerContact: "installer_contact", installedOn: "installed_on", warrantyUntil: "warranty_until", nextService: "next_service" };
/** A piece of equipment for the home file. Every field but the kind is optional. @returns {{ok:true,row}|{ok:false,errors}} (database column names) */
export function cleanItem(input) {
  const i = isObj(input) ? input : {};
  const errors = {};
  const row = {};
  if (!ITEM_KINDS.includes(i.kind)) errors.kind = empty(i.kind) ? "required" : "invalid"; else row.kind = i.kind;
  for (const [k, max] of Object.entries(TEXT_LIMITS)) {
    const col = COLS[k] || k;
    if (empty(i[k])) { row[col] = null; continue; }
    const v = cleanText(i[k], max);
    if (v == null) errors[k] = typeof i[k] === "string" && i[k].trim().length > max ? "too_long" : "invalid"; else row[col] = v || null;
  }
  if (empty(i.qty)) row.qty = null;
  else {
    const q = toNumber(i.qty);
    if (q == null || !Number.isInteger(q)) errors.qty = "invalid"; else if (q < 1 || q > 10000) errors.qty = "out_of_range"; else row.qty = q;
  }
  for (const [k, lo, hi] of [["installedOn", "1990-01-01", "2100-12-31"], ["warrantyUntil", "1990-01-01", "2125-12-31"], ["nextService", "1990-01-01", "2100-12-31"]]) {
    const col = COLS[k];
    if (empty(i[k])) { row[col] = null; continue; }
    const d = cleanDay(i[k], lo, hi);
    if (!d) errors[k] = "invalid"; else row[col] = d;
  }
  if (!errors.installedOn && !errors.warrantyUntil && row.installed_on && row.warranty_until && row.warranty_until < row.installed_on) errors.warrantyUntil = "before_install";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, row };
}

/** Where a question stands. @returns {{ok:true,row}|{ok:false,errors}} row: { code, status, answer } */
export function cleanQuestionState(input) {
  const i = isObj(input) ? input : {};
  const errors = {};
  const code = typeof i.code === "string" && /^q_[a-z0-9_]{1,60}$/.test(i.code) ? i.code : null;
  if (!code) errors.code = "invalid";
  const status = QUESTION_STATUS.includes(i.status) ? i.status : null;
  if (!status) errors.status = "invalid";
  let answer = null;
  if (!empty(i.answer)) { answer = cleanText(i.answer, 1000); if (answer == null) errors.answer = "too_long"; }
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, row: { code, status, answer: answer || null } };
}

// ---------------------------------------------------------------- what the saved analyses say
/**
 * The property's latest saved estimate (a Discover analysis, full row) as the few figures the home uses: the year's production month by month
 * (January first), the share it puts to use at home, the system size, where the house is, and when it was saved. null when it has none of these.
 */
export function estimateOf(row) {
  if (!row || row.kind !== "discover" || !isObj(row.results)) return null;
  const r = row.results;
  const monthly = Array.isArray(r.monthlyKwh) && r.monthlyKwh.length === 12 && r.monthlyKwh.every((v) => Number.isFinite(Number(v)) && Number(v) >= 0) ? r.monthlyKwh.map(Number) : null;
  const pct = Number(r.evidence && r.evidence.selfUse && r.evidence.selfUse.pct);
  if (!monthly || !(monthly.reduce((a, b) => a + b, 0) > 0)) return null;
  return {
    id: row.id, savedAt: row.created_at, monthlyKwh: monthly, selfPct: Number.isFinite(pct) && pct >= 0 && pct <= 100 ? pct : null,
    kwp: Number.isFinite(Number(r.recommendedKw)) ? Number(r.recommendedKw) : null,
    lat: Number.isFinite(Number(r.lat)) ? Number(r.lat) : null, lon: Number.isFinite(Number(r.lon)) ? Number(r.lon) : null,
  };
}

/** A saved offer check's (Verify, full row) promise: the yearly kWh the offer states, and when the check was saved. null when it states none. */
export function offerPromiseOf(row) {
  if (!row || row.kind !== "verify" || !isObj(row.inputs)) return null;
  const o = isObj(row.inputs.offer) ? row.inputs.offer : null;
  const v = o && isObj(o.claims) && isObj(o.claims.annualKwh) ? Number(o.claims.annualKwh.value) : NaN;
  return Number.isFinite(v) && v > 0 ? { id: row.id, savedAt: row.created_at, annualKwh: v } : null;
}

/** The equipment lines of a saved offer check, as home-file entries to start from (the person adds serials and dates). */
export function itemsFromOffer(row) {
  if (!row || row.kind !== "verify" || !isObj(row.inputs) || !isObj(row.inputs.offer)) return [];
  const KIND = { panel: "panels", module: "panels", panels: "panels", inverter: "inverter", battery: "battery", mounting: "mounting", meter: "meter" };
  const val = (f) => (isObj(f) ? f.value : f);
  return (Array.isArray(row.inputs.offer.lines) ? row.inputs.offer.lines : [])
    .map((l) => {
      const kind = KIND[String(l && l.category || "").toLowerCase()];
      if (!kind) return null;
      const qty = Number(val(l.quantity));
      const maker = typeof l.maker === "string" ? l.maker.trim().slice(0, 80) : "";
      // an offer that names no maker or model often still describes the line ("Panou fotovoltaic monocristalin 550 W"): that is the name then
      const desc = typeof l.description === "string" ? l.description.replace(/\s+/g, " ").trim().slice(0, 120) : "";
      const model = (typeof l.model === "string" && l.model.trim() ? l.model.trim().slice(0, 120) : "") || (maker ? "" : desc);
      if (!maker && !model) return null;
      return { kind, maker: maker || null, model: model || null, qty: Number.isInteger(qty) && qty >= 1 && qty <= 10000 ? qty : null };
    })
    .filter(Boolean)
    .slice(0, 20);
}

// ---------------------------------------------------------------- 5a. the bills
/**
 * The bills of the last twelve months with a bill, oldest first, each with the person's own price, and, given a saved estimate, the kWh of that
 * month the estimate's system would have covered directly and what that is worth at the month's own price.
 * @param {{month:string,kwh:number|string,amount:number|string,currency:string}[]} bills
 * @param {ReturnType<typeof estimateOf>} est
 */
export function billYear(bills, est = null) {
  const rows = (Array.isArray(bills) ? bills : [])
    .map((b) => ({ month: String(b.month).slice(0, 7), kwh: Number(b.kwh), amount: Number(b.amount), currency: b.currency || "MDL" }))
    .filter((b) => /^\d{4}-\d{2}$/.test(b.month) && Number.isFinite(b.kwh) && Number.isFinite(b.amount))
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-12);
  const withSolar = !!(est && est.selfPct != null);
  const out = rows.map((b) => {
    const price = b.kwh > 0 ? b.amount / b.kwh : null;
    const { m } = monthOf(b.month);
    const solarKwh = withSolar ? Math.min(b.kwh, (est.monthlyKwh[m] * est.selfPct) / 100) : null;
    return { ...b, price, solarKwh, solarSaving: solarKwh != null && price != null ? solarKwh * price : null };
  });
  const sum = (k) => out.reduce((s, r) => s + (Number(r[k]) || 0), 0);
  const kwh = sum("kwh"), amount = sum("amount");
  const currencies = [...new Set(out.map((r) => r.currency))];
  return {
    rows: out, months: out.length, kwh, amount, price: kwh > 0 ? amount / kwh : null,
    // one currency only: amounts in two currencies are never added up
    currency: currencies.length === 1 ? currencies[0] : null, mixed: currencies.length > 1,
    solarKwh: withSolar ? sum("solarKwh") : null, solarSaving: withSolar && currencies.length === 1 ? sum("solarSaving") : null,
  };
}

// ---------------------------------------------------------------- 5b. production against the promise
/**
 * Each month's reading beside the month the offer promised, and beside what that month's sun could give where it is known.
 * @param {{month:string,kwh:number|string}[]} readings
 * @param {{ annualKwh:number, shape:number[] }|null} promise  the offer's yearly figure and the roof's monthly shape (12 weights, January first)
 * @param {Record<number,(number|null)[]>} sun  per year, twelve factors from lib/sunshine.js sunFactors (null where not known)
 * @returns {{ rows: {month,kwh,promised,sunFactor,expected,gapPct,state}[], totals: {kwh,promised,gapPct,state}|null }}
 *   state: "on" (within NEAR_PCT), "under" or "over"; the gap in per cent of the promise (or of the sun-weighed promise where the sun is known)
 */
export function promiseMonths(readings, promise, sun = {}) {
  const list = (Array.isArray(readings) ? readings : [])
    .map((r) => ({ month: String(r.month).slice(0, 7), kwh: Number(r.kwh) }))
    .filter((r) => /^\d{4}-\d{2}$/.test(r.month) && Number.isFinite(r.kwh))
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-24);
  const shape = promise && Array.isArray(promise.shape) && promise.shape.length === 12 ? promise.shape.map((v) => Math.max(0, Number(v) || 0)) : null;
  const total = shape ? shape.reduce((a, b) => a + b, 0) : 0;
  const ok = !!(promise && promise.annualKwh > 0 && total > 0);
  // exactly 5% is on the promise (the tiny allowance keeps floating point from tipping 5.0000000001 over)
  const stateOf = (gap) => (gap == null ? null : Math.abs(gap) <= NEAR_PCT + 1e-9 ? "on" : gap < 0 ? "under" : "over");
  const rows = list.map((r) => {
    if (!ok) return { ...r, promised: null, sunFactor: null, expected: null, gapPct: null, state: null };
    const { y, m } = monthOf(r.month);
    const promised = (promise.annualKwh * shape[m]) / total;
    const f = sun && Array.isArray(sun[y]) && Number.isFinite(sun[y][m]) ? sun[y][m] : null;
    const expected = f != null ? promised * f : promised;
    const gapPct = expected > 0 ? ((r.kwh - expected) / expected) * 100 : null;
    return { ...r, promised, sunFactor: f, expected, gapPct, state: stateOf(gapPct) };
  });
  if (!ok || !rows.length) return { rows, totals: null };
  const kwh = rows.reduce((s, r) => s + r.kwh, 0), expected = rows.reduce((s, r) => s + r.expected, 0), promised = rows.reduce((s, r) => s + r.promised, 0);
  const gapPct = expected > 0 ? ((kwh - expected) / expected) * 100 : null;
  return { rows, totals: { kwh, promised, expected, gapPct, state: stateOf(gapPct), sunKnown: rows.filter((r) => r.sunFactor != null).length } };
}

// ---------------------------------------------------------------- 5c. the home file's reminders
/**
 * What is coming up in the home file on `today` ("2026-12-20"): a warranty ending within WARRANTY_SOON_DAYS (or ended within the last 30 days),
 * a service due within SERVICE_SOON_DAYS (or overdue). Soonest first. [{ itemId, propertyId, kind, what: "warranty"|"service", date, days }]
 */
export function reminders(items, today) {
  const out = [];
  for (const it of Array.isArray(items) ? items : []) {
    if (it.warranty_until) {
      const d = dayDiff(String(it.warranty_until).slice(0, 10), today);
      if (d <= WARRANTY_SOON_DAYS && d >= -30) out.push({ itemId: it.id, propertyId: it.property_id, kind: it.kind, maker: it.maker || null, what: "warranty", date: String(it.warranty_until).slice(0, 10), days: d });
    }
    if (it.next_service) {
      const d = dayDiff(String(it.next_service).slice(0, 10), today);
      if (d <= SERVICE_SOON_DAYS) out.push({ itemId: it.id, propertyId: it.property_id, kind: it.kind, maker: it.maker || null, what: "service", date: String(it.next_service).slice(0, 10), days: d });
    }
  }
  return out.sort((a, b) => a.days - b.days || a.what.localeCompare(b.what));
}

// ---------------------------------------------------------------- 5d. the questions to the installer
/**
 * The questions of a saved check, in the order the check puts them (the first ones to send, then the rest), each once, with where it stands.
 * @param {object} assessment  lib/my/snapshots.js assessmentOf(row).assessment
 * @param {{code,status,answer}[]} states
 * @param {(a:object)=>{primary:object[],secondary:object[]}} split  lib/offerHeadline.js splitQuestions
 * @param {(q:object)=>string} text  the question in words (app/_verify/facts.js questionText with the person's language)
 */
export function questionList(assessment, states, split, text) {
  const { primary, secondary } = split(assessment || {});
  const by = new Map((Array.isArray(states) ? states : []).map((s) => [s.code, s]));
  const seen = new Set();
  const out = [];
  for (const [q, first] of [...primary.map((q) => [q, true]), ...secondary.map((q) => [q, false])]) {
    if (!q || typeof q.code !== "string" || seen.has(q.code)) continue;
    seen.add(q.code);
    const s = by.get(q.code);
    out.push({ code: q.code, text: text(q), first, status: s ? s.status : null, answer: s ? s.answer || "" : "" });
  }
  return out;
}

/** The copy key for a reminder's words (lib/my/copy.js hf_r_*), filled with its date by the page. */
export const reminderKey = (r) => (r.what === "warranty" ? (r.days < 0 ? "hf_r_warranty_ended" : "hf_r_warranty_soon") : (r.days < 0 ? "hf_r_service_over" : "hf_r_service_soon"));

/** How many questions stand where: { open, asked, answered, settled } (open = not yet asked). */
export function questionTally(list) {
  const t = { open: 0, asked: 0, answered: 0, settled: 0 };
  for (const q of list || []) t[q.status || "open"] += 1;
  return t;
}
