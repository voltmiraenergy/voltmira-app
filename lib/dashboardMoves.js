// lib/dashboardMoves.js — "what should I do next?" for the dashboard.
//
// Every row is derived from a signal the app already records: a proposal
// heartbeat, an open count, a follow-up date the installer set in the editor,
// a lead's status, the job's seven steps, an invoice past its due day, a proof
// of payment, a client's request, monthly production readings. Nothing is
// guessed, and every reason sentence quotes the numbers it was ranked on, so
// the installer can see why it is there.
//
// A row is something the installer can do now (2026-12-26). What the client or
// the grid operator owes is left out until its own time has run out. Today's
// and tomorrow's visits are rows with their hour; a later one waits for its
// day (the client map lists them all, by day), and an installation already on
// a crew's calendar is not asked for again.
//
// One row per quote or lead: the most urgent signal wins, so the list never
// repeats the same client three times. Scores only order the list; they are
// never shown. A row's first button is the one that moves it on.
//
// Pure: no I/O, no clock, no language. The caller passes `now`, the data and a
// small set of formatters, which is what makes the ranking testable.

import { gridFileStatus } from "./mdGrid.js";
import { gridFor } from "./gridFile.js";
import { projectWorkflow } from "./workflow.js";
import { jobSteps } from "./jobSteps.js";
import { waNumber } from "./contactLinks.js";
import { callbackOf, callbackState, addDays } from "./leadCallback.js";
import { stockAlerts } from "./stockFollow.js";

export const INSTALL_STEPS = ["deposit", "permit", "order", "install", "grid", "commission"];

const DAY = 864e5;
const HOUR = 36e5;
const MIN = 6e4;

/** Minutes a proposal counts as "being read right now" after its last
 *  tracking event. The client page sends a heartbeat every 15 s while the
 *  tab is visible, so 2 minutes of silence means they have left. */
export const LIVE_WINDOW_MIN = 2;

/** What a move is about, for the sentence under the greeting ("an invoice to collect, 3 clients to contact"). */
export const GROUP = {
  pay_late: "money", pay_proof: "money",
  live: "talk", hot: "talk", followup: "talk", unopened: "talk", quiet: "talk", lead: "talk", callback: "talk", request: "talk", visit: "talk",
  draft: "offers", visit_done: "offers",
  won_start: "jobs", install: "jobs", invoice: "jobs", grid: "jobs", gap: "jobs", short: "jobs",
  health: "systems", nodata: "systems", unmonitored: "systems",
  stock: "stock", meta: "other",
};
/** The order the summary names them in. */
export const GROUPS = ["money", "talk", "jobs", "offers", "systems", "stock"];

/** How many moves there are of each kind of thing: { money: 1, talk: 3 }. */
export function movesByGroup(moves) {
  const out = {};
  for (const m of moves || []) out[m.group] = (out[m.group] || 0) + 1;
  return out;
}

// the workflow's word for recording a stage of the grid file (lib/workflowText.js do_*)
const GRID_WORD = { applied: "gf_stage_applied", approval: "wf:do_approval", meter: "wf:do_meter", contract: "wf:do_contract",
  ua_notice: "wf:do_notice_ua", ua_meter: "wf:do_meter", ua_contract: "wf:do_contract" };

/** Same action twice (the workflow's call and the row's own) shows once; at most four. */
function uniq(actions) {
  const seen = new Set();
  const out = [];
  for (const a of actions) {
    if (!a) continue;
    const k = [a.type, a.step || a.stage || a.phone || a.href || a.id || ""].join(":");
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(a);
  }
  return out.slice(0, 4);
}

const t0 = (iso) => (iso ? new Date(iso).getTime() : NaN);
const daysBetween = (a, b) => Math.max(0, Math.floor((b - a) / DAY));

