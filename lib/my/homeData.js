// lib/my/homeData.js: what the pages read for the home after the check, gathered in one place: the rows (lib/my/repo.js, AS the person) and
// what they mean (lib/my/home.js). If the database does not have the home tables yet (supabase/consumer/002_my_home.sql not run), every
// loader says so with `off: true` and the pages simply leave the home sections out: nothing else on them depends on these tables.
import * as repo from "./repo.js";
import { estimateOf, offerPromiseOf, itemsFromOffer, reminders, questionList, questionTally } from "./home.js";
import { assessmentOf } from "./snapshots.js";
import { splitQuestions } from "../offerHeadline.js";
import { questionText, sentenceOf, formats } from "../../app/_verify/facts.js";
import { fillWords } from "../plural.js";
import { verifyStrings } from "./verifyStrings.js";
import { diffChecks } from "../offerDiff.js";
import { SOLAR_SEASON } from "../../engine/engine.js";
import { TZ } from "./views.js";

/** Today in Moldova as "2026-12-20" (a reminder's days are counted in the person's calendar, not the server's). */
export const todayIso = (now = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
/** Last month as "2026-11": what a bill or a reading is most often for. */
export function lastMonth(now = new Date()) {
  const [y, m] = todayIso(now).split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const plainMonth = (r) => ({ ...r, month: String(r.month).slice(0, 7), kwh: Number(r.kwh), ...(r.amount != null ? { amount: Number(r.amount) } : {}) });

/** Everything the property page shows about the home. */
export async function propertyHome(db, propertyId) {
  const [bills, readings, items, discover, verify] = await Promise.all([
    repo.listBills(db, propertyId), repo.listReadings(db, propertyId), repo.listItems(db, propertyId),
    repo.latestAnalysis(db, propertyId, "discover"), repo.latestAnalysis(db, propertyId, "verify"),
  ]);
  if (!bills.ok || !readings.ok || !items.ok) return { off: true };
  const est = discover.ok ? estimateOf(discover.row) : null;
  const claim = verify.ok ? offerPromiseOf(verify.row) : null;
  const promise = claim ? { annualKwh: claim.annualKwh, checkedAt: claim.savedAt, shape: est ? est.monthlyKwh : SOLAR_SEASON, shapeFrom: est ? "estimate" : "standard" } : null;
  return {
    off: false,
    bills: bills.rows.map(plainMonth),
    readings: readings.rows.map(plainMonth),
    items: items.rows.map((i) => ({ ...i, installed_on: i.installed_on ? String(i.installed_on).slice(0, 10) : null, warranty_until: i.warranty_until ? String(i.warranty_until).slice(0, 10) : null, next_service: i.next_service ? String(i.next_service).slice(0, 10) : null })),
    estimate: est ? { savedAt: est.savedAt, monthlyKwh: est.monthlyKwh, selfPct: est.selfPct, kwp: est.kwp } : null,
    hasPlace: !!(est && est.lat != null && est.lon != null),
    promise,
    promiseReason: promise ? null : verify.ok && verify.row ? "no_claim" : "no_check",
    offerItems: verify.ok ? itemsFromOffer(verify.row) : [],
  };
}

/** The question text in the person's language, exactly as the saved check words it (app/_verify/facts.js). */
function verifyCtx(lang) {
  const T = verifyStrings(lang);
  return { lang, t: (k, p) => fillWords(T[k] != null ? T[k] : k, p, lang) };
}

/** The installer's questions of a saved check with where each stands, and what changed since the property's check before it. */
export async function checkHome(db, row, lang) {
  const view = assessmentOf(row);
  const [states, prev] = await Promise.all([repo.listQuestionStates(db, row.id), repo.previousAnalysis(db, row)]);
  if (!states.ok) return { off: true };
  const ctx = verifyCtx(lang);
  const questions = questionList(view.assessment, states.rows, splitQuestions, (q) => questionText(q, ctx));
  let changes = null;
  if (prev.ok && prev.row) {
    const before = assessmentOf(prev.row);
    const d = diffChecks({ offer: prev.row.inputs && prev.row.inputs.offer, assessment: before.assessment }, { offer: row.inputs && row.inputs.offer, assessment: view.assessment });
    changes = { id: prev.row.id, savedAt: prev.row.created_at, lines: diffLines(d, view.assessment, ctx), any: d.any };
  }
  return { off: false, questions, changes };
}

// the names of the offer's figures, as the check's own page names them (app/_verify/results.js changes())
const NAME = { "stated.priceTotal": "in_stated_total", "stated.dcKwp": "in_stated_dc", "stated.acKw": "in_stated_ac", "stated.batteryKwhUsable": "in_stated_battery_usable", "stated.batteryKwhNominal": "in_stated_battery_nominal", "claims.annualKwh": "in_claim_kwh", "claims.annualSavings": "in_claim_saving", "claims.paybackYears": "in_claim_payback", "terms.validityDays": "in_validity", "terms.workmanshipYears": "in_warranty_work" };
/** What changed (lib/offerDiff.js) in the words the check's own page uses for it. */
export function diffLines(d, assessment, ctx) {
  const { t, lang } = ctx;
  const { n2 } = formats(lang);
  const v = (x) => (x == null ? t("none") : n2(x));
  const out = [];
  for (const c of d.numbers) out.push(t("as_diff_num", { name: t(NAME[c.key] || c.key), before: v(c.before), after: v(c.after) }));
  if (d.topologyChanged) out.push(t("as_diff_topo"));
  const byId = new Map(((assessment && assessment.records) || []).map((r) => [r.id, r]));
  for (const f of d.findings) { const r = byId.get(f.id); if (r) out.push(t("as_diff_find", { before: t("as_st_" + f.before), after: t("as_st_" + f.after), finding: sentenceOf(r, ctx) })); }
  if (d.cleared.length) out.push(t("as_diff_cleared", { n: d.cleared.length }));
  if (d.added.length) out.push(t("as_diff_added", { n: d.added.length }));
  return { heading: t("as_diff_h"), none: t("as_diff_none"), items: out };
}

/** The dashboard's "coming up": reminders from every home file, open questions per saved check, the last bill. */
export async function dashboardHome(db, lang, now = new Date()) {
  const [items, states, bill, checks] = await Promise.all([repo.listItems(db), repo.listQuestionStates(db), repo.lastBill(db), repo.recentChecks(db, 10)]);
  if (!items.ok || !states.ok || !bill.ok) return { off: true };
  const due = reminders(items.rows, todayIso(now)).slice(0, 5);
  // open questions: for each recent check, the ones not settled yet (counted only, so the order the check gives them does not matter here)
  const open = [];
  for (const row of checks.ok ? checks.rows : []) {
    const a = row.results && row.results.assessment ? row.results.assessment : {};
    const list = questionList(a, states.rows.filter((s) => s.analysis_id === row.id), (x) => ({ primary: [], secondary: (x && x.questions) || [] }), (q) => q.code);
    const t = questionTally(list);
    const n = t.open + t.asked + t.answered;
    if (n > 0) open.push({ id: row.id, title: row.title, summary: row.summary, created_at: row.created_at, kind: row.kind, n });
  }
  return { off: false, due, items: items.rows, open: open.slice(0, 3), bill: bill.row ? plainMonth(bill.row) : null };
}
