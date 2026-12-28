// app/(app)/dashboard/read.js — what the dashboard (page.jsx) and the client map (map/page.jsx) both stand on: one round of
// reads, scoped to the workspace by the database's own rules, the engine run once per offer, who is reading what, every
// system against its offer, every client's place on the line, and what needs doing, most urgent first. Server only. Every
// value comes from rows the workspace already has; nothing here is illustrative.
import { supabaseServer, supabaseAdmin } from "../../../lib/supabase.js";
import { currentCompany, currentActor, currentUser } from "../../../lib/session.js";
import { projectVisibility } from "../../../lib/projectAccess.js";
import { isDemoEmail } from "../../../lib/demo.js";
import { companyEngine } from "../../../lib/engineSettings.js";
import { t, normLang } from "../../../lib/i18n.js";
import { proposalStatsByProject, sentOnly } from "../../../lib/proposalStats.js";
import { agreedEngines, rowFigures } from "../../../lib/agreedFigures.js";
import { mdDayKey, fmtDate, fmtTime } from "../../../lib/tz.js";
import { leadChannel } from "../../../lib/leadChannels.js";
import { addDays } from "../../../lib/leadCallback.js";
import { LOCALE, relTime, shortAgo } from "../../../lib/relTime.js";
import { buildMoves, INSTALL_STEPS } from "../../../lib/dashboardMoves.js";
import { installBooked, invoicesToChase, owedNow } from "../../../lib/dashboardFigures.js";
import { pipelineSummary, workflowsFor } from "../../../lib/workflow.js";
import { DEFAULTS, OPEN_STATUSES, needsAttention, replyLate, systemHealth } from "../../../lib/service.js";
import { dt, keepNumbers } from "../../../lib/dashText.js";
import { jt } from "../../../lib/jobText.js";
import { ot } from "../../../lib/opsText.js";
import { pt, money } from "../../../lib/payText.js";
import { svt } from "../../../lib/serviceText.js";
import { wt, stageName } from "../../../lib/workflowText.js";
import { metaConfig } from "../../../lib/metaLeads.js";
import { brokenPages } from "../../../lib/metaServer.js";
import { stockPicture, catalogOn } from "../../../lib/stockFollow.js";
import { stagesFor } from "../../../lib/milestoneServer.js";
import { withPay } from "../../../lib/milestones.js";
import { moneyFormatter, rateFor } from "../../../lib/money.js";

const DAY = 864e5;
/** From this score on a row is urgent: a client reading now, an offer read again and again, today's visit, a day due. */
const URGENT = 80;
const TODAY_KINDS = new Set(["live", "followup", "callback"]);
/** Where a contact came from, when it is a common word and not a name: "website form" inside a sentence. */
const COMMON = new Set(["website", "referral", "coldcall", "other"]);

/** The rows of a read, none when its table is not there yet (a workspace that has not run that file). */
export const rowsOf = (res) => (res?.error ? [] : res?.data || []);
// the moment the page was asked for, read once per request
const requestTime = () => Date.now();

