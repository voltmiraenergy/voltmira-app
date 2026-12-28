// lib/nudgeRun.js — the day-3/7/14 follow-up emails for proposals the client
// has not accepted, shared by the daily cron (app/api/cron/nudges) and the
// Make.com endpoint (app/api/automation/nudges/send). Before the cron, the
// emails only went out for installers who had built their own Make.com
// scenario; now every company that turns follow-ups on in Settings gets them.
//
// Every number is re-derived here from the frozen proposal (then) and the
// company's current settings (now); the send is claimed atomically before
// emailing, so a retry can never email a client twice.
import { nextNudgeTier, cleanNudgeDays } from "./nudgeTiers.js";
import { isDemoCompany } from "./demoServer.js";
import { quote } from "@voltmira/engine";
import { snapshotEngine } from "./engineSettings.js";
import { offerQuoteInput } from "./offerInput.js";
import { sendEmail, proposalNudgeEmail, emailConfigured } from "./email.js";
import { effectiveOfferCurrency } from "./offerCurrency.js";
import { logActivity } from "./activity.js";
import { stripTags } from "./safe.js";

const MAX_TONE_LEN = 200;

/** The one free-form field a third party (Make's AI step) may supply. Anything
 *  that looks like more than a plain sentence (a URL, a tag) is dropped, and
 *  the email still goes out with just the numbers. */
export function sanitizeToneLine(raw) {
  const s = String(raw || "").replace(/[\r\n\t\x00-\x1F]/g, " ").trim().slice(0, MAX_TONE_LEN);
  if (!s) return "";
  if (/https?:\/\/|<[a-z][\s\S]*>/i.test(s)) return "";
  return stripTags(s);
}

/** The address a client's reply should reach: the quote's author, else the company's owner. */
export async function installerEmail(db, companyId, ownerId) {
  if (ownerId) {
    const { data: me } = await db.from("profiles").select("email").eq("id", ownerId).eq("company_id", companyId).maybeSingle();
    if (me?.email) return me.email;
  }
  const { data: owner } = await db.from("profiles").select("email").eq("company_id", companyId).eq("role", "owner").not("email", "eq", "").limit(1).maybeSingle();
  return owner?.email || undefined;
}

// A select that may name columns add-quote-fast.sql adds (the workspace's follow-up days, an offer's own switch):
// without them, the same select without those columns, so follow-ups keep their standard days until it runs.
async function selectOr(build, cols, fallback) {
  const r = await build(cols);
  return r.error ? build(fallback) : r;
}

const CHUNK = 100;
async function inChunks(list, read) {
  const out = [];
  for (let i = 0; i < list.length; i += CHUNK) out.push(...await read(list.slice(i, i + CHUNK)));
  return out;
}

/**
 * The offers that must not be followed up, and why: the offer is signed on paper, lost or back in work ("not_out"), or
 * the client declined the version they have ("declined"). A version sent after the decline opens it again. What cannot
 * be read is not sent: a missed reminder is fixed tomorrow, one to a client who said no is not.
 * @param {{ code: string, project_id?: string }[]} proposals
 * @returns {Promise<Map<string, string>>} code -> reason
 */
export async function notToNudge(db, proposals) {
  const stop = new Map();
  const failed = new Set();
  const read = async (q, codes) => { const r = await q; if (r.error) { codes.forEach((c) => failed.add(c)); return []; } return r.data || []; };
  const pids = [...new Set(proposals.map((p) => p.project_id).filter(Boolean))];
  const codes = proposals.map((p) => p.code);
  const projects = new Map((await inChunks(pids, (ids) => read(db.from("projects").select("id, status").in("id", ids), proposals.filter((p) => ids.includes(p.project_id)).map((p) => p.code)))).map((p) => [p.id, p]));
  const declines = await inChunks(codes, (cs) => read(db.from("proposal_events").select("code, created_at").eq("kind", "decline").in("code", cs), cs));
  const said = [...new Set(declines.map((d) => d.code))];
  // no versions table yet (add-proposal-versions.sql): every decline stands
  const versions = said.length ? await inChunks(said, async (cs) => (await db.from("proposal_versions").select("code, created_at").in("code", cs)).data || []) : [];
  const last = (rows, code) => rows.filter((r) => r.code === code).reduce((m, r) => Math.max(m, Date.parse(r.created_at) || 0), 0);
  for (const p of proposals) {
    if (failed.has(p.code)) stop.set(p.code, "unreadable");
    else if (p.project_id && projects.get(p.project_id)?.status !== "sent") stop.set(p.code, "not_out");
    else if (said.includes(p.code) && last(declines, p.code) >= last(versions, p.code)) stop.set(p.code, "declined");
  }
  return stop;
}

/** Proposals due a follow-up today, across every company that opted in, on each company's own days. */
export async function dueNudges(db) {
  const { data: companies } = await selectOr((c) => db.from("companies").select(c).eq("nudge_enabled", true), "id, nudge_days", "id");
  if (!companies?.length) return [];
  const days = new Map(companies.map((c) => [c.id, c.nudge_days]));
  const { data: proposals } = await selectOr((c) => db.from("proposals").select(c)
    .in("company_id", companies.map((x) => x.id))
    .is("accepted_at", null), "code, project_id, company_id, accepted_at, created_at, nudge_count, nudges_off", "code, project_id, company_id, accepted_at, created_at, nudge_count");
  const due = (proposals || [])
    .map((p) => ({ code: p.code, project_id: p.project_id, tier: nextNudgeTier(p, days.get(p.company_id)) }))
    .filter((p) => p.tier != null);
  const stop = due.length ? await notToNudge(db, due) : new Map();
  return due.filter((p) => !stop.has(p.code)).map(({ code, tier }) => ({ code, tier }));
}

