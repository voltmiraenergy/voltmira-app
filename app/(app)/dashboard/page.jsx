// app/(app)/dashboard/page.jsx — the installer's first screen of the day. Server component: real data, RLS-scoped.
//
// The user's pick of 2026-12-27: the full dashboard of before, on today's rules. Top to bottom: the greeting, with what
// waits and what is out with clients; four numbers, each a link to its list; what needs doing, most urgent first, every
// row with the button that moves it on, beside the jobs by phase and who is reading the offers; the book in one tabbed
// card (recent quotes, leads, installations, paperwork, figures, activity); the installed base. The button in the header
// opens every client on a map (map/page.jsx). The rows are read once, in read.js, for both. Every number is computed from
// rows the app already stores; nothing on this page is illustrative.
import "../dx.css";
import "./dashboard.css";
import { Fragment } from "react";
import { cookies } from "next/headers";
import Link from "next/link";
import { Map as MapIcon, Plus } from "lucide-react";
import { supabaseServer } from "../../../lib/supabase.js";
import { t } from "../../../lib/i18n.js";
import { mdDayKey, fmtDate, APP_TZ } from "../../../lib/tz.js";
import { addDays } from "../../../lib/leadCallback.js";
import { dec } from "../../../lib/decimals.js";
import { kwUnit } from "../../p/[code]/text.js";
import { emptyText } from "../../../lib/emptyValue.js";
import { leadChannel } from "../../../lib/leadChannels.js";
import { systemRatio } from "../../../lib/yieldCalibration.js";
import { shortAgo } from "../../../lib/relTime.js";
import { paperworkFor } from "../../../lib/paperwork.js";
import { LIVE_WINDOW_MIN } from "../../../lib/dashboardMoves.js";
import { jobSteps } from "../../../lib/jobSteps.js";
import { portfolioIndex, PHASE, PHASES, PORTFOLIO_MARKETS } from "../../../lib/workflow.js";
import { wt, describe } from "../../../lib/workflowText.js";
import { jt } from "../../../lib/jobText.js";
import { dt } from "../../../lib/dashText.js";
import { paybackText } from "../../../lib/paybackText.js";
import Avatar from "../../../lib/Avatar.jsx";
import ActivityText from "../../../components/ActivityText.jsx";
import NewQuoteOffline from "../../../components/NewQuoteOffline.jsx";
import SearchButton from "../../../components/SearchButton.jsx";
import { OFFER_TONE, tagClass } from "../../../components/ui/tagClass.js";
import LeadActions from "../leads/LeadActions.jsx";
import Numbers from "../activity/Numbers.jsx";
import { bookFigures } from "../activity/figures.js";
import { kindOf } from "../activity/kind.js";
import { actWords, kindWords, readDay, rowsOf, topFigures } from "./read.js";
import AutoRefresh from "./AutoRefresh.jsx";
import DashTabs from "./DashTabs.jsx";
import InstallBoard from "./InstallBoard.jsx";
import LoanApps from "./LoanApps.jsx";
import NextMoves from "./NextMoves.jsx";
import OnboardingChecklist from "./OnboardingChecklist.jsx";
import Phases from "./Phases.jsx";
import TodoLine from "./TodoLine.jsx";
import { widest } from "./whole.jsx";

export const dynamic = "force-dynamic";
export const metadata = { title: "Dashboard | VoltMira Studio" };

const DAY = 864e5;
const PHASE_SHOW = 6;   // jobs shown when a phase is opened
const TAB_SHOW = 6;     // rows in a tab of the book
// where a phase's whole list is, and what the link to it says
const PHASE_ALL = { sell: ["/projects", "bk_quotes"], close: ["/jobs", "bk_jobs"], build: ["/jobs", "bk_jobs"], run: ["/service", "ph_systems"] };

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const leadHref = (l) => (l?.id ? `/leads#${l.id}` : "/leads");   // that contact, open
/** "**bold** plain" as React nodes; only the dictionaries write these marks. */
const rich = (s) => s.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part));

