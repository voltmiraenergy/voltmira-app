// app/(app)/projects/offers.js — the Oferte page's offers, put into words: one read of the workspace's rows, whose turn it is and
// in what order from lib/offers.js (the dashboard's own rules), and for each offer the line of its card, the sentence of its
// page, its figures, what is known of the house and what its buttons need. Server only; the browser gets text in the reader's
// language, and nobody gets an offer they may not see (lib/projectAccess.js).
import { supabaseServer, supabaseAdmin } from "../../../lib/supabase.js";
import { currentCompany, currentUser } from "../../../lib/session.js";
import { projectVisibility } from "../../../lib/projectAccess.js";
import { companyEngine } from "../../../lib/engineSettings.js";
import { agreedEngines, rowFigures } from "../../../lib/agreedFigures.js";
import { moneyFormatter } from "../../../lib/money.js";
import { stagesFor } from "../../../lib/milestoneServer.js";
import { withPay } from "../../../lib/milestones.js";
import { proposalStatsByProject, sentOnly } from "../../../lib/proposalStats.js";
import { buildMoves } from "../../../lib/dashboardMoves.js";
import { signedDay, signedLog } from "../../../lib/dashboardFigures.js";
import { jobSteps } from "../../../lib/jobSteps.js";
import { workflowsFor } from "../../../lib/workflow.js";
import { LINE_VIEWS, STAGES, VIEWS, answered, inView, orderOffers, stageOf, storyOf, validity } from "../../../lib/offers.js";
import { offerEvents } from "../../../lib/offerStory.js";
import { oft, storyWords } from "../../../lib/offersText.js";
import { searchKey, waited } from "../../../lib/contacts.js";
import { capital, dayWhen, lct } from "../../../lib/contactText.js";
import { areaOf, lookupText, markOf, placeOf, projectKey } from "../../../lib/clientMap.js";
import { geoKey } from "../../../lib/roofSite.js";
import { lookedUp } from "../../../lib/roofSiteServer.js";
import { roofDrawn } from "../../../lib/roofDrawn.js";
import { roofTile } from "../../../lib/roofTile.js";
import { phoneInText, toIntlPhone } from "../../../lib/phone.js";
import { nt } from "../../../lib/notifyText.js";
import { fmtDate, mdDayKey } from "../../../lib/tz.js";
import { LOCALE, relTime } from "../../../lib/relTime.js";
import { dec } from "../../../lib/decimals.js";
import { paybackText } from "../../../lib/paybackText.js";
import { t, normLang } from "../../../lib/i18n.js";
import { dt } from "../../../lib/dashText.js";
import { wt } from "../../../lib/workflowText.js";
import { initials } from "../../../lib/Avatar.jsx";
import { kwUnit, kwhUnit } from "../../p/[code]/text.js";

