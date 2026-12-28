// app/(app)/dashboard/map/clients.js — the dashboard's clients, put into words for the map (ClientMap.jsx): one entry per
// client with its place, its short line for the list, and everything its card says. Server only: the town list and the
// workflow stay here, and the browser gets finished sentences in the reader's language. Who is listed, in which order and
// where each one stands comes from lib/clientMap.js; what waits, and why, from the same rows as the dashboard's to-do list
// (../read.js), so the two pages never say different things about one client.
import { areaOf, lookupText, mapClients, markOf as mark, placeOf, visitDays } from "../../../../lib/clientMap.js";
import { fold, hasStreet, hubOf, mapTowns, townName, townOf, townRadius } from "../../../../lib/mdTowns.js";
import { geoKey } from "../../../../lib/roofSite.js";
import { lookedUp } from "../../../../lib/roofSiteServer.js";
import { supabaseAdmin } from "../../../../lib/supabase.js";
import { VISIT_KINDS } from "../../../../lib/crewVisits.js";
import { addDays, callbackOf } from "../../../../lib/leadCallback.js";
import { leadChannel } from "../../../../lib/leadChannels.js";
import { jobSteps } from "../../../../lib/jobSteps.js";
import { describe } from "../../../../lib/workflowText.js";
import { fmtDate, fmtTime } from "../../../../lib/tz.js";
import { dec } from "../../../../lib/decimals.js";
import { emptyText } from "../../../../lib/emptyValue.js";
import { t } from "../../../../lib/i18n.js";
import { dt } from "../../../../lib/dashText.js";
import { paybackText } from "../../../../lib/paybackText.js";
import { jt } from "../../../../lib/jobText.js";
import { money } from "../../../../lib/payText.js";
import { plt } from "../../../../lib/plantText.js";
import { kwUnit, kwhUnit } from "../../../p/[code]/text.js";
import { actWords, readDay, topFigures } from "../read.js";

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const ring = (r) => Array.isArray(r) && r.length >= 3;

/** The clients of the day in the map's order, and the addresses to look for among those already looked up. */
function clientRows(day) {
  const home = day.co?.default_market || "MD";
  const at = (l) => ({ ...l, market: l.market || home });
  const rows = mapClients({ projects: day.list, leads: day.leads.map(at), linkedLeads: day.linkedLeads, moves: day.moves, visits: day.visits, isLive: day.isLive, now: day.now })
    .map((c) => ({ ...c, text: lookupText({ address: c.row.address, title: c.kind === "lead" ? "" : c.row.title, market: c.row.market }) }));
  return { rows, addresses: rows.flatMap((c) => [c.text, c.row.address]) };
}

/**
 * @param {Awaited<ReturnType<typeof readDay>>} day
 * @param {ReturnType<typeof clientRows>["rows"]} rows
 * @param {Map<string, [number, number]>} looked  lib/roofSiteServer.js lookedUp()
 * @returns {{ clients: object[], days: object[], places: Record<string, { name: string, hub: string, at: [number, number], r: number, rank: number }>,
 *             towns: [string, number, number, 0|1, number][] }}  `places`: the towns clients are in; `towns`: the names on the map
 */