export default async function Dashboard() {
  const sb = await supabaseServer();
  const [day, actsRes] = await Promise.all([
    readDay(),
    sb.from("activity").select("*").order("created_at", { ascending: false }).limit(40),
  ]);
  const { co, lang, locale, E, fmt, now, todayKey, demo, name, list, byId, stats, leads, linkedLeads, portfolios,
    Q, gross, wf, moves, readingsBy, degr, isLive, lastEvent, weekEvents, when } = day;
  const nameless = t("untitled", lang);
  const none = emptyText(lang);
  const emptyWorkspace = list.length === 0 && leads.length === 0;

  // ---------- the greeting ----------
  // the actor's name falls back to the e-mail when none is set; greet without one then
  const first = name.includes("@") ? "" : name.trim().split(/\s+/)[0] || "";
  const hour = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: APP_TZ }).format(new Date(now)));
  // whoever is still up after midnight is not greeted with a good morning
  const greet = t(hour >= 5 && hour < 12 ? "dx_greet_morning" : hour >= 12 && hour < 18 ? "dx_greet_afternoon" : "dx_greet_evening", lang);
  const dateLine = capital(new Date(now).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long", timeZone: APP_TZ }));

  // ---------- the numbers on top (read.js, shared with the map) ----------
  const sumOf = (rows) => rows.reduce((s, r) => s + (gross.get(r.id) || 0), 0);
  const signed = list.filter((r) => r.status === "won"), active = signed.filter((r) => !isLive(r));
  const top = await topFigures(day);
  const figures = top.first || [top.withClients, top.winRate, top.active, top.cash];

  // ---------- the jobs by phase, each phase's most urgent first ----------
  const leadById = new Map(leads.map((l) => [l.id, l]));
  const onLine = [...wf.values()].filter((w) => w && !w.lost && PHASE[w.stage]);
  const stuck = onLine.filter((w) => w.kind === "project" && w.stuck).length;
  const phases = PHASES.map((id) => {
    const items = onLine.filter((w) => PHASE[w.stage] === id)
      .sort((a, b) => (b.stuck - a.stuck) || (b.gap - a.gap) || ((b.idle ?? -1) - (a.idle ?? -1)));
    const value = items.reduce((s, w) => s + (w.kind === "project" ? gross.get(w.id) || 0 : 0), 0);
    return {
      id, label: wt("ph_" + id, lang), n: items.length, value: value > 0 ? fmt.compact(value) : "", stuck: items.filter((w) => w.stuck).length,
      jobs: items.slice(0, PHASE_SHOW).map((w) => {
        const d = describe(w, lang, now);
        const lead = w.kind === "lead" ? leadById.get(w.id) : null, r = lead ? null : byId.get(w.id);
        return {
          key: `phase:${w.kind}:${w.id}`, title: lead?.name || r?.title || nameless, sub: lead ? lead.phone || lead.email || "" : r?.client_name || "",
          href: lead ? leadHref(lead) : `/projects/${w.id}#workflow`, stage: d.stage, stuck: !!w.stuck, when: w.stuck ? d.stuckShort : d.days,
          actions: [w.next?.act && { ...w.next.act, label: d.next }, w.next?.alt && d.alt && { ...w.next.alt, label: d.alt }].filter(Boolean),
        };
      }),
      more: items.length > PHASE_SHOW ? { href: PHASE_ALL[id][0], label: dt(PHASE_ALL[id][1], lang) } : null,
    };
  });
  // signed work no portfolio holds yet: said once a portfolio exists, or once there are two jobs to put in one
  const packed = portfolioIndex(portfolios);
  const loose = signed.filter((r) => PORTFOLIO_MARKETS.includes(r.market) && !packed.byProject.has(r.id));
  const pack = loose.length > (portfolios.length ? 0 : 1)
    ? { line: dt("pf_line", lang, { n: loose.length, v: fmt.compact(sumOf(loose)) }), cta: wt("pp_lender_cta", lang) } : null;

  // ---------- the pulse: how often offers were opened this week, how many, how long one is read, and what clients did ----------
  const since = (iso, days) => !!iso && now - Date.parse(iso) <= days * DAY;
  const opens = weekEvents.filter((e) => e.kind === "open");
  // an offer's last open is also kept on the offer itself, so one opened this week counts even when its events have been
  // trimmed (or, in a demo, were never written)
  const lastOpens = [...stats].filter(([pid, st]) => byId.has(pid) && since(st.lastOpen, 7));
  const weekOffers = new Set([...opens.map((e) => e.pid), ...lastOpens.map(([pid]) => pid)]).size;
  const read = [...stats.values()].filter((st) => st.seconds > 0 && since(st.lastOpen, 30));
  const minutes = read.length ? Math.max(1, Math.round(read.reduce((s, st) => s + st.seconds, 0) / read.length / 60)) : null;
  const read24 = [...stats.values()].filter((st) => since(st.lastOpen, 1)).length;
  const reading = (pid) => lastEvent.has(pid) && now - Date.parse(lastEvent.get(pid)) <= LIVE_WINDOW_MIN * 6e4;
  const heard = new Set();
  const feed = [...weekEvents, ...lastOpens.map(([pid, st]) => ({ pid, kind: "open", created_at: st.lastOpen }))]
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .filter((e) => byId.has(e.pid) && !heard.has(e.pid + e.kind) && heard.add(e.pid + e.kind))
    .slice(0, 5);

  // ---------- the book's tabs ----------
  const recent = list.slice(0, TAB_SHOW);
  const openLeads = leads.filter((l) => !l.status || l.status === "new" || l.status === "contacted");
  // Being installed: signed, not live, and at least one step recorded after the signature. A job nobody has started is a
  // "start the job" row in the to-do list instead.
  const building = active.map((r) => ({ r, s: jobSteps(r, { today: todayKey, wonDay: stats.get(r.id)?.acceptedAt || null }) }))
    .filter((x) => x.s.done > 1).sort((a, b) => b.s.done - a.s.done);
  const jobs = building.slice(0, TAB_SHOW).map(({ r, s }) => ({
    key: "inst:" + r.id, title: r.title || nameless, client: r.client_name || "", href: `/projects/${r.id}#workflow`, count: dt("steps_n", lang, { d: s.done, n: s.total }),
    who: s.who ? jt("js_who_" + s.who, lang) : "", next: jt("col_" + s.current, lang),
    steps: s.steps.map((x) => ({ id: x.id, state: x.state, label: jt("col_" + x.id, lang) })),
    actions: [{ type: "step", projectId: r.id, step: s.current, label: jt("js_do_" + s.current, lang) }],
  }));
  // signed jobs with a document still open (lib/paperwork.js, the same rules as /documents)
  const papers = signed.map((r) => {
    const st = stats.get(r.id);
    return { r, ...paperworkFor(r, st ? { code: st.code, created_at: st.sentAt, accepted_at: st.acceptedAt } : null) };
  }).filter((x) => x.missing.length);
  const opensOf = (st) => (!st?.sentAt ? dt("op_unsent", lang) : st.opens ? dt("op_n", lang, { n: st.opens, when: shortAgo(st.lastOpen || st.sentAt, lang, now) }) : dt("op_none", lang));
  const acts = rowsOf(actsRes);
  const dayLabel = (iso) => {
    const k = mdDayKey(iso);
    return k === todayKey ? t("day_today", lang) : k === addDays(todayKey, -1) ? t("day_yesterday", lang) : fmtDate(iso, locale, { day: "numeric", month: "long" });
  };
  const empty = (key) => <div className="empty"><b>{t(`empty_${key}_t`, lang)}</b>{t(`empty_${key}_s`, lang)}</div>;

  const tabs = [
    {
      id: "quotes", label: t("recent_projects", lang), href: "/projects", link: dt("bk_quotes", lang),
      content: recent.length ? (
        <div className="tbl-wrap dx-tbl-wrap"><table className="tbl dx-tbl">
          <thead><tr>
            <th>{t("col_project", lang)}</th><th>{t("col_system", lang)}</th><th>{dt("col_opens", lang)}</th>
            <th>{t("col_payback", lang)}</th><th>{t("col_value", lang)}</th><th>{t("col_status", lang)}</th>
          </tr></thead>
          <tbody>
            {recent.map((p) => {
              const q = Q.get(p.id), st = stats.get(p.id);
              const sized = Number(p.kw) > 0;   // a draft with no power yet has no price and no payback either
              return (
                <tr key={p.id}>
                  <td>
                    <div className="row-id">
                      <Avatar name={p.title || p.client_name} size={34} title={p.title || nameless} />
                      <div className="row-id-tx">
                        <Link className="t-title" href={`/projects/${p.id}`}>{p.title || nameless}</Link>
                        <div className="t-sub">{p.client_name || ""}</div>
                      </div>
                    </div>
                  </td>
                  <td className="dx-num">{sized ? `${dec(p.kw, 1, lang)} ${kwUnit(lang)}${p.batt ? t("pp_plus_batt", lang) : ""}` : none}</td>
                  <td className={"dx-eng" + (st?.opens >= 3 ? " hot" : "")} data-l={dt("col_opens", lang)}>{opensOf(st)}</td>
                  <td className="dx-num" data-l={t("col_payback", lang)}>{sized ? paybackText(q.payback, E.horizon, lang) : none}</td>
                  <td className="dx-num">{sized ? fmt(q.grossCost) : none}</td>
                  <td><span className={tagClass(OFFER_TONE[p.status])}>{t("st_" + p.status, lang)}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table></div>
      ) : empty("noproj"),
    },
    {
      id: "leads", label: t("incoming_leads", lang), count: openLeads.length, href: "/leads", link: dt("bk_leads", lang),
      content: openLeads.length ? (
        <ul className="dx-leads">
          {openLeads.slice(0, TAB_SHOW).map((l) => (
            <li key={l.id}>
              <Avatar name={l.name} size={34} title={l.name || nameless} />
              <div className="dx-lead-tx">
                <div className="dx-lead-top">
                  <Link href={leadHref(l)}>{l.name || nameless}</Link>
                  {l.hot && <span className="dx-hot">{t("hot", lang)}</span>}
                  <span className="dx-lead-ch">{t("lead_ch_" + leadChannel(l), lang)}</span>
                  <time>{shortAgo(l.created_at, lang, now)}</time>
                </div>
                {l.note && <p className="dx-lead-note">{l.note}</p>}
                <div className="dx-lead-bottom">
                  {l.phone && <a className="dx-phone" href={`tel:${l.phone.replace(/\s+/g, "")}`}>{l.phone}</a>}
                  <LeadActions id={l.id} status={l.status || "new"} projectId={l.project_id} lang={lang} />
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : empty("noleads"),
    },
    {
      id: "installs", label: t("dash_installing", lang), count: building.length, href: "/jobs", link: dt("bk_jobs", lang), note: jobs.length ? dt("bk_inst", lang) : "",
      content: jobs.length ? <InstallBoard jobs={jobs} labels={{ next: t("dash_next", lang), acts: actWords(lang) }} todayKey={todayKey} lang={lang} /> : empty("noinstall"),
    },
    {
      id: "papers", label: t("doc_dash_title", lang), count: papers.length, href: "/documents", link: t("doc_dash_open", lang), note: papers.length ? t("doc_dash_sub", lang) : "",
      content: papers.length ? (
        <ul className="dx-paper-list">
          {papers.slice(0, 8).map(({ r, missing }) => (
            <li key={r.id}>
              <Link href={`/projects/${r.id}#workflow`} className="dx-paper-who"><b>{r.title || nameless}</b><small>{r.client_name || ""}</small></Link>
              <span className="dx-paper-tags">{missing.map((k) => <span key={k} className={tagClass("warn")}>{t("doc_short_" + k, lang)}</span>)}</span>
            </li>
          ))}
        </ul>
      ) : <div className="dx-empty"><b>{t("doc_dash_clear", lang)}</b></div>,
    },
    {
      id: "numbers", label: wt("tab_numbers", lang), href: "/activity?view=numbers", link: dt("ch_all", lang),
      content: <Numbers {...bookFigures({ list, stats, leads: linkedLeads, Q, gross, E, fmt, lang, now })} vitalsTitle={t("dx_vitals", lang)} lang={lang} fmt={fmt} />,
    },
    {
      id: "activity", label: t("activity", lang), href: "/activity", link: t("act_view_all", lang),
      content: acts.length ? (
        <div className="feed-scroll dx-feed"><ul className="feed">
          {acts.map((a, i) => {
            const { Icon, c } = kindOf(a), label = dayLabel(a.created_at);
            const row = (<>
              <div className={"f-ic " + c}><Icon size={16} strokeWidth={2} aria-hidden="true" /></div>
              <ActivityText as="div" className="f-tx" a={a} lang={lang} />
              <time>{shortAgo(a.created_at, lang, now)}</time>
            </>);
            return (
              <Fragment key={a.id}>
                {(!i || dayLabel(acts[i - 1].created_at) !== label) && <li className="f-day">{label}</li>}
                <li>{a.link ? <Link href={a.link} className="f-link">{row}</Link> : row}</li>
              </Fragment>
            );
          })}
        </ul></div>
      ) : empty("nofeed"),
    },
  ];

  // ---------- the installed base ----------
  const running = signed.filter(isLive);
  let actual = 0, expected = 0;
  for (const r of running) {
    const rows = readingsBy.get(r.id);
    const x = rows?.length ? systemRatio({ kw: r.kw, yieldPerKwp: r.yield_per_kwp, monthlyShape: r.monthly_yield_shape, commissionedAt: r.commissioned_at, readings: rows }, degr) : null;
    if (x) { actual += x.actual; expected += x.expected; }
  }
  const base = [
    ["dx_base_systems", running.length],
    ["dx_base_kwp", running.reduce((s, r) => s + (Number(r.kw) || 0), 0).toLocaleString(locale, { maximumFractionDigits: 1 })],
    ["dx_base_kwh", Math.round(running.reduce((s, r) => s + (Q.get(r.id).prod0 || 0), 0)).toLocaleString(locale)],
    ["dx_base_save", fmt(running.reduce((s, r) => s + Math.max(0, Q.get(r.id).year1 || 0), 0))],
  ];

  // Sample rows stay IN the numbers (that is what "Load sample pipeline" is for); the risk is not knowing they are there, so
  // the bar says so. (A demo workspace already says so in the bar across the top of the app.)
  const hasSample = !demo && (list.some((r) => r.sample) || leads.some((l) => l.sample));
  // A new account's four first things (OnboardingChecklist.jsx), from what is saved; the example rows count for nothing.
  // "Ascunde" on that card leaves the cookie; a page with nothing else on it keeps the card.
  const stepsHidden = !emptyWorkspace && (await cookies()).get("vm_onboard_done")?.value === "1";
  const own = list.filter((r) => !r.sample);
  const firstDraft = own.find((r) => r.status === "draft");
  const firstSteps = demo ? [] : [
    { key: "company", done: !!(co?.logo_url || co?.legal_name), href: "/settings?tab=company" },
    { key: "price", done: Number(co?.engine?.costPerKw) > 0, href: "/settings?tab=calculations" },
    { key: "offer", done: own.length > 0 },
    { key: "send", done: own.some((r) => r.status !== "draft"), href: firstDraft ? `/projects/${firstDraft.id}#oferta` : null },
  ];

  return (
    <div className="dx db">
      <AutoRefresh seconds={60} />

      <header className="dx-head">
        <div className="dx-hello">
          <p className="dx-date">{dateLine}</p>
          <h1>{greet}{first ? `, ${first}` : ""}.</h1>
          {emptyWorkspace ? <p className="dx-summary">{dt("sum_new", lang)}</p>
            : <TodoLine keys={moves.map((m) => m.key)} out={top.withClients.n ? dt("out_line", lang, { n: top.withClients.n, v: top.withClients.value }) : ""} todayKey={todayKey} lang={lang} />}
        </div>
        <div className="dx-head-tools">
          {/* the search itself is on every page (components/CommandPalette.jsx, in the app layout) */}
          <SearchButton label={t("dx_search", lang)} short={dt("search_short", lang)} />
          {!emptyWorkspace && (
            <Link href="/dashboard/map" className="dx-map"><MapIcon size={16} strokeWidth={2} aria-hidden="true" /><span className="dx-map-l">{dt("map_btn", lang)}</span><span className="dx-map-s">{dt("map_short", lang)}</span></Link>
          )}
          {/* the short window (components/NewOfferHost.jsx); with no signal it starts a draft on the device instead */}
          <NewQuoteOffline className="dx-new"><Plus size={16} strokeWidth={2.4} aria-hidden="true" />{t("btn_new_quote", lang)}</NewQuoteOffline>
        </div>
      </header>

      {hasSample && (
        <div className="sample-bar" role="status">
          <span className="sample-badge">{t("demo_badge", lang)}</span>
          <span className="sample-note">{t("sample_banner", lang)}</span>
          <Link className="sample-cta" href="/settings">{t("sample_clear", lang)}</Link>
        </div>
      )}

      {/* A new account lands on this same page, with its four first things on top. */}
      {!stepsHidden && firstSteps.some((s) => !s.done) && <OnboardingChecklist steps={firstSteps} canHide={!emptyWorkspace} lang={lang} />}

      {/* one number alone says nothing the lists do not */}
      {figures.length > 1 && (
        <section className={"dx-kpis n-" + figures.length} style={{ "--w": widest(figures.map((k) => k.value)) }} aria-label={t("dx_vitals", lang)}>
          {figures.map((k) => (
            <Link key={k.label} href={k.href} className="dx-kpi">
              <span className="dx-kpi-l">{k.label}</span>
              <b className="dx-kpi-v">{k.value}</b>
              <small className="dx-kpi-s">{k.sub}</small>
            </Link>
          ))}
        </section>
      )}

      {!emptyWorkspace && (<>
        <div className="dx-grid dx-grid-main">
          <NextMoves moves={moves} stuck={stuck} kinds={kindWords(lang)} todayKey={todayKey} lang={lang} labels={{
            title: wt("at_title", lang), hot: t("hot", lang), done: t("dx_act_done", lang), more: wt("at_all", lang), less: wt("at_less", lang),
            emptyT: t("dx_moves_empty_t", lang), emptyS: t("dx_moves_empty_s", lang), acts: actWords(lang),
          }} />

          <div className="dx-stack">
            <Phases phases={phases} pack={pack} labels={actWords(lang)} todayKey={todayKey} lang={lang} />

            {/* the clients' loan applications, as the banks move them (docs/FINANCING.md); nothing until there is one */}
            <LoanApps lang={lang} />

            <section className="dx-card dx-pulse" aria-labelledby="dx-pulse-h">
              <header className="dx-card-head">
                <div>
                  <h2 id="dx-pulse-h">{dt("pu_h", lang)}</h2>
                  <p>{dt("pu_p", lang)}{read24 ? `. ${dt("pu_24", lang, { n: read24 })}` : ""}</p>
                </div>
              </header>
              {/* the week in three numbers, then the latest things clients did, across every offer */}
              <dl className="dx-pulse-nums">
                <div><dt>{dt("pu_views", lang)}</dt><dd>{Math.max(opens.length, weekOffers)}</dd></div>
                <div><dt>{dt("pu_offers", lang)}</dt><dd>{weekOffers}</dd></div>
                <div><dt>{dt("pu_read", lang)}</dt><dd className={minutes == null ? "is-none" : ""}>{minutes == null ? none : dt("pu_min", lang, { n: minutes })}</dd></div>
              </dl>
              {feed.length ? (
                <ul className="dx-pulse-list">
                  {feed.map((e) => {
                    const r = byId.get(e.pid), live = e.kind === "open" && reading(e.pid);
                    return (
                      <li key={e.pid + e.kind} className={live ? "live" : ""}>
                        <Link href={`/projects/${r.id}`}>
                          <Avatar name={r.title || r.client_name} size={30} title={r.title || nameless} />
                          <span className="dx-pulse-tx"><b>{r.title || nameless}</b><small>{live ? dt("pu_now", lang) : dt("pe_" + e.kind, lang, { when: when(e.created_at) })}</small></span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="dx-muted-note">{dt("pu_0", lang)}</p>}
            </section>
          </div>
        </div>

        <DashTabs label={dt("bk_h", lang)} tabs={tabs} />
      </>)}

      {running.length > 0 && (
        <section className="dx-base" aria-labelledby="dx-base-h">
          <div className="dx-base-in">
            <div className="dx-base-copy">
              <h2 id="dx-base-h">{t("dx_base_title", lang)}</h2>
              <p>{expected > 0 ? rich(t("dx_base_ratio", lang, { p: Math.round((actual / expected) * 100) })) : t("dx_base_noread", lang)}</p>
            </div>
            <dl className="dx-base-stats" style={{ "--w": widest(base.map(([, v]) => v)) }}>{base.map(([k, v]) => <div key={k}><dt>{t(k, lang)}</dt><dd>{v}</dd></div>)}</dl>
          </div>
          <svg className="dx-base-mark" viewBox="0 0 240 240" fill="none" aria-hidden="true">
            <path d="M38 208 L86 96" stroke="#C4543B" strokeWidth="17" strokeLinecap="round" />
            <path d="M104 208 L158 66" stroke="#E89B2D" strokeWidth="17" strokeLinecap="round" />
            <path d="M170 208 L222 34" stroke="#3FAE6A" strokeWidth="17" strokeLinecap="round" />
          </svg>
        </section>
      )}
    </div>
  );
}