export async function readDay() {
  const sb = await supabaseServer();
  const now = requestTime();
  const back = (days) => new Date(now - days * DAY).toISOString();
  const since48h = back(2);
  const user = await currentUser();
  const stockOn = catalogOn();
  const [co, actor, { data: projects }, { data: leads }, allStats, { data: events }, readingsRes,
    linkedRes, portfoliosRes, weekRes, stockRes, allStages, visitsRes, crewsRes, requestsRes] = await Promise.all([
    currentCompany(),
    currentActor(),
    // No limit: every figure here is a whole-book figure (see /projects).
    sb.from("projects").select("*").order("updated_at", { ascending: false }),
    // Archived leads stay off the dashboard; status IS NULL covers pre-migration rows.
    sb.from("leads").select("*").is("project_id", null)
      .or("status.is.null,status.neq.archived")
      .order("created_at", { ascending: false }).limit(200),
    proposalStatsByProject(sb),
    // The client page sends an event every 15 s while a proposal is open, which
    // is what makes "reading right now" knowable at all.
    sb.from("proposal_events").select("code, kind, created_at")
      .gte("created_at", back(1)).order("created_at", { ascending: false }).limit(500),
    sb.from("production_readings").select("project_id, month, kwh"),
    // The lead each quote came from (site visit, first contact, phone), for
    // the workflow and the call buttons. select("*") so a workspace
    // that has not added visit_at yet still reads.
    sb.from("leads").select("*").not("project_id", "is", null).limit(1000),
    // Which quotes already sit in a lender portfolio; absent table = none.
    sb.from("portfolios").select("id, name, market, project_ids"),
    // What clients did on their offers this week, without the heartbeats (they would crowd the rest out): the opens of
    // the last 2 days say "call now", and the week's are the pulse's figures and its feed.
    sb.from("proposal_events").select("code, kind, created_at").in("kind", ["open", "toggle_batt", "option", "request", "accept"])
      .gte("created_at", back(7)).order("created_at", { ascending: false }).limit(1500),
    // the catalog's tracked products, for the stock rows (only while the catalog is on; none before add-product-stock.sql)
    stockOn ? sb.from("products").select("id, brand, model, stock, track_stock").eq("track_stock", true) : Promise.resolve({ data: [] }),
    // the invoices in stages (lib/milestones.js): what is invoiced and paid on every signed job
    stagesFor(sb),
    // the crews' calendar from yesterday on, and the crews' names (lib/crewVisits.js)
    sb.from("crew_visits").select("id, project_id, crew_id, kind, starts_at, ends_at").gte("starts_at", back(1)).order("starts_at").limit(500),
    sb.from("crews").select("id, name"),
    // what clients asked for from their own page, or on the phone (lib/service.js), still open
    sb.from("service_requests").select("id, project_id, kind, status, source, description, contact_phone, created_at, first_reply_at")
      .in("status", OPEN_STATUSES).order("created_at", { ascending: false }).limit(500),
  ]);

  const E = await companyEngine(co);
  const lang = normLang(co?.lang);
  const locale = LOCALE[lang] || LOCALE.en;
  // In the workspace's currency (lei in Moldova) at today's rate (lib/money.js).
  const fmt = moneyFormatter({ currency: co?.currency, lang, fx: E?.fx });
  const inEur = (minor, currency) => (Number(minor) || 0) / 100 / rateFor(currency || fmt.currency, E?.fx);
  // when the owner has turned access control on, a salesperson sees their own offers here as everywhere else
  const canSee = await projectVisibility(user || {}, co);
  const seen = (projects || []).filter(canSee);
  const byId = new Map(seen.map((r) => [r.id, r]));
  const mineOf = (rows) => rows.filter((x) => byId.has(x.project_id));
  const stages = mineOf(allStages);
  const list = withPay(seen, stages);
  for (const r of list) byId.set(r.id, r);
  const stats = sentOnly(allStats, list);
  const leadList = leads || [];
  const linkedLeads = rowsOf(linkedRes);
  const portfolios = rowsOf(portfoliosRes);
  const visits = mineOf(rowsOf(visitsRes));
  const todayKey = mdDayKey(now);

  // Stock that follows the job (lib/stockFollow.js): what signed jobs not installed yet hold, the products running
  // low, and the jobs the stock cannot serve, the units going to the clients who signed first.
  const stock = stockOn ? stockPicture({ products: stockRes?.data || [], projects: list,
    signedAt: new Map([...stats].map(([id, s]) => [id, s?.acceptedAt || null])) }) : null;
  // Facebook pages that need connecting again (lib/metaServer.js): the table is server-only, so the service role reads
  // this workspace's rows; nothing is read while the lead forms are switched off
  const meta = co?.id && metaConfig() ? await brokenPages(supabaseAdmin(), co.id) : [];

  // The engine runs once per quote; every figure on the page reads from this.
  const Q = new Map();
  // a signed job keeps the prices its client agreed to, whatever Settings say today (lib/agreedFigures.js)
  const agreed = await agreedEngines(sb, co);
  for (const r of list) Q.set(r.id, rowFigures(r, E, agreed, fmt.currency));
  const gross = new Map([...Q].map(([id, q]) => [id, q.grossCost]));

  // ---------- which offers are being read ----------
  const codeToProject = new Map();
  for (const [pid, st] of stats) if (st.code) codeToProject.set(st.code, pid);
  const lastEvent = new Map();
  for (const e of events || []) {
    const pid = codeToProject.get(e.code);
    if (pid && !lastEvent.has(pid)) lastEvent.set(pid, e.created_at);
  }
  const weekEvents = rowsOf(weekRes).map((e) => ({ ...e, pid: codeToProject.get(e.code) })).filter((e) => e.pid);
  const recentOpens = new Map();
  for (const e of weekEvents) if (e.kind === "open" && e.created_at >= since48h) recentOpens.set(e.pid, (recentOpens.get(e.pid) || 0) + 1);

  // ---------- each system's year against its own offer, the same verdict as on the Service page (lib/service.js) ----------
  const readingsBy = new Map();
  for (const rd of rowsOf(readingsRes)) {
    if (!readingsBy.has(rd.project_id)) readingsBy.set(rd.project_id, []);
    readingsBy.get(rd.project_id).push(rd);
  }
  const degr = E?.bands?.expc?.degr ?? 0.5;
  const isLive = (r) => r.status === "won" && !!(r.commissioned_at || INSTALL_STEPS.every((s) => r.install_progress?.[s]));
  const health = new Map();
  for (const r of list) {
    const rows = r.status === "won" ? readingsBy.get(r.id) : null;
    if (!rows?.length) continue;
    const h = systemHealth(r, rows, todayKey, degr);
    health.set(r.id, { ratio: h.ratio, months: h.months, low: h.lowMonth ?? null, attention: needsAttention(h),
      lastMonth: h.lastMonth ? new Date(h.lastMonth + "-01T00:00:00Z") : null });
  }

  // ---------- the planned line: every quote and open lead on it ----------
  const wf = workflowsFor({
    projects: list, stats, leads: [...leadList, ...linkedLeads], readingsBy: new Set(readingsBy.keys()),
    portfolios, recentOpens, now, todayKey,
  });

  // ---------- what needs doing ----------
  const phones = new Map();
  for (const l of linkedLeads) if (l.phone && !phones.has(l.project_id)) phones.set(l.project_id, l.phone);
  const requests = mineOf(rowsOf(requestsRes));
  const replyDays = Number(co?.service_reply_days) || DEFAULTS.replyDays;
  const newRequests = new Map();
  for (const q of requests) if (q.status === "new" && !newRequests.has(q.project_id)) newRequests.set(q.project_id, { ...q, late: replyLate(q, replyDays, todayKey) });
  const when = (iso) => relTime(iso, locale, now);
  const dur = (n, unit = "day") => new Intl.NumberFormat(locale, { style: "unit", unit, unitDisplay: "long" }).format(n);
  // whose words a sentence is made of: the workflow's, the stock and call-back rows', the payments', this page's own
  const WORDS = { wf: wt, ot, pt, dt };
  const tr = (key, vars) => {
    const at = key.indexOf(":");
    return keepNumbers(at > 0 ? WORDS[key.slice(0, at)](key.slice(at + 1), lang, vars) : t(key, lang, vars));
  };
  // "today, 15:00", "tomorrow, 10:00", "Thursday, 2 October, 10:00"
  const dayHour = (iso) => {
    const key = mdDayKey(iso), hour = fmtTime(iso, locale);
    return key === todayKey ? dt("vis_today", lang, { t: hour }) : key === addDays(todayKey, 1) ? dt("vis_tomorrow", lang, { t: hour })
      : fmtDate(iso, locale, { weekday: "long", day: "numeric", month: "long" }) + ", " + hour;
  };
  const moves = buildMoves({
    projects: list, stats, leads: leadList, lastEvent, health, recentOpens, wf, phones, pay: invoicesToChase(stages, todayKey),
    requests: newRequests, booked: installBooked(visits, now), stock, meta, now, todayKey,
    f: {
      tr, when, dur, day: mdDayKey, visit: dayHour,
      date: (iso) => fmtDate(iso, locale, { day: "numeric", month: "long" }),
      month: (d) => d.toLocaleDateString(locale, { month: "long", year: "numeric", timeZone: "UTC" }),
      step: (k) => jt("col_" + k, lang),
      doStep: (k) => jt("js_do_" + k, lang),
      stage: (id, market) => stageName(id, lang, market, true),
      grid: (k) => t("gf_stage_" + k, lang),
      channel: (l) => { const ch = leadChannel(l); return COMMON.has(ch) ? dt("came_" + ch, lang) : dt("came_app", lang, { channel: t("lead_ch_" + ch, lang) }); },
      via: (l) => { const ch = leadChannel(l), s = t("lead_ch_" + ch, lang); return COMMON.has(ch) ? s.charAt(0).toLowerCase() + s.slice(1) : s; },
      money: (minor, currency) => money(minor, currency, lang),
      request: (kind) => svt("rk_" + kind, lang),
    },
  }).map((m) => ({
    ...m,
    // how long it has waited; a visit to come and an invoice not due yet have not waited at all
    ago: m.at && Date.parse(m.at) <= now && m.kind !== "visit" ? shortAgo(m.at, lang, now) : "",
    urgent: m.score >= URGENT,
    today: TODAY_KINDS.has(m.kind) || (!!m.at && mdDayKey(m.at) === todayKey),
  }));

  return {
    sb, co, user, lang, locale, E, fmt, inEur, now, todayKey, demo: isDemoEmail(user?.email), name: actor?.name || "",
    list, byId, stats, leads: leadList, linkedLeads, portfolios, stages, visits, crews: rowsOf(crewsRes), requests, phones,
    Q, gross, wf, moves, health, readingsBy, degr, isLive, lastEvent, weekEvents, when, dur, dayHour,
  };
}