const rowsOf = (r) => (r?.error ? [] : r?.data || []);
const short = (s, n) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "\u2026");
// what a client typed, on one line and without the marks that make a word bold (components/side/Parts.jsx rich)
const typed = (s, n = 170) => short(String(s || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim(), n);
// the to-do rows are read here for whose turn it is and in what order, never for their words
const NO_WORDS = { tr: (k) => k, when: String, dur: String, day: mdDayKey, visit: String, date: String, channel: () => "", via: () => "" };
// the moment the page was asked for, read once per request
const requestTime = () => Date.now();

// The drawn roofs of the cards. Laying the panels out again takes a few milliseconds for a house and far more for a hall, so a
// page spends only so long on it: past that a card shows the outline alone, and the next visit finds the rest remembered.
const TILES = new Map(), TILE_MS = 120, TILE_CHARS = 4000;
function tileOf(p, clock) {
  const planes = (Array.isArray(p.site_design?.planes) ? p.site_design.planes : []).filter((s) => s?.polygon?.length >= 3);
  if (!planes.length) return null;
  const key = p.id + p.updated_at;
  if (TILES.has(key)) return TILES.get(key);
  const outline = () => roofTile({ sides: planes, panels: [] });
  if (clock.left <= 0) return outline();
  const from = performance.now();
  let tile = null;
  try { tile = roofTile(roofDrawn({ design: p.site_design, bom: p.bom, kw: p.kw })); } catch { /* a drawing that cannot be read: its outline, if it has one */ }
  clock.left -= performance.now() - from;
  tile = !tile ? outline() : tile.panels.length > TILE_CHARS ? { ...tile, panels: "" } : tile;
  if (TILES.size > 600) TILES.clear();
  TILES.set(key, tile);
  return tile;
}

const VIEW_LABEL = {
  stuck: (l) => wt("pj_stuck", l), unbilled: (l) => wt("pj_v_unbilled", l), unconnected: (l) => wt("pj_v_unconnected", l),
  unmonitored: (l) => wt("pj_v_unmonitored", l), ready: (l) => wt("pj_v_ready", l),
};

/** @param {{ view?: string }} [asked]  view: one of lib/offers.js VIEWS, from an older link */
export async function offersDay({ view = "" } = {}) {
  const sb = await supabaseServer(), now = requestTime(), todayKey = mdDayKey(now), line = LINE_VIEWS.has(view);
  const co = await currentCompany();
  const [user, { data: raw }, allStats, linkedRes, liveRes, saidNo, stages, wonLog, { data: team }, readingsRes, portfoliosRes] = await Promise.all([
    currentUser(),
    sb.from("projects").select("*").order("updated_at", { ascending: false }),
    proposalStatsByProject(sb),
    sb.from("leads").select("*").not("project_id", "is", null).order("created_at", { ascending: true }).limit(1000),
    sb.from("proposal_events").select("code, created_at").gte("created_at", new Date(now - 5 * 60e3).toISOString()).order("created_at", { ascending: false }).limit(300),
    sb.from("proposal_events").select("code, created_at, meta").eq("kind", "decline").order("created_at", { ascending: false }).limit(500),
    stagesFor(sb),
    sb.from("activity").select("link, created_at").eq("kind", "won").order("created_at", { ascending: false }).limit(1000),
    co ? supabaseAdmin().from("profiles").select("id, name, email, role").eq("company_id", co.id) : { data: [] },
    line ? sb.from("production_readings").select("project_id") : null,
    line ? sb.from("portfolios").select("id, name, market, project_ids") : null,
  ]);
  const lang = normLang(co?.lang), locale = LOCALE[lang] || LOCALE.ro, home = co?.default_market || "MD";
  const L = (key, vars) => oft(key, lang, vars), C = (key, vars) => lct(key, lang, vars);
  // a signed job keeps the prices its client agreed to, whatever Settings say today (lib/agreedFigures.js)
  const [E, canSee, agreed] = await Promise.all([companyEngine(co), projectVisibility(user || {}, co), agreedEngines(sb, co)]);
  const fmt = moneyFormatter({ currency: co?.currency, lang, fx: E?.fx });
  const list = withPay((raw || []).filter(canSee), stages), stats = sentOnly(allStats, list);
  const validFor = E.quoteValidityDays || 30;

  // ---- the people and the answers behind each offer
  const people = new Map(), byCode = new Map([...stats].filter(([, s]) => s.code).map(([id, s]) => [s.code, id]));
  for (const l of rowsOf(linkedRes)) people.set(l.project_id, [...(people.get(l.project_id) || []), l]);
  const requestOf = (id) => (people.get(id) || []).filter((l) => l.source === "proposal" && (l.status || "new") === "new").at(-1) || null;
  const latest = (rows) => { const m = new Map(); for (const e of rowsOf(rows)) { const id = byCode.get(e.code); if (id && !m.has(id)) m.set(id, e); } return m; };
  const declines = latest(saidNo), lastEvent = new Map([...latest(liveRes)].map(([id, e]) => [id, e.created_at]));
  const said = new Map(list.map((p) => [p.id, answered(p, stats.get(p.id), { request: requestOf(p.id), decline: declines.get(p.id) })]));

  // ---- whose turn it is, and in what order
  const moves = buildMoves({ projects: list.filter((p) => ["draft", "sent"].includes(stageOf(p))), stats, lastEvent, now, todayKey, f: NO_WORDS });
  const order = orderOffers(list, moves, { stats, todayKey, said });
  const Q = new Map(list.map((p) => [p.id, rowFigures(p, E, agreed, fmt.currency)]));

  // ---- where each house is: marked by the installer, else what its address says
  const spots = order.map(({ p }) => ({ kind: "offer", row: p, lead: (people.get(p.id) || [])[0] || null, key: projectKey(p.id), text: lookupText({ address: p.address, title: p.title, market: p.market }) }));
  const looked = await lookedUp(supabaseAdmin(), spots.flatMap((s) => [s.text, s.row.address]));

  const when = (iso) => relTime(iso, locale, now);
  const dur = (iso) => { const w = waited(iso, now); return C("dur_" + w.unit, { n: w.n }); };
  const days = (n) => C("dur_day", { n });
  const date = (v) => { const day = String(v).length === 10 ? v + "T12:00:00Z" : v; return fmtDate(day, locale, { day: "numeric", month: "long", ...(mdDayKey(day).slice(0, 4) === todayKey.slice(0, 4) ? {} : { year: "numeric" }) }); };
  const loggedAt = signedLog(rowsOf(wonLog));
  const crew = new Map((team || []).map((m) => [m.id, m.name || m.email || ""]));
  const clock = { left: TILE_MS };

  const offers = order.map(({ p, st, kind, now: turn }, i) => {
    const stage = stageOf(p), title = p.title || t("untitled", lang), client = String(p.client_name || "").trim(), who = typed(client, 80) || L("the_client");
    const contacts = people.get(p.id) || [], request = requestOf(p.id), decline = declines.get(p.id);
    const raw = [said.get(p.id) === "asked" && request?.phone, ...contacts.map((l) => l.phone), p.install_progress?.gridFile?.details?.phone, phoneInText(p.notes)].find((v) => String(v || "").trim()) || "";
    const phone = String(raw).trim(), wa = toIntlPhone(phone, p.market || home);
    const mail = p.client_email || contacts.find((l) => l.email)?.email || "";
    const n = st?.opens || 0, q = Q.get(p.id), power = Number(p.kw) || 0;
    const kw = power > 0 ? `${dec(power, Number.isInteger(power) ? 0 : 1, lang)}\u00a0${kwUnit(lang)}` : "";
    const kwh = p.batt ? (p.batt_kwh != null ? Number(p.batt_kwh) : 10) : 0;
    const panels = (Array.isArray(p.bom) ? p.bom : []).reduce((s, b) => s + (b?.kind === "panel" ? Number(b.qty) || 0 : 0), 0);
    const valid = stage === "sent" ? validity(st?.sentAt, validFor, now) : null, over = !!valid?.over;
    const plan = p.next_follow_up || null;

    // ---- what the client did, or how far the draft is: the sentence every other one leans on
    const batt = st?.battToggles > 0 && stage === "sent" ? L("say_batt") : "";
    const read = (key) => L(`${key}_read${n === 1 ? "_1" : ""}`, { who, n, when: when(st?.lastOpen || st?.sentAt) });
    const sameDay = mdDayKey(p.updated_at || p.created_at) === mdDayKey(p.created_at), left = waited(p.updated_at || p.created_at, now);
    const draft = turn && left.unit === "day" ? ["li_left", "say_left", { dur: dur(p.updated_at || p.created_at) }]
      : sameDay ? ["li_started", "say_started", { when: when(p.created_at) }] : ["li_changed", "say_changed", { when: when(p.updated_at) }];
    const why = decline ? L(["price", "time", "other_offer"].includes(decline.meta?.r) ? "r_" + decline.meta.r : "r_other") : "";
    const asks = () => [L("say_asked", { who, when: when(request.created_at) }), typed(String(request.note || "").replace(`${nt("call_kicker", lang)}: ${p.title}. `, ""))];
    const refuses = () => [L("say_no", { who, when: when(decline.created_at), why }), decline.meta?.n ? L("says", { t: typed(decline.meta.n) }) : ""];
    const did = () => (stage === "draft" ? [L(draft[1], draft[2])] : said.get(p.id) === "asked" ? asks() : said.get(p.id) === "no" ? refuses()
      : n > 0 ? [read("say"), batt] : [st?.sentAt ? L("say_fresh", { when: when(st.sentAt) }) : L("say_out")]);

    const back = wa || phone ? "li_call" : "li_back";
    const signed = stage === "won" ? signedDay(p, { acceptedAt: st?.acceptedAt, stages: stages.filter((m) => m.project_id === p.id), loggedAt: loggedAt.get(p.id) }) : null;
    const step = stage === "won" ? jobSteps(p, { today: todayKey, wonDay: signed }).current : null, at = step ? L("at_" + step) : "";
    const [li, ...say] = {
      live: () => [L("li_live", { n: Math.max(1, n) }), L("say_live", { who }), batt],
      asked: () => [L("li_asked", { when: when(request.created_at) }), ...asks()],
      no: () => [L("li_no", { when: when(decline.created_at), why }), ...refuses()],
      hot: () => [read("li"), read("say"), batt],
      wait: () => [read("li"), read("say"), batt, turn ? "" : L("say_idle")],
      quiet: () => [L("li_quiet", { n, dur: dur(st.lastOpen) }), L("say_quiet", { who, n, dur: dur(st.lastOpen) })],
      unread: () => [L(over ? "li_unread_over" : "li_unread", { dur: dur(st.sentAt) }), L("say_unread", { when: when(st.sentAt) })],
      draft: () => [L(draft[0], draft[2]), L(draft[1], draft[2])],
      call: () => [plan < todayKey ? L(back + "_late", { date: date(plan) }) : L(back, { when: dayWhen(plan, todayKey, lang) }), L("say_call", { when: dayWhen(plan, todayKey, lang) }), ...did()],
      again: () => [L(back, { when: dayWhen(plan, todayKey, lang) }), ...did(), C("say_again", { when: dayWhen(plan, todayKey, lang) })],
      fresh: () => (st?.sentAt ? [L("li_fresh", { when: when(st.sentAt) }), L("say_fresh", { when: when(st.sentAt) })] : [L("li_out"), L("say_out")]),
      won: () => [signed === todayKey ? L("li_won_today", { step: at }) : signed ? L("li_won", { date: date(signed), step: at }) : L("li_won_0", { step: at }),
        signed === todayKey ? L("say_won_today", { who }) : signed ? L("say_won", { who, date: date(signed) }) : L("say_won_0", { who }), step === "done" ? L("say_system") : L("say_job", { step: at })],
      lost: () => (n > 0 ? [L("li_lost", { n }), L(n === 1 ? "say_lost_1" : "say_lost", { who, n, when: when(st.lastOpen || st.sentAt) })] : [L("li_lost_0"), L("say_lost_0", { who })]),
    }[kind]();
    if (over) say.push(L("say_over", { date: date(valid.until) }));

    const tile = tileOf(p, clock), s = spots[i], found = placeOf(s, looked);
    // a roof somebody drew over the photograph is the house itself, wherever the address points
    const place = tile ? { at: tile.at, how: "pin" } : found && found.how !== "district" ? { at: found.at, how: found.how, r: areaOf(found) } : null;
    const how = tile ? "pin" : found?.how || null, sure = how === "pin";
    const seconds = Number(st?.seconds) || 0, minutes = Math.round(seconds / 60);
    const spent = seconds <= 0 || stage === "draft" ? "" : seconds < 60 ? L("under_min") : minutes < 120 ? C("dur_minute", { n: minutes }) : C("dur_hour", { n: Math.round(minutes / 60) });
    const owner = crew.size > 1 ? crew.get(p.owner_id) : "";

    return {
      id: p.id, kind, now: turn, stage, title, client, sub: client && client !== title ? client : p.address || "",
      phone, tel: phone.replace(/[^\d+]/g, ""), wa, mail, addr: p.address || "", note: String(p.notes || "").trim(), market: p.market && p.market !== home ? p.market : "",
      owner: owner ? { ini: initials(owner), name: owner } : null,
      price: power > 0 ? fmt(q.grossCost) : "", gross: power > 0 ? q.grossCost : 0, sys: kw ? [kw, kwh > 0 && L("batt")].filter(Boolean).join(", ") : t("q_no_system", lang),
      li, say: say.filter(Boolean).join(" "),
      stageText: stage === "sent" ? (st?.sentAt ? L("out_since", { date: date(st.sentAt) }) : L("out_0")) : t("st_" + stage, lang), over,
      facts: [
        power > 0 && [L("f_price"), fmt(q.grossCost), ""],
        [C("w_system"), kw || t("q_no_system", lang), kw ? [panels > 0 && dt("mp_f_panels", lang, { n: panels }), kwh > 0 ? dt("mp_f_batt", lang, { kwh: `${dec(kwh, Number.isInteger(kwh) ? 0 : 1, lang)}\u00a0${kwhUnit(lang)}` }) : L("f_batt_0")].filter(Boolean).join(", ") : ""],
        power > 0 && [C("w_back"), paybackText(q.payback, E.horizon, lang), ""],
        stage === "draft" ? [L("f_valid"), days(validFor), L("f_from")] : valid ? [L(over ? "f_over" : "f_until"), date(valid.until), ""] : null,
      ].filter(Boolean),
      past: storyWords(storyOf(offerEvents(p, st)), { todayKey, lang }), spent: spent ? L(n === 1 ? "h_read_1" : "h_read", { dur: spent }) : "",
      code: st?.code || "", ready: power > 0, plan, online: !!st?.acceptedAt, contact: contacts[0]?.id || null,
      roof: tile, place, rev: [p.updated_at, st?.sentAt, n, seconds].join(" "),
      where: sure ? "" : how === "street" ? C("pic_street") : how === "estimate" ? C("pic_est") : how === "town" ? dt("mp_town", lang) : how === "district" ? dt("mp_district", lang) : C("pic_none"),
      // the house is marked in the offer's own first step
      fix: sure ? null : { href: `/projects/${p.id}#qs-client`, label: dt(found ? "mp_mark" : "mp_add", lang) },
      ask: s.text && !["pin", "street"].includes(how) && !looked.has(geoKey(s.text)) ? { key: s.key, mark: markOf(geoKey(s.text)) } : null,
      made: Date.parse(p.created_at) || 0, find: searchKey({ name: `${title} ${client}`, phone, mail, note: "", addr: p.address }),
    };
  });

  // ---- the four stages, whatever the list below is narrowed to; what is out with clients is the dashboard's own sum
  const band = STAGES.map((key) => {
    const rows = list.filter((p) => stageOf(p) === key);
    return { key, label: L("st_" + key), n: rows.length, sum: fmt(rows.reduce((s, p) => s + Q.get(p.id).grossCost, 0)), count: rows.length ? L("count", { n: rows.length }) : L("count_0") };
  });

  // ---- the line under the title: who read their offer, by name, because that is who to call
  const name = (o) => o.client || o.title, live = offers.find((o) => o.kind === "live"), hot = offers.filter((o) => o.kind === "hot"), turns = offers.filter((o) => o.now).length;
  const lineText = !offers.length ? "" : live ? L("sum_live", { who: name(live) })
    : hot.length === 1 ? L("sum_1", { a: name(hot[0]), when: when(stats.get(hot[0].id)?.lastOpen) })
    : hot.length === 2 ? L("sum_2", { a: name(hot[0]), b: name(hot[1]) }) : hot.length ? L("sum_n", { n: hot.length })
    : turns ? L("sum_wait", { n: turns }) : L("sum_clear");

  // ---- what an older link asks for: the offers it means, under its own name
  let only = null;
  if (VIEWS.includes(view)) {
    const wf = line ? workflowsFor({ projects: list, stats, leads: rowsOf(linkedRes), readingsBy: new Set(rowsOf(readingsRes).map((r) => r.project_id)), portfolios: rowsOf(portfoliosRes), now, todayKey }) : null;
    const ids = order.filter(({ p, st }) => inView(view, { p, st, over: !!validity(st?.sentAt, validFor, now)?.over, w: wf?.get(p.id) }, todayKey)).map(({ p }) => p.id);
    only = { key: view, label: VIEW_LABEL[view]?.(lang) || t("q_view_" + view, lang), ids };
  }

  return {
    offers, band, line: lineText, view: only, lang, market: home, todayKey, title: capital(t("projects_title", lang)), company: co?.name || "",
    validFor: days(validFor), canDelete: (team || []).find((m) => m.id === user?.id)?.role === "owner",
  };
}