/**
 * @param {object} p
 * @param {object[]} p.projects   rows from `projects`, with their stages summed (lib/milestones.js withPay)
 * @param {Map}      p.stats      project_id -> { opens, lastOpen, sentAt, acceptedAt, battToggles }
 * @param {object[]} p.leads      open leads (not converted / archived)
 * @param {Map}      p.lastEvent  project_id -> ISO of the latest proposal_events row
 * @param {Map}      p.health     project_id -> { ratio, months, lastMonth: Date|null, low: number|null }, a system's year
 *                                against its offer (lib/service.js systemHealth); `low` is a last month far below it
 * @param {number}   p.now        epoch ms
 * @param {string}   p.todayKey   "YYYY-MM-DD" in the app timezone
 * @param {Map}      [p.recentOpens]  project_id -> proposal opens in the last 2 days
 * @param {Map}      [p.wf]       project_id -> its workflow (lib/workflow.js); computed here when absent
 * @param {Map}      [p.phones]   project_id -> the client's phone, from the contact the offer came from
 * @param {Map}      [p.pay]      project_id -> the invoice to chase (lib/dashboardFigures.js invoicesToChase)
 * @param {Map}      [p.requests] project_id -> the client's new service request, with `late` (lib/service.js replyLate)
 * @param {Set}      [p.booked]   project ids with an installation on a crew's calendar still to come
 * @param {object}   [p.stock]    the stock picture (lib/stockFollow.js stockPicture), only while the catalog is on
 * @param {object[]} [p.meta]     Facebook pages whose leads cannot be read now (lib/metaServer.js brokenPages): [{ id, name }]
 * @param {object}   p.f          formatters: tr(key, vars), when(iso), dur(days), date(iso), day(iso) ("2026-12-27", in the
 *                                app's timezone), visit(iso) ("today, 15:00"), month(Date), step(key),
 *                                doStep(key) ("The equipment is ordered"), channel(lead), via(lead) (the same inside a
 *                                sentence: "website form"), stage(id, market), grid(key),
 *                                money(minor, currency), request(kind). tr's keys starting with "wf:" are the workflow's
 *                                own words (lib/workflowText.js), "ot:" lib/opsText.js, "pt:" lib/payText.js and "dt:"
 *                                the dashboard's (lib/dashText.js).
 * @returns {object[]} moves, most urgent first. `client`: whose each is ("p:<id>" an offer or a job, "l:<id>" a contact; none
 *                      for the stock and Facebook); `reason` in a sentence, `brief` in a few words
 */