/**
 * The numbers on top, each with the list it comes from: { withClients, winRate, active, cash, first }. `first` is what stands
 * there before the first signed job, when the others would be zeros. The dashboard shows them all, the map three of them.
 */
export async function topFigures({ sb, lang, fmt, inEur, todayKey, list, byId, stats, stages, gross, wf, isLive, when }) {
  const sumOf = (rows) => rows.reduce((s, r) => s + (gross.get(r.id) || 0), 0);
  const out = list.filter((r) => r.status === "sent");
  const unread = out.filter((r) => !stats.get(r.id)?.opens).length;
  const signed = list.filter((r) => r.status === "won"), lost = list.filter((r) => r.status === "lost").length;
  const active = signed.filter((r) => !isLive(r));
  const drafts = list.filter((r) => r.status === "draft");
  const lastRead = out.map((r) => stats.get(r.id)?.lastOpen).filter(Boolean).sort().at(-1);

  // Owed on invoices; nothing owed: what is signed and not invoiced yet; nothing of that either: what came in this month,
  // so the number is never a standing zero.
  const cash = async () => {
    const owed = owedNow(stages, todayKey, inEur);
    if (owed.n) return { label: dt("f_owed", lang), value: fmt(owed.eur), sub: dt(owed.late ? "f_owed_l" : "f_owed_s", lang, { n: owed.n, m: owed.late }), href: "/jobs?view=cash" };
    const { unbilled } = pipelineSummary(wf.values(), gross).money;
    if (unbilled.value) return { label: wt("k_unbilled", lang), value: fmt(unbilled.value), sub: dt("f_bill_s", lang, { n: unbilled.n }), href: "/projects?view=unbilled" };
    const pays = rowsOf(await sb.from("payments").select("amount_minor, currency, project_id").gte("paid_at", todayKey.slice(0, 7) + "-01").limit(2000))
      .filter((x) => byId.has(x.project_id));
    return { label: t("dx_k_collected", lang), value: fmt(pays.reduce((s, x) => s + inEur(x.amount_minor, x.currency), 0)),
      sub: pays.length ? dt("f_in_s", lang, { n: pays.length }) : dt("f_in_0", lang), href: "/jobs?view=cash" };
  };
  // the full system price you invoice, not the client's post-grant out-of-pocket
  const withClients = { label: t("dx_k_out", lang), value: fmt(sumOf(out)), sub: dt(unread ? "f_out_u" : "f_out_s", lang, { n: out.length, m: unread }), href: "/projects?status=sent", n: out.length };
  if (signed.length) {
    return {
      withClients,
      winRate: { label: t("kpi_winrate", lang), value: Math.round((signed.length / (signed.length + lost)) * 100) + "%", sub: dt("f_win_s", lang, { w: signed.length, l: lost }), href: "/projects?status=won" },
      active: { label: wt("k_active", lang), value: fmt(sumOf(active)), sub: active.length ? dt("f_live_s", lang, { n: active.length }) : dt("f_live_0", lang), href: "/jobs" },
      cash: await cash(), first: null,
    };
  }
  return {
    withClients, winRate: null, active: null, cash: null,
    // do clients open what they were sent, and what is still to finish
    first: [
      out.length > 0 && withClients,
      out.length > 0 && { label: dt("f_read", lang), value: dt("f_read_v", lang, { k: out.length - unread, n: out.length }),
        sub: lastRead ? dt("f_read_s", lang, { when: when(lastRead) }) : dt("f_read_0", lang), href: "/projects?status=sent" },
      drafts.length > 0 && { label: dt("f_drafts", lang), value: fmt(sumOf(drafts)), sub: dt("f_drafts_s", lang, { n: drafts.length }), href: "/projects?status=draft" },
    ].filter(Boolean),
  };
}

/** What each row's kind is called, for the to-do list and the map. */
export function kindWords(lang) {
  return {
    ...Object.fromEntries(["live", "hot", "followup", "lead", "visit_done", "won_start", "invoice", "grid", "unopened", "quiet", "draft", "health", "nodata"]
      .map((k) => [k, t("dx_kind_" + k, lang)])),
    install: dt("kind_job", lang),
    unmonitored: wt("mv_kind_unmonitored", lang), gap: wt("mv_kind_gap", lang),
    callback: ot("kind_callback", lang), stock: ot("kind_stock", lang), short: ot("kind_stock", lang), meta: ot("kind_meta", lang),
    ...Object.fromEntries(["visit", "pay_late", "pay_proof", "request"].map((k) => [k, dt("kind_" + k, lang)])),
  };
}

/** The words of the buttons (actions.jsx), for the to-do list, the jobs by phase, the installations and the map. */
export const actWords = (lang) => ({
  failed: wt("rl_failed", lang), invPick: wt("rl_inv_pick", lang), invFull: wt("rl_inv_full", lang),
  calGoogle: dt("cal_google", lang), calFile: dt("cal_file", lang),
});