function clientWords(day, rows, looked) {
  const { lang, locale, E, fmt, inEur, now, todayKey, wf, stats, stages, Q, health, crews, phones, dayHour, when } = day;
  const D = (key, vars) => dt(key, lang, vars), nameless = t("untitled", lang);
  const crewName = new Map(crews.map((c) => [c.id, c.name]));
  const date = (iso, o = { day: "numeric", month: "long" }) => fmtDate(String(iso).length === 10 ? iso + "T12:00:00Z" : iso, locale, o);
  const spotOf = (town) => `${fold(town.ro)}|${town.raion}`;

  // a contact's visit is the installer's own; a crew's has its kind and, when it is known, whose it is
  const visitWhat = (v) => (v.kind === "visit" ? D("wk_visit")
    : [VISIT_KINDS.includes(v.kind) && v.kind !== "other" ? jt("k_" + v.kind, lang) : D("wk_crew_other"), v.crew && crewName.get(v.crew)].filter(Boolean).join(", "));
  const visitWhen = (v) => (v.day < todayKey ? D("mp_under") : dayHour(v.at));
  // in the list and on the map: a day of the coming week needs no date, "Tuesday, 09:00"; a later one needs no weekday
  const visitSoon = (v) => (v.day <= addDays(todayKey, 1) ? visitWhen(v)
    : `${date(v.at, v.day < addDays(todayKey, 7) ? { weekday: "long" } : { day: "numeric", month: "short" })}, ${fmtTime(v.at, locale)}`);

  const system = (r) => {
    const kwh = r.batt ? (r.batt_kwh != null ? Number(r.batt_kwh) : 10) : 0;
    const panels = (Array.isArray(r.bom) ? r.bom : []).reduce((n, l) => n + (l?.kind === "panel" ? Number(l.qty) || 0 : 0), 0);
    return { l: D("mp_f_system"), v: Number(r.kw) > 0 ? `${dec(r.kw, 1, lang)}\u00a0${kwUnit(lang)}` : emptyText(lang),
      s: [panels > 0 && D("mp_f_panels", { n: panels }), kwh > 0 && D("mp_f_batt", { kwh: `${dec(kwh, 1, lang)}\u00a0${kwhUnit(lang)}` })].filter(Boolean).join(", ") };
  };
  // a draft with no power yet has no price and no payback either
  const price = (r) => (Number(r.kw) > 0 ? fmt(Q.get(r.id).grossCost) : emptyText(lang));
  const visitFact = (v) => ({ l: D("mp_f_visit"), v: v ? capital(visitWhen(v)) : D("mp_f_visit_0"), s: v ? visitWhat(v) : "" });

  /** The facts of the card, the four that matter where the client is now; an offer with a visit to come has a fifth. */
  function facts(c, job) {
    const r = c.row, next = c.visits[0];
    if (c.kind === "lead") {
      const e = r.estimate, sum = Number(e?.costLocal);
      return [
        { l: D("mp_f_source"), v: t("lead_ch_" + leadChannel(r), lang) },
        { l: D("mp_f_wrote"), v: date(r.created_at), s: when(r.created_at) },
        visitFact(next),
        Number(e?.kw) > 0
          ? { l: D("mp_f_seen"), v: `${dec(e.kw, 1, lang)}\u00a0${kwUnit(lang)}`, s: sum > 0 ? money(Math.round(sum) * 100, e.currency || fmt.currency, lang) : "" }
          : { l: D("mp_f_seen"), v: D("mp_f_seen_0") },
      ];
    }
    if (c.kind === "offer") {
      const st = stats.get(r.id);
      return [
        { l: D("mp_f_value"), v: price(r) },
        system(r),
        { l: D("mp_f_opens"), v: st?.opens ? D("mp_f_opens_n", { n: st.opens }) : st?.sentAt ? D("op_none") : D("op_unsent"), s: st?.opens && st.lastOpen ? D("f_read_s", { when: when(st.lastOpen) }) : "" },
        { l: D("mp_f_back"), v: Number(r.kw) > 0 ? paybackText(Q.get(r.id).payback, E.horizon, lang) : emptyText(lang) },
        ...(next ? [visitFact(next)] : []),
      ];
    }
    if (c.kind === "job") {
      // what came in, of everything the job is invoiced in; a job on an older single invoice says whether its advance is in
      const mine = r.pay ? stages.filter((m) => m.project_id === r.id && m.status !== "void") : [];
      const advance = job.steps.find((s) => s.id === "deposit");
      return [
        { l: D("mp_f_contract"), v: price(r) },
        mine.length
          ? { l: D("mp_f_paid"), v: fmt(mine.reduce((n, m) => n + inEur(m.paid_minor, m.currency), 0)), s: D("mp_f_of", { sum: fmt(mine.reduce((n, m) => n + inEur(m.amount_minor, m.currency), 0)) }) }
          : { l: jt("col_deposit", lang), v: advance?.at ? date(advance.at) : jt("js_missed", lang) },
        { l: D("mp_f_step"), v: D("steps_n", { d: Math.min(job.done + 1, job.total), n: job.total }), s: jt("col_" + job.current, lang) },
        next ? visitFact(next) : system(r),
      ];
    }
    const h = health.get(r.id), year = Q.get(r.id).prod0;
    return [
      { l: D("mp_f_contract"), v: price(r) },
      system(r),
      next ? visitFact(next) : { l: D("mp_f_year"), v: year > 0 ? `${Math.round(year).toLocaleString(locale)}\u00a0${kwhUnit(lang)}` : emptyText(lang), s: year > 0 ? D("mp_f_year_s") : "" },
      h?.ratio != null ? { l: D("mp_f_share"), v: Math.round(h.ratio * 100) + "%", s: h.months ? D("mp_f_share_s", { n: h.months }) : "" } : { l: D("mp_f_share"), v: capital(D("s_noread")) },
    ];
  }

  /** The few words beside a client with nothing to do for them now. */
  function calmLine(c, job) {
    const r = c.row, next = c.visits[0];
    if (next) return c.kind === "lead" ? capital(D("s_visit", { when: visitSoon(next) })) : `${visitWhat(next)}, ${visitSoon(next)}`;
    if (c.kind === "lead") {
      const back = callbackOf(r);
      return capital(back && back > todayKey ? D("s_callback", { date: date(back) }) : D(r.status === "contacted" ? "s_contacted" : "s_new"));
    }
    if (c.kind === "offer") {
      const st = stats.get(r.id);
      return capital(r.status === "draft" ? D("s_draft") : st?.opens ? D("s_read", { n: st.opens }) : D("s_unread"));
    }
    if (c.kind === "job") return [jt("col_" + job.current, lang), job.who && lower(jt("js_who_" + job.who, lang))].filter(Boolean).join(", ");
    const h = health.get(r.id);
    return capital(h?.ratio != null ? D("s_ratio", { p: Math.round(h.ratio * 100) }) : D("s_noread"));
  }

  const places = {}, towns = mapTowns();
  const rank = new Map(towns.map((x, i) => [spotOf(x), i]));
  const clients = rows.map((c) => {
    const r = c.row, contact = c.kind === "lead";
    const place = placeOf(c, looked), town = place?.town || null, spot = town ? spotOf(town) : null;
    if (spot && !places[spot]) places[spot] = { name: townName(town, lang), hub: townName(hubOf(town) || town, lang), at: [town.lat, town.lon], r: townRadius(town), rank: rank.get(spot) ?? 999 };

    const full = (contact ? r.name : r.title || r.client_name) || nameless;
    // on the map the town is under the name, or around it: "Vila Popescu, Chișinău" is "Vila Popescu" there
    const cut = full.lastIndexOf(","), last = cut > 0 ? full.slice(cut + 1).trim() : "";
    const name = last && (townOf({ address: last }) || (town && [fold(town.ro), fold(town.ru)].includes(fold(last)))) ? full.slice(0, cut).trim() : full;

    const job = c.kind === "job" ? jobSteps(r, { today: todayKey, wonDay: stats.get(r.id)?.acceptedAt || null }) : null;
    const w = describe(wf.get(contact ? "lead:" + r.id : r.id), lang, now);
    const phone = contact ? r.phone || "" : phones.get(r.id) || "", mail = contact ? r.email || "" : "";
    const own = contact ? `/leads#${r.id}` : `/projects/${r.id}`;
    const talk = phone ? [{ type: "tel", phone, label: t("dx_act_call", lang) }, { type: "wa", phone, label: t("dx_act_wa", lang) }] : [];
    const knows = hasStreet(r.address), approximate = place?.how !== "pin", found = !approximate || place?.how === "street";
    return {
      key: c.key, id: r.id, kind: c.kind, full, name, town: town ? townName(town, lang) : "", spot,
      at: place?.at || null, how: place?.how || null, r: areaOf(place),
      // worth a question to the map service: there is a street, and all that is known of it is the town
      ask: c.text && !found && !looked.has(geoKey(c.text)) ? mark(geoKey(c.text)) : "",
      drawn: !contact && !approximate && (r.site_design?.planes || []).some?.((p) => ring(p?.polygon)) ? String(r.updated_at || "") : "",
      // where it can be put right: the house is marked in the offer's own first step, a contact's address in its form on the Contacte page
      fix: !approximate ? null : contact ? (knows ? null : { href: own + ":address", label: D("mp_add") }) : { href: `/projects/${r.id}#qs-client`, label: D(place ? "mp_mark" : "mp_add") },
      move: c.move && { key: c.move.key, kind: c.move.kind, brief: capital(c.move.brief || ""), reason: c.move.reason, note: c.move.note || "", ago: c.move.ago, urgent: !!c.move.urgent, actions: c.move.actions || [] },
      line: calmLine(c, job), stage: job && job.current !== "done" ? jt("col_" + job.current, lang) : w?.stage || "", calm: w?.why || D("mp_calm"),
      talk: contact ? [...talk, { type: "lead_quote", id: r.id, label: t("lead_make_quote", lang) }] : talk,
      who: [!contact && r.client_name && fold(r.client_name) !== fold(full) ? r.client_name : "", phone, mail].filter(Boolean).join(", "),
      facts: facts(c, job),
      steps: job ? job.steps.map((s) => ({ id: s.id, state: s.state, label: jt("col_" + s.id, lang),
        note: s.state === "done" ? (s.at ? date(s.at) : "") : s.state === "current" ? jt("js_who_" + (job.who || "you"), lang) : s.state === "missed" ? jt("js_missed", lang) : "" })) : null,
      wrote: contact ? String(r.note || "").trim() : "",
      open: { type: "link", href: own + (c.kind === "job" || c.kind === "system" ? "#workflow" : ""), label: D(contact ? "mp_open_lead" : c.kind === "offer" ? "open_offer" : "open_job") },
      visits: c.visits.map((v) => ({ day: v.day, hour: v.day < todayKey ? D("mp_under") : fmtTime(v.at, locale), what: visitWhat(v), when: visitSoon(v) })),
    };
  });

  // the visits by day; one that began yesterday and is not over is today's
  const by = new Map();
  for (const { day: d, items } of visitDays(rows)) {
    const k = d < todayKey ? todayKey : d;
    by.set(k, [...(by.get(k) || []), ...items.map((v) => ({ key: v.key, what: visitWhat(v), hour: d < todayKey ? D("mp_under") : fmtTime(v.at, locale) }))]);
  }
  const days = [...by].map(([d, items]) => ({ day: d, items,
    label: d === todayKey ? D("wk_today") : d === addDays(todayKey, 1) ? D("wk_tomorrow") : capital(date(d, { weekday: "long", day: "numeric", month: "long" })) }));

  return { clients, days, places, towns: towns.map((x) => [townName(x, lang), x.lat, x.lon, x.big ? 1 : 0, x.rank]) };
}

/** All that the map shows, in the reader's language: what page.jsx opens it with, and what it reads again while it is open (app/api/client-map). */
export async function mapDay() {
  const day = await readDay();
  const { lang, locale, now, todayKey } = day, { rows, addresses } = clientRows(day);
  const [looked, top] = await Promise.all([lookedUp(supabaseAdmin(), addresses), topFigures(day)]);
  return {
    now, lang, todayKey, date: capital(fmtDate(new Date(now).toISOString(), locale, { weekday: "long", day: "numeric", month: "long" })),
    ...clientWords(day, rows, looked),
    figures: (top.first || [top.withClients, top.cash, top.active]).filter(Boolean).map(({ label, value, href }) => ({ label, value, href })),
    labels: { ...actWords(lang), home: t("nav_dashboard", lang), quote: t("btn_new_quote", lang), photo: plt("ly_attr", lang) },
  };
}