/**
 * What a follow-up says about the offer: the offer's own figures, the ones its link shows. It used to set beside them the same offer worked
 * out again with the workspace's settings of the day ("As of today"), so a change of the installer's settings reached a client as other
 * figures than the page they were asked to open, with nothing in their own situation changed (2026-12-28).
 * @returns {{ then: object, now: object }}  the same figures twice: the e-mail shows one column (lib/email.js proposalNudgeEmail)
 */
export function offerFiguresNow(snapshot, co) {
  const e = quote(offerQuoteInput(snapshot), snapshotEngine(snapshot?.engine, co)).e;
  return { then: e, now: e };
}

/**
 * Send one follow-up if it is still due. Never throws for an expected reason;
 * returns { ok, sent } or { ok, skipped, reason } or { error }.
 */
export async function sendNudge(db, { code, tier, toneLine = "" }) {
  const { data: prop } = await selectOr((c) => db.from("proposals").select(c).eq("code", code).single(),
    "code, project_id, company_id, snapshot, accepted_at, created_at, nudge_count, nudges_off",
    "code, project_id, company_id, snapshot, accepted_at, created_at, nudge_count");
  if (!prop) return { error: "not_found" };
  if (prop.accepted_at) return { ok: true, skipped: true, reason: "accepted" };
  if (prop.nudges_off === true) return { ok: true, skipped: true, reason: "off_for_offer" };
  // checked again here: the client may have said no, or the offer been signed, since the list was made
  const stop = (await notToNudge(db, [prop])).get(prop.code);
  if (stop) return { ok: true, skipped: true, reason: stop };
  if (await isDemoCompany(db, prop.company_id)) return { ok: true, skipped: true, reason: "demo" };

  const { data: co } = await selectOr((c) => db.from("companies").select(c).eq("id", prop.company_id).single(),
    "id, name, lang, engine, currency, nudge_enabled, subsidy_amount_ron, nudge_days",
    "id, name, lang, engine, currency, nudge_enabled, subsidy_amount_ron");
  if (!co?.nudge_enabled) return { ok: true, skipped: true, reason: "not_enabled" };
  // eligibility re-derived here, on the company's own days: another tier may have been claimed meanwhile
  const days = cleanNudgeDays(co.nudge_days);
  if (nextNudgeTier(prop, days) !== tier) return { ok: true, skipped: true, reason: "tier_mismatch" };

  let proj = null;
  if (prop.project_id) {
    ({ data: proj } = await db.from("projects").select("title, client_name, owner_id").eq("id", prop.project_id).maybeSingle());
  }
  // the address the installer entered when sharing the proposal by email
  const clientEmail = prop.snapshot?.clientEmail || null;
  if (!clientEmail || !emailConfigured()) return { ok: true, skipped: true, reason: "no_email_or_not_configured" };

  let preparedBy = prop.snapshot?.preparedBy || null;
  if (!preparedBy && prop.project_id) {
    const { data: pf } = await db.from("profiles").select("name, phone")
      .eq("company_id", prop.company_id).eq("role", "owner").limit(1).maybeSingle();
    if (pf?.name) preparedBy = { name: pf.name, phone: pf.phone || "" };
  }

  let then, now;
  try {
    ({ then, now } = offerFiguresNow(prop.snapshot, co));
  } catch (err) {
    console.error("nudge quote failed for", code, err?.message);
    return { error: "quote_failed" };
  }

  // Atomic claim: only THIS call moves nudge_count from `tier` to `tier+1`.
  const { data: claimed } = await db.from("proposals")
    .update({ nudge_count: tier + 1, last_nudge_at: new Date().toISOString() })
    .eq("code", code).eq("nudge_count", tier)
    .select("code").maybeSingle();
  if (!claimed) return { ok: true, skipped: true, reason: "already_claimed" };

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://voltmira.com";
  const { subject, html } = proposalNudgeEmail({
    clientName: proj?.client_name || prop.snapshot?.client || "",
    companyName: co.name || "",
    liveUrl: `${appUrl}/p/${code}`,
    lang: co.lang || "ro",
    toneLine: sanitizeToneLine(toneLine),
    then: { paybackYears: then.payback, monthlySavings: Math.round(then.year1 / 12) },
    now: { paybackYears: now.payback, monthlySavings: Math.round(now.year1 / 12) },
    horizon: now.horizon,
    preparedBy,
    // the currency and rate the client was shown when the offer was sent
    currency: effectiveOfferCurrency(prop.snapshot?.offerCurrency, co.currency, prop.snapshot?.market),
    fx: prop.snapshot?.engine?.fx || null,
  });
  // a client who answers writes to the installer who made the quote (else the
  // company's owner), never to VoltMira's sending address
  const result = await sendEmail({ to: clientEmail, subject, html, replyTo: await installerEmail(db, prop.company_id, proj?.owner_id) });

  await logActivity(db, {
    companyId: prop.company_id, kind: "proposal", key: "act_followup_sent",
    params: { b: proj?.client_name || prop.snapshot?.client || "", n: days[tier] },
    text: `Follow-up sent for <b>${proj?.client_name || prop.snapshot?.client || ""}</b> (day ${days[tier]})`,
    link: prop.project_id ? `/projects/${prop.project_id}` : "",
  });
  return { ok: true, sent: !!result.sent };
}