export function buildMoves({ projects = [], stats = new Map(), leads = [], lastEvent = new Map(), health = new Map(), recentOpens = new Map(), wf = null,
  phones = new Map(), pay = new Map(), requests = new Map(), booked = new Set(), stock = null, meta = null, now, todayKey, f }) {
  const out = [];
  const callTo = (phone) => (phone ? { type: "tel", phone, label: f.tr("dx_act_call") } : null);
  const waTo = (phone) => (phone && waNumber(phone) ? { type: "wa", phone, label: f.tr("dx_act_wa") } : null);
  // a signed job the stock cannot serve, by the product it is shortest of (lib/stockFollow.js)
  const shortBy = new Map();
  for (const s of (stock && stock.short) || []) {
    const cur = shortBy.get(s.projectId);
    if (!cur || s.need - s.have > cur.need - cur.have) shortBy.set(s.projectId, s);
  }

  for (const r of projects) {
    const st = stats.get(r.id) || {};
    const title = r.title || f.tr("untitled");
    const won = r.status === "won";
    // a signed job opens on its seven steps, an offer on the offer
    const href = won ? `/projects/${r.id}#workflow` : `/projects/${r.id}`;
    // `short`: the word on the button when it is not the row's first one
    const open = { type: "link", href, label: f.tr(won ? "dt:open_job" : "dt:open_offer"), short: f.tr("dt:open_short") };
    const cands = [];
    // Where the quote stands on the planned line, for the buttons that fix it.
    const w = (wf && wf.get(r.id)) || projectWorkflow({ project: r, stats: st, hasReadings: health.has(r.id), now, todayKey });
    const phone = phones.get(r.id) || "";
    const call = callTo(phone);
    const wa = waTo(phone);
    const sub = [r.client_name, phone].filter(Boolean).join(", ");
    // the same reason in a few words, for a list with no room for the sentence (the client map)
    const brief = (key, vars) => f.tr("dt:b_" + key, vars);
    // An offer the client is deciding on: ring them, or open the offer when there is no phone on record; and if they
    // already signed some other way, record it right here.
    const signed = { type: "won", projectId: r.id, label: f.tr("wf:do_mark_signed") };
    const resend = { type: "copy_link", projectId: r.id, label: f.tr("wf:do_resend") };
    const talk = [call, wa];
    // A later day the installer set on the offer: it waits for that day, like a contact's call-back, whatever the client did before it was
    // set. Only someone reading it right now is still said.
    const later = !!r.next_follow_up && r.next_follow_up > todayKey;

    if (r.status === "sent" || r.status === "draft") {
      const ev = t0(lastEvent.get(r.id));
      if (ev && now - ev <= LIVE_WINDOW_MIN * MIN) {
        cands.push({ kind: "live", score: 100, at: lastEvent.get(r.id), brief: brief("live"),
          reason: f.tr("mv_live"), actions: uniq([...talk, call ? null : open, signed, open]) });
      }
    }

    if (r.status === "sent" && !later) {
      const lastOpen = t0(st.lastOpen);
      const sentAt = t0(st.sentAt);
      const opens = st.opens || 0;
      if (opens > 0 && lastOpen && now - lastOpen <= 2 * DAY) {
        // Opens in the last two days (proposal_events) say more than the
        // lifetime count: "4 times since Tuesday" is someone deciding now.
        const recent = recentOpens.get(r.id) || 0;
        cands.push({ kind: "hot", score: 85 + Math.min(opens, 10), at: st.lastOpen, brief: brief("hot", { n: opens }),
          reason: st.battToggles > 0
            ? f.tr("dt:mv_hot_batt", { n: opens, when: f.when(st.lastOpen) })
            : recent >= 2
              ? f.tr("dt:mv_hot_recent", { n: recent, when: f.when(st.lastOpen) })
              : f.tr("dt:mv_hot", { n: opens, when: f.when(st.lastOpen) }),
          actions: uniq([...talk, call ? null : open, signed, open]) });
      }
      if (opens === 0 && sentAt && now - sentAt >= 3 * DAY) {
        const age = daysBetween(sentAt, now);
        cands.push({ kind: "unopened", score: 55 + Math.min(age, 30) * 0.3, at: st.sentAt, brief: brief("unopened"),
          reason: f.tr("mv_unopened", { when: f.when(st.sentAt) }), actions: uniq([resend, call, open]) });
      }
      if (opens > 0 && sentAt && now - sentAt > 7 * DAY && lastOpen && now - lastOpen > 7 * DAY) {
        cands.push({ kind: "quiet", score: 46, at: st.lastOpen, brief: brief("quiet", { n: opens }),
          reason: f.tr("dt:mv_quiet", { n: opens, dur: f.dur(daysBetween(lastOpen, now)) }), actions: uniq([call, resend, signed, open]) });
      }
    }

    // A follow-up date the installer set on the quote. Only the date part is
    // compared, in the app timezone, so "today" means today on their wall clock.
    if ((r.status === "sent" || r.status === "draft") && r.next_follow_up && r.next_follow_up <= todayKey) {
      const overdue = daysBetween(t0(r.next_follow_up + "T12:00:00Z"), now);
      cands.push({ kind: "followup", score: 80 + Math.min(overdue, 10), at: r.next_follow_up + "T08:00:00Z", brief: brief("followup"),
        reason: f.tr("mv_followup", { date: f.date(r.next_follow_up + "T12:00:00Z") }),
        // ring them; with no phone on record, the link goes out again, or for the first time
        actions: r.status === "draft" ? uniq([call, { type: "send", projectId: r.id, label: f.tr("wf:do_send") }, open])
          : uniq([...talk, call ? null : resend, signed, open]) });
    }

    if (r.status === "draft" && !later) {
      const upd = t0(r.updated_at);
      if (upd && now - upd >= 3 * DAY) {
        const age = daysBetween(upd, now);
        // nobody has looked at it for days: it is opened and finished first, and sent from there
        cands.push({ kind: "draft", score: 30 + Math.min(age, 20) * 0.3, at: r.updated_at, brief: brief("draft"),
          reason: f.tr("mv_draft", { dur: f.dur(age) }),
          actions: uniq([{ ...open, label: f.tr("dt:finish_offer") }, { type: "send", projectId: r.id, label: f.tr("wf:do_send") }]) });
      }
    }

    if (won) {
      const prog = r.install_progress || {};
      const js = jobSteps(r, { today: todayKey });
      const next = js.current;
      const wonAt = st.acceptedAt || r.won_at || r.updated_at;
      const doStep = (s) => ({ type: "step", projectId: r.id, step: s, label: f.doStep(s) });

      // An invoice past its due day, or a proof of payment to check, on a job paid in stages (lib/milestones.js).
      const inv = pay.get(r.id);
      if (inv) {
        const sum = f.money(inv.owed, inv.currency);
        const received = { type: "received", id: inv.id, row: { id: inv.id, invoice_no: inv.no, amount_minor: inv.amount_minor, paid_minor: inv.paid_minor, currency: inv.currency },
          label: f.tr("dt:act_received") };
        if (inv.proof) {
          cands.push({ kind: "pay_proof", score: 92, at: inv.due ? inv.due + "T12:00:00Z" : r.updated_at, brief: brief("proof", { sum }),
            reason: f.tr("dt:mv_pay_proof", { no: inv.no, sum }),
            actions: uniq([{ type: "proof", id: inv.id, label: f.tr("pt:a_proof") }, received, call, open]) });
        } else {
          cands.push({ kind: "pay_late", score: 90 + Math.min(inv.late, 10) * 0.3, at: inv.due + "T12:00:00Z", brief: brief("late", { sum }),
            reason: f.tr("dt:mv_pay_late", { no: inv.no, dur: f.dur(inv.late), sum }),
            actions: uniq([call, received, inv.token ? { type: "pay_link", token: inv.token, label: f.tr("pt:a_copy") } : null, open]) });
        }
      }

      // Something the client wrote from their own page, or the installer took down on the phone, that nobody has planned yet.
      const req = requests.get(r.id);
      if (req) {
        cands.push({ kind: "request", score: req.late ? 89 : 83, at: req.created_at, note: req.description || "", brief: brief("request", { kind: f.request(req.kind) }),
          reason: f.tr(req.source === "client" ? "dt:mv_request" : "dt:mv_request_own", { kind: f.request(req.kind), when: f.when(req.created_at) }),
          actions: uniq([callTo(req.contact_phone || phone), { type: "link", href: `/service?tab=requests&r=${req.id}`, label: f.tr("dt:act_request") }, open]) });
      }

      // The job's own next step (lib/jobSteps.js, the seven steps of its page), while it is the installer's turn.
      if (next === "deposit") {
        if (!r.invoice_no && !r.pay) {
          // Signed and nothing invoiced: the deposit invoice is what starts the
          // job. The row offers 30%, 50% or the full sum; a deposit already
          // taken some other way stays one tap away.
          cands.push({ kind: "won_start", score: 72, at: wonAt, brief: brief("advance"),
            reason: f.tr("wf:mv_won_invoice", { when: f.when(wonAt) }),
            actions: uniq([{ type: "invoice", projectId: r.id, label: f.tr("wf:mv_act_invoice") }, doStep("deposit"), call, open]) });
        } else if (js.who === "you") {
          // billed in stages: its first invoice never went out (it is issued from the job's page), or the plan asks for no advance
          const unsent = r.pay?.first?.status === "planned";
          cands.push({ kind: "won_start", score: 72, at: wonAt, brief: unsent ? brief("advance") : brief("start", { step: f.step("deposit") }),
            reason: unsent ? f.tr("wf:mv_won_invoice", { when: f.when(wonAt) }) : f.tr("dt:mv_start", { when: f.when(wonAt), step: f.step("deposit") }),
            actions: uniq(unsent ? [open, doStep("deposit"), call] : [doStep("deposit"), open]) });
        } else if (!r.pay && w && w.stuck) {
          // an older single invoice has no due day of its own: a week without the money is the working rule
          cands.push({ kind: "won_start", score: 72, at: wonAt, brief: brief("start", { step: f.step("deposit") }),
            reason: f.tr("dt:mv_start", { when: f.when(wonAt), step: f.step("deposit") }), actions: uniq([doStep("deposit"), call, open]) });
        }
      } else if (next && next !== "done" && next !== "contract" && !(next === "install" && booked.has(r.id))) {
        // The operator's own waits have their own row below; without a grid file to count them from, a month is the rule.
        const mine = js.who === "you" || (js.stuck && !js.stuck.grid);
        if (mine) {
          const n = js.days || 0;
          const applied = next === "permit" && r.market === "MD"
            ? { type: "grid", projectId: r.id, stage: "applied", operator: prog.gridFile?.operator || null, label: f.tr(GRID_WORD.applied) } : null;
          cands.push({ kind: "install", score: 50 + Math.min(n, 20), at: js.since ? js.since + "T12:00:00Z" : wonAt, brief: brief("step", { step: f.step(next) }),
            reason: n > 0 ? f.tr("dt:mv_step_wait", { step: f.step(next), dur: f.dur(n) }) : f.tr("dt:mv_step", { step: f.step(next) }),
            // the grid file is filled in and handed in first, so its page comes before any tick
            actions: uniq(applied ? [open, applied, doStep(next)] : [doStep(next), open]) });
        }
      }

      // The grid-connection file, Moldova's or Ukraine's (lib/mdGrid.js,
      // lib/uaGrid.js), has waited long enough on the operator: a call usually
      // moves it. Only once the installer has started the file in the editor;
      // the operator is the one they chose, else the one the editor suggests
      // from the address.
      const gf = prog.gridFile;
      const grid = gridFor(r.market);
      if (grid && gf && gf.stages && Object.keys(gf.stages).length) {
        const g = gridFileStatus(gf, todayKey, grid.stages);
        if (g.chase) {
          const O = grid.operators;
          const found = O[gf.operator] || O[grid.suggest([r.address, r.title].filter(Boolean).join(", "))];
          const op = found ? found.short : grid.market === "MD" ? O.premier.short : f.tr("gf_ua_generic");
          const rec = { type: "grid", projectId: r.id, stage: g.next, operator: gf.operator || null,
            label: GRID_WORD[g.next] ? f.tr(GRID_WORD[g.next], { op }) : f.grid(g.next) };
          cands.push({ kind: "grid", score: 70 + Math.min(g.waitingDays, 20) * 0.2, at: g.since + "T12:00:00Z", brief: brief("grid", { op }),
            reason: f.tr("mv_grid", { op, stage: f.grid ? f.grid(g.next) : g.next, dur: f.dur(g.waitingDays) }),
            actions: [rec, open] });
        }
      }

      // Signed, and the stock cannot cover a product on its bill of materials: the units went to the jobs signed
      // before it. Until the equipment is ordered; once it is, the order is on its way.
      const sh = shortBy.get(r.id);
      if (sh && !prog.order) {
        cands.push({ kind: "short", score: 71, brief: brief("short", { item: sh.name || f.tr("untitled") }),
          reason: f.tr("ot:mv_stock_short", { item: sh.name || f.tr("untitled"), need: sh.need, have: sh.have }),
          actions: [doStep("order"), { type: "link", href: "/catalog", label: f.tr("ot:st_open_catalog") }, open] });
      }

      // Panels are on the roof but nobody has been billed yet (a job paid in stages is billed by its steps).
      if (prog.install && !r.invoiced_at && !r.pay) {
        cands.push({ kind: "invoice", score: 66, at: prog.install + "T12:00:00Z", brief: brief("bill"),
          reason: f.tr("mv_invoice", { when: f.when(prog.install + "T12:00:00Z") }),
          actions: [{ type: "link", href: `/projects/${r.id}/invoice`, label: f.tr("dx_act_invoice") }, open] });
      }

      const h = health.get(r.id);
      const service = { type: "link", href: "/service", label: f.tr("wf:mv_act_monitor") };
      if (h && h.ratio != null && h.months >= 2 && h.ratio < 0.85) {
        cands.push({ kind: "health", score: h.ratio < 0.75 ? 76 : 64, at: h.lastMonth ? h.lastMonth.toISOString() : r.updated_at, brief: brief("health", { p: Math.round(h.ratio * 100) }),
          reason: f.tr("mv_health", { p: Math.round(h.ratio * 100), dur: f.dur(h.months, "month") }), actions: uniq([service, call, open]) });
      } else if (h && h.low != null) {
        // the year is fine and the last month is not: said as it is, one weak month
        cands.push({ kind: "health", score: 60, at: h.lastMonth ? h.lastMonth.toISOString() : r.updated_at, brief: brief("low", { p: Math.round(h.low * 100) }),
          reason: f.tr("dt:mv_low", { p: Math.round(h.low * 100) }), actions: uniq([service, call, open]) });
      } else if (h && h.lastMonth) {
        // Two full months without a reading: nobody has looked at this system.
        const monthsSince = (new Date(now).getUTCFullYear() - h.lastMonth.getUTCFullYear()) * 12
          + new Date(now).getUTCMonth() - h.lastMonth.getUTCMonth();
        if (monthsSince >= 3) {
          cands.push({ kind: "nodata", score: 52, at: h.lastMonth.toISOString(), brief: brief("nodata", { month: f.month(h.lastMonth) }),
            reason: f.tr("mv_nodata", { month: f.month(h.lastMonth) }), actions: [service, open] });
        }
      } else if (w && w.next && w.next.key === "monitor" && w.stuck) {
        // Finished a month ago and never a single reading: nobody would see a
        // fault. The other two only fire once readings exist.
        const at = w.since && /^\d{4}-\d{2}-\d{2}$/.test(String(w.since)) ? w.since + "T12:00:00Z" : w.since || r.updated_at;
        cands.push({ kind: "unmonitored", score: 40, at, brief: brief("unmonitored"),
          reason: f.tr("wf:mv_unmonitored", { when: f.when(at) }), actions: [service, open] });
      }
    }

    // A later step is recorded and an earlier one is not: one tap records it. An advance that is invoiced and unpaid is
    // no missing tick: its invoice has its own due day (pay_late above).
    const unpaid = w && w.target === "deposit" && r.pay?.first && !r.pay.first.paid;
    if (w && !w.lost && w.gap && w.target && !unpaid && w.next && w.next.act) {
      const lab = (key, vars) => f.tr("wf:do_" + key, { ...(vars || {}), op: w.op || f.tr("gf_ua_generic") });
      cands.push({ kind: "gap", score: 74, at: w.since || r.updated_at, brief: brief("gap", { stage: f.stage ? f.stage(w.target, r.market) : w.target }),
        reason: f.tr("wf:mv_gap", { stage: f.stage ? f.stage(w.target, r.market) : w.target }),
        actions: uniq([{ ...w.next.act, label: lab(w.next.key, w.next.vars) },
          w.next.alt && w.next.altKey ? { ...w.next.alt, label: lab(w.next.altKey) } : null, open]) });
    }

    if (cands.length) {
      const best = cands.sort((a, b) => b.score - a.score)[0];
      out.push({ ...best, key: `${best.kind}:${r.id}`, client: "p:" + r.id, group: GROUP[best.kind], title, sub, href, name: r.title || r.client_name || "" });
    }
  }

  // A product running low, or with none free, that someone is selling (lib/stockFollow.js stockAlerts): one row
  // per product, to the catalog where its count is kept.
  for (const i of stockAlerts(stock)) {
    const over = i.free < 0;
    out.push({
      kind: "stock", group: GROUP.stock, key: `stock:p:${i.id}`,
      score: over ? 63 : i.free === 0 ? 57 : 45,
      title: i.name || f.tr("untitled"), sub: f.tr("inv_on_hand", { n: i.onHand }), href: "/catalog", name: "",
      reason: over ? f.tr("ot:mv_stock_over", { n: -i.free }) : i.free === 0 ? f.tr("ot:mv_stock_out") : f.tr("ot:mv_stock_low", { n: i.free }),
      actions: [{ type: "link", href: "/catalog", label: f.tr("ot:st_open_catalog") }],
    });
  }

  // A connected Facebook page whose leads Facebook no longer lets VoltMira read: the leads from its forms stop
  // coming in until it is connected again, from Settings (app/(app)/settings/MetaLeads.jsx).
  for (const p of meta || []) {
    out.push({
      kind: "meta", group: GROUP.meta, key: `meta:${p.id}`, score: 76,
      title: p.name || "Facebook", sub: "Facebook", href: "/settings?tab=notifications#meta-leads", name: "",
      reason: f.tr("ot:mv_meta_broken"),
      actions: [{ type: "link", href: "/settings?tab=notifications#meta-leads", label: f.tr("ot:meta_see") }],
    });
  }

  for (const l of leads) {
    const st = l.status || "new";
    if (st === "converted" || st === "archived") continue;
    const talk = [callTo(l.phone), waTo(l.phone)];
    const quote = { type: "lead_quote", id: l.id, label: f.tr("lead_make_quote") };
    const base = { client: "l:" + l.id, title: l.name || f.tr("untitled"), sub: l.phone || l.email || "", hot: !!l.hot, name: l.name || "",
      href: `/leads#${l.id}` };
    const add = (m) => out.push({ ...base, ...m, group: GROUP[m.kind] });

    // A booked site visit outranks everything else about the contact: today's is near the top, tomorrow's right under the
    // urgent rows, and until a later one nothing waits. Once it has happened the next job is the quote, while the
    // conversation is fresh.
    const visit = t0(l.visit_at);
    if (Number.isFinite(visit)) {
      if (visit >= now - 3 * HOUR) {
        const day = f.day(l.visit_at);
        if (day === todayKey || day === addDays(todayKey, 1)) {
          add({ kind: "visit", key: `visit:${l.id}`, score: day === todayKey ? 94 : 79, at: l.visit_at, note: l.address || "", brief: f.tr("dt:b_visit", { when: f.visit(l.visit_at) }),
            reason: f.tr("dt:mv_visit", { when: f.visit(l.visit_at) }),
            // and into the installer's own calendar: Google's, or a file any other calendar opens
            actions: uniq([...talk, { type: "cal", uid: `lead-${l.id}@voltmira.com`, start: l.visit_at, minutes: 60,
              title: f.tr("lead_visit_title", { name: l.name || "" }), location: l.address || "",
              details: [l.phone, l.note].filter(Boolean).join("\n"), label: f.tr("lead_visit_cal") }]) });
        }
        continue;
      }
      if (visit >= now - 10 * DAY) {
        // its own key: the visit put away in the morning does not put away the offer it leads to
        add({ kind: "visit_done", key: `visited:${l.id}`, score: 77, at: l.visit_at, brief: f.tr("dt:b_visited"),
          reason: f.tr("mv_visit_done", { when: f.when(l.visit_at) }), actions: uniq([quote, ...talk]) });
        continue;
      }
    }

    // The call-back day the installer set on the lead (lib/leadCallback.js), compared in the app timezone like
    // a quote's follow-up date. Due or late: call now, and record it or move it with one tap. Planned for a
    // later day: the lead waits for that day instead of nagging as "not contacted yet".
    const cb = callbackOf(l);
    const cbState = callbackState(cb, todayKey);
    if (cbState === "due" || cbState === "late") {
      const late = daysBetween(t0(cb + "T12:00:00Z"), now);
      add({ kind: "callback", key: `callback:${l.id}`, score: 81 + Math.min(late, 10), at: cb + "T08:00:00Z",
        note: l.note || "", brief: cbState === "due" ? f.tr("dt:b_call") : f.tr("dt:b_call_late", { date: f.date(cb + "T12:00:00Z") }),
        reason: cbState === "due" ? f.tr("ot:mv_callback") : f.tr("ot:mv_callback_late", { date: f.date(cb + "T12:00:00Z") }),
        actions: uniq([...talk,
          { type: "lead_callback_done", id: l.id, label: f.tr("ot:cb_done") },
          { type: "lead_callback", id: l.id, day: addDays(todayKey, 1), label: f.tr("ot:cb_move") }]) });
      continue;
    }
    if (cbState === "planned") continue;

    if (st !== "new") continue;
    const age = daysBetween(t0(l.created_at), now);
    add({ kind: "lead", key: `lead:${l.id}`, score: 70 + (l.hot ? 12 : 0) - Math.min(age, 20) * 0.5,
      note: l.note || "", at: l.created_at, brief: f.tr("dt:b_lead", { channel: (f.via || f.channel)(l) }),
      reason: f.tr("mv_lead", { channel: f.channel(l), when: f.when(l.created_at) }),
      actions: uniq([...talk, quote, { type: "lead_contacted", id: l.id, label: f.tr("lead_mark_contacted") }]) });
  }

  return out.sort((a, b) => b.score - a.score || (t0(b.at) || 0) - (t0(a.at) || 0));
}

