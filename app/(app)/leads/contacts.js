// app/(app)/leads/contacts.js — the Contacte page's contacts, put into words: one read of the workspace's rows, the order and
// the kinds from lib/contacts.js (the dashboard's own rules), and for each contact a finished sentence, the line of its card,
// what is known of its place and what its buttons need. Server only; the browser gets text in the reader's language and never
// a price of an offer the person may not see (lib/projectAccess.js).
import { supabaseServer, supabaseAdmin } from "../../../lib/supabase.js";
import { currentCompany, currentUser } from "../../../lib/session.js";
import { projectVisibility } from "../../../lib/projectAccess.js";
import { companyEngine } from "../../../lib/engineSettings.js";
import { agreedEngines, rowFigures } from "../../../lib/agreedFigures.js";
import { moneyFormatter } from "../../../lib/money.js";
import { money } from "../../../lib/payText.js";
import { proposalStatsByProject } from "../../../lib/proposalStats.js";
import { buildMoves } from "../../../lib/dashboardMoves.js";
import { WAITING, billOf, orderContacts, readNote, searchKey, waited } from "../../../lib/contacts.js";
import { capital, dayWhen, lct, visitWhen } from "../../../lib/contactText.js";
import { callbackOf, callbackState } from "../../../lib/leadCallback.js";
import { leadChannel } from "../../../lib/leadChannels.js";
import { areaOf, leadKey, lookupText, markOf, placeOf, projectKey } from "../../../lib/clientMap.js";
import { hasStreet } from "../../../lib/mdTowns.js";
import { geoKey } from "../../../lib/roofSite.js";
import { lookedUp } from "../../../lib/roofSiteServer.js";
import { waNumber } from "../../../lib/contactLinks.js";
import { fmtDate, fmtTime, mdDayKey } from "../../../lib/tz.js";
import { LOCALE, relTime } from "../../../lib/relTime.js";
import { dec } from "../../../lib/decimals.js";
import { emptyName } from "../../../lib/emptyValue.js";
import { t, normLang } from "../../../lib/i18n.js";
import { dt } from "../../../lib/dashText.js";
import { qft } from "../../../lib/quoteFastText.js";
import { aiOn } from "../../../lib/featureFlags.js";
import { estimatePageOn } from "../../../lib/offerSwitches.js";
import { metaConfig } from "../../../lib/metaLeads.js";
import { kwUnit } from "../../p/[code]/text.js";

const HOUR = 36e5;
const CURRENCY = { MD: "MDL", RO: "RON", UA: "UAH" };
const WRITTEN = new Set(["viber", "telegram", "whatsapp"]);
/** The ways contacts can arrive by themselves, for a firm that has none yet: only what is switched on, in the order to try it. */
const WAYS = () => [
  estimatePageOn() ? ["page", "/settings?tab=estimate"] : aiOn() ? ["site", "/settings?tab=assistants"] : null,
  metaConfig() ? ["meta", "/settings?tab=notifications#meta-leads"] : null,
].filter(Boolean);
const lower = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const short = (s, n = 70) => (s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, "") + "\u2026");
// the to-do rows are read here for who waits and in what order, never for their words
const NO_WORDS = { tr: (k) => k, when: String, dur: String, day: mdDayKey, visit: String, date: String, channel: () => "", via: () => "" };
// the moment the page was asked for, read once per request
const requestTime = () => Date.now();

async function offersOf(sb, ids) {
  const parts = [];
  for (let i = 0; i < ids.length; i += 100) parts.push(ids.slice(i, i + 100));
  return (await Promise.all(parts.map((p) => sb.from("projects").select("*").in("id", p)))).flatMap((r) => r.data || []);
}