/**
 * Where each job sits on the lead-to-live line. Stages are exclusive: a quote
 * is counted once, at the furthest point it has reached.
 */
export function flowStages({ projects = [], stats = new Map(), leads = [], gross = new Map() }) {
  const s = {
    leads: { n: 0, hot: 0 },
    drafts: { n: 0, eur: 0 },
    sent: { n: 0, eur: 0 },
    opened: { n: 0, eur: 0, engaged: 0 },
    won: { n: 0, eur: 0 },
    installing: { n: 0, eur: 0, stepsLeft: 0 },
    live: { n: 0, eur: 0, kw: 0 },
  };
  for (const l of leads) {
    const st = l.status || "new";
    if (st === "new" || st === "contacted") { s.leads.n++; if (l.hot) s.leads.hot++; }
  }
  let sentOrLater = 0, openedEver = 0;
  for (const r of projects) {
    const g = gross.get(r.id) || 0;
    const st = stats.get(r.id) || {};
    if (r.status === "draft") { s.drafts.n++; s.drafts.eur += g; continue; }
    if (r.status === "lost") continue;
    if (st.sentAt) { sentOrLater++; if ((st.opens || 0) > 0) openedEver++; }
    if (r.status === "sent") {
      if ((st.opens || 0) > 0) {
        s.opened.n++; s.opened.eur += g;
        if (st.opens >= 3) s.opened.engaged++;
      } else { s.sent.n++; s.sent.eur += g; }
      continue;
    }
    if (r.status === "won") {
      const done = INSTALL_STEPS.filter((k) => r.install_progress?.[k]).length;
      if (done === INSTALL_STEPS.length || r.commissioned_at) { s.live.n++; s.live.eur += g; s.live.kw += Number(r.kw) || 0; }
      else if (done === 0) { s.won.n++; s.won.eur += g; }
      else { s.installing.n++; s.installing.eur += g; s.installing.stepsLeft += INSTALL_STEPS.length - done; }
    }
  }
  // Share of tracked proposals the client actually opened.
  const openRate = sentOrLater ? Math.round((openedEver / sentOrLater) * 100) : null;
  return { stages: s, openRate };
}