export async function contactsDay() {
  const sb = await supabaseServer(), now = requestTime(), todayKey = mdDayKey(now);
  const [co, user, { data }] = await Promise.all([currentCompany(), currentUser(), sb.from("leads").select("*").order("created_at", { ascending: false })]);
  const lang = normLang(co?.lang), locale = LOCALE[lang] || LOCALE.ro, home = co?.default_market || "MD";
  const L = (key, vars) => lct(key, lang, vars);
  const leads = data || [];
  const linked = [...new Set(leads.map((l) => l.project_id).filter(Boolean))];
  // a signed job keeps the prices its client agreed to, whatever Settings say today (lib/agreedFigures.js)
  const [E, canSee, rows, stats, agreed] = await Promise.all([
    companyEngine(co), projectVisibility(user || {}, co), offersOf(sb, linked), linked.length ? proposalStatsByProject(sb) : new Map(),
    linked.length ? agreedEngines(sb, co) : null,
  ]);
  const fmt = moneyFormatter({ currency: co?.currency, lang, fx: E?.fx });
  const offers = new Map(rows.filter(canSee).map((p) => [p.id, p]));
  const sum = (n, currency) => money(Math.round(Number(n) * 100), currency || CURRENCY[home] || "EUR", lang);
  const when = (iso) => relTime(iso, locale, now);

  const moves = buildMoves({ leads: leads.filter((l) => !l.project_id), now, todayKey, f: NO_WORDS });
  const order = orderContacts(leads, moves, { now, todayKey });

  // where each one is: an offer's own place when the contact has one, else what the contact's address or estimate says
  const spots = order.map(({ lead }) => {
    const p = offers.get(lead.project_id), c = p ? { kind: "offer", row: p, lead } : { kind: "lead", row: { ...lead, market: home } };
    return { ...c, key: p ? projectKey(p.id) : leadKey(lead.id), text: lookupText({ address: c.row.address, title: p ? p.title : "", market: c.row.market }) };
  });
  const looked = await lookedUp(supabaseAdmin(), spots.flatMap((c) => [c.text, c.row.address]));

  function offerOf(l) {
    const p = offers.get(l.project_id);
    if (!p) return { say: L("say_else"), more: L("li_else"), href: null };
    const st = stats.get(p.id), href = `/projects/${p.id}`;
    const price = Number(p.kw) > 0 ? fmt(rowFigures(p, E, agreed, fmt.currency).grossCost) : "";
    // the sentence and the card's line; an offer with no system chosen yet has no price to say
    const words = (key, vars) => ({ say: L(`say_${key}${price || key === "draft" ? "" : "_0"}`, { sum: price, ...vars }), more: [price, L("li_" + key, vars)].filter(Boolean).join(", "), href });
    if (["draft", "won", "lost"].includes(p.status)) return words(p.status);
    return st?.opens ? words("read", { n: st.opens, when: when(st.lastOpen || st.sentAt) }) : words("unread");
  }

  const visits = [];
  const contacts = order.map(({ lead: l, kind }, i) => {
    const name = l.name || emptyName(lang), addr = l.address || "", ch = leadChannel(l), phone = l.phone || "";
    const from = readNote(l.note, { source: l.source, address: addr });
    const kw = Number(l.estimate?.kw) || from.estimate?.kw || 0, cost = Number(l.estimate?.costLocal) || from.estimate?.cost || 0;
    const years = Number(l.estimate?.paybackYears) || from.estimate?.years || 0, bill = Number(l.monthly_bill) || billOf(from.bill), billSaid = bill ? sum(bill) : from.bill;
    const power = kw ? `${dec(kw, Number.isInteger(kw) ? 0 : 1, lang)}\u00a0${kwUnit(lang)}` : "";
    const facts = [
      power && [L("w_system"), power], cost && [L("w_seen"), sum(cost, l.estimate?.currency)],
      years && [L("w_back"), `${dec(years, 1, lang)}\u00a0${lang === "ru" ? "года" : t("yrs", lang)}`], billSaid && [L("w_bill"), L("w_month", { sum: billSaid })],
    ].filter(Boolean);
    const soon = ["now", "soon", "later"].includes(l.timeline) ? l.timeline : "";
    const wants = [soon && L("w_" + soon), l.wants_financing && L("w_rates")].filter(Boolean);
    const visitAt = Date.parse(l.visit_at || "") || 0, cb = callbackOf(l);
    if (visitAt >= now - 3 * HOUR && !["archived", "offer", "asked"].includes(kind)) visits.push({ id: l.id, name, at: l.visit_at });
    const visitW = visitAt ? visitWhen(l.visit_at, todayKey, lang) : "";

    // the few words of the card, the sentence of the page
    const want = [power ? L(soon ? "li_want_t" : "li_want", { kw: power, t: soon && L("t_" + soon) }) : soon ? L("li_t", { t: L("t_" + soon) }) : "", l.wants_financing ? qft("fin_yes", lang) : ""].filter(Boolean).join(", ")
      || (billSaid ? L("li_bill", { sum: billSaid }) : "") || short(from.note.split("\n")[0]) || addr;
    const age = waited(kind === "visited" ? l.visit_at : l.created_at, now);
    const wait = (w) => ({ wait: L("wait_" + w.unit, { n: w.n }), tier: w.tier });
    const write = !phone && !!l.email;
    const offer = l.project_id ? offerOf(l) : null;
    const came = (key) => L(key, { when: when(l.created_at) });
    const hour = visitAt ? L("at_hour", { t: fmtTime(l.visit_at, locale) }) : "";
    const words = {
      new: () => ({ ...wait(age), tag: L("tag_new"), more: want, stage: L("tag_new"), say: came(ch === "website" ? "say_form" : WRITTEN.has(ch) ? "say_wrote" : "say_came") }),
      asked: () => ({ ...wait(age), tag: L("tag_asked"), more: short(from.note), stage: L("tag_asked"), say: came("say_asked") }),
      visited: () => ({ ...wait(age), tag: L("tag_visited"), more: L("li_visited", { when: visitW }), stage: L("st_visited"), say: L("say_visited", { when: visitW }) }),
      today: () => ({ wait: L("wait_today"), tier: "", tag: L("tag_today"), more: [hour, addr].filter(Boolean).join(", "), stage: L("tag_today"), say: L(addr ? "say_visit_at" : "say_visit", { when: visitW, addr }) }),
      visit: () => {
        const next = visitW === lct("at_tomorrow", lang, { t: fmtTime(l.visit_at, locale) });
        return { tag: L(next ? "tag_tomorrow" : "tag_visit"), more: [next ? hour : visitW, addr].filter(Boolean).join(", "), stage: L("st_visit"), say: L(addr ? "say_visit_at" : "say_visit", { when: visitW, addr }) };
      },
      call: () => {
        const late = callbackState(cb, todayKey) === "late" ? waited(cb + "T06:00:00Z", now) : null;
        return { ...(late ? { wait: L("wait_day", { n: Math.max(1, late.n) }), tier: late.n >= 3 ? "late" : "warn" } : { wait: L("wait_today"), tier: "" }),
          tag: L(write ? "tag_write" : "tag_call"), more: want, stage: L(write ? "tag_write" : "tag_call"), say: L(write ? "say_write" : "say_call", { when: dayWhen(cb, todayKey, lang) }) };
      },
      again: () => ({ tag: L(write ? "tag_write" : "tag_call"), more: dayWhen(cb, todayKey, lang), stage: L(write ? "tag_write" : "tag_call"), say: L("say_again", { when: dayWhen(cb, todayKey, lang) }) }),
      done: () => ({ tag: L("tag_done"), more: L("li_idle"), stage: L("tag_done"), say: L("say_done") }),
      offer: () => ({ tag: L("tag_offer"), more: offer.more, stage: L("tag_offer"), say: offer.say }),
      archived: () => ({ tag: L("tag_archived"), more: want, stage: L("tag_archived"), say: L("say_archived") }),
    }[kind]();

    const s = spots[i], place = placeOf(s, looked), how = place?.how || null, sure = how === "pin";
    return {
      id: l.id, kind, now: WAITING.has(kind), status: l.status || "new", hot: !!l.hot, src: t("lead_ch_" + ch, lang), channel: ch,
      name, phone, tel: phone.replace(/\s+/g, ""), wa: waNumber(phone), mail: l.email || "", addr, bill: l.monthly_bill ?? "", note: from.note, noteHead: from.head, rawName: l.name || "",
      wait: "", tier: "", ...words, facts, wants: wants.length > 1 ? L("w_and", { a: wants[0], b: lower(wants[1]) }) : wants[0] ? wants[0] + "." : "", est: kw > 0,
      offer: offer?.href || null, linked: !!l.project_id,
      visit: visitAt && ["today", "visit"].includes(kind) ? { at: l.visit_at, title: t("lead_visit_title", lang, { name }),
        msg: t("lead_visit_msg", lang, { name: l.name || "", when: `${fmtDate(l.visit_at, locale, { weekday: "long", day: "numeric", month: "long" })}, ${fmtTime(l.visit_at, locale)}`, addr: addr ? ", " + addr : "", company: co?.name || "" }) } : null,
      callback: cb && ["call", "again"].includes(kind) ? cb : null,
      place: place && how !== "district" ? { at: place.at, how, r: areaOf(place) } : null,
      where: sure ? "" : how === "street" ? L("pic_street") : how === "estimate" ? L("pic_est") : how === "town" ? dt("mp_town", lang) : how === "district" ? dt("mp_district", lang) : L("pic_none"),
      // the house is marked in the offer's own first step; a contact without an offer only has its address to give
      fix: sure ? null : s.kind === "offer" ? { href: `/projects/${s.row.id}#qs-client`, label: dt(place ? "mp_mark" : "mp_add", lang) } : hasStreet(addr) ? null : { label: dt("mp_add", lang) },
      ask: s.text && !["pin", "street"].includes(how) && !looked.has(geoKey(s.text)) ? { key: s.key, mark: markOf(geoKey(s.text)) } : null,
      find: searchKey({ name: l.name, phone, mail: l.email, note: from.note, addr }),
    };
  });

  const fresh = order.filter((x) => x.kind === "new").map((x) => x.lead);
  const oldest = fresh.reduce((o, l) => (!o || l.created_at < o ? l.created_at : o), null);
  const w = oldest && waited(oldest, now);
  const line = !contacts.length ? "" : fresh.length
    ? L(fresh.length === 1 ? "sum_one" : "sum_many", { n: fresh.length, dur: L("dur_" + w.unit, { n: w.n }) })
    : L(contacts.some((c) => c.now) ? "sum_ok" : "sum_clear");
  return { contacts, visits, line, ways: contacts.length ? [] : WAYS(), lang, market: home, todayKey, now, title: capital(t("nav_leads", lang)) };
}
