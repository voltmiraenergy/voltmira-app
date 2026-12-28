// lib/leadAlert.js — the installer hears of a new lead the moment it arrives: an email to the workspace owner
// (Settings, Notifications, "Email me the moment a new lead arrives") and a Telegram message to every team member
// who connected their Telegram there (lib/leadAlertTg.js). The first installer to call usually wins the job.
//
// Called by lib/leadCapture.js (website form, website chat, the Telegram assistant, the estimate page, Facebook and
// Instagram lead forms) and by the referral page (Telegram only: it sends its own email). Never throws, and gives up
// on a slow service after a few seconds, so the visitor's form never waits long on an alert.
//
// Before add-lead-alerts.sql runs: the email follows the call-request switch (notify_calls), as the estimate page's
// email did, and there are no Telegram chats yet. Without RESEND_API_KEY or TELEGRAM_ALERT_BOT_TOKEN that part is
// skipped quietly.
import { emailConfigured as emailOn, sendEmail as realSend, ownerAlertEmail } from "./email.js";
import { nt } from "./notifyText.js";
import { normLang } from "./i18n.js";
import { ot } from "./opsText.js";
import { alertBotToken, leadAlertText } from "./leadAlertTg.js";
import { sendText } from "./telegram.js";

const appBase = () => String(process.env.NEXT_PUBLIC_APP_URL || "https://voltmira.com").replace(/\/+$/, "");
const EMAILISH = /^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i;

/** The new-lead email is on: its own switch once add-lead-alerts.sql has run, the call-request switch before. */
export function leadEmailOn(co) {
  if (!co) return false;
  if (typeof co.notify_leads === "boolean") return co.notify_leads;
  return co.notify_calls !== false;
}

async function companyOf(db, companyId) {
  const cols = ["id, name, short_name, lang, notify_leads, notify_calls", "id, name, short_name, lang, notify_calls", "id, name, short_name, lang"];
  for (const c of cols) {
    const { data, error } = await db.from("companies").select(c).eq("id", companyId).maybeSingle();
    if (!error) return data || null;
    if (!/notify_leads|notify_calls|column/i.test(error.message || "")) return null;
  }
  return null;
}

/** Each connected team member's Telegram chat, only for people still in this workspace. [] before the migration. */
export async function alertChats(db, companyId) {
  const { data, error } = await db.from("lead_alert_chats").select("profile_id, chat_id").eq("company_id", companyId);
  if (error || !data?.length) return [];
  const { data: members } = await db.from("profiles").select("id").eq("company_id", companyId).in("id", data.map((r) => r.profile_id));
  const still = new Set((members || []).map((m) => m.id));
  return [...new Set(data.filter((r) => still.has(r.profile_id)).map((r) => String(r.chat_id)))];
}

/** The words for a lead's "came via" line, or "" for an unknown channel. */
export function viaLabelOf(via, lang) {
  if (!via) return "";
  const s = ot("via_" + via, lang);
  return s === "via_" + via ? "" : s;
}

/** The page the alert opens: that contact on the Contacte page, or the whole list when its id is not known (a test message). */
const leadPath = (lead) => "/leads" + (lead?.id ? "#" + lead.id : "");

/**
 * The owner's new-lead email (also the sample behind Settings' "Send me a test", lib/notifyTest.js).
 * @param {{ lang: string, lead?: object, viaLabel?: string, extra?: [string, string][], words?: object, appUrl?: string }} a
 * @returns {{ subject: string, html: string, replyTo?: string }}
 */
export function leadAlertEmail({ lang, lead = {}, viaLabel = "", extra = [], words = {}, appUrl }) {
  const has = (v) => String(v ?? "").trim() !== "";
  const name = String(lead.name || "").trim() || ot("ml_none", lang);
  const rows = [
    [ot("ml_phone", lang), String(lead.phone || "").trim() || ot("ml_none", lang)],
    ...(has(lead.email) ? [[ot("ml_email", lang), String(lead.email).trim()]] : []),
    ...(has(lead.address) ? [[ot("ml_addr", lang), String(lead.address).trim()]] : []),
    ...(has(lead.bill) ? [[ot("ml_bill", lang), String(lead.bill).trim()]] : []),
    ...extra.filter(([, v]) => has(v)).map(([k, v]) => [String(k), String(v)]),
    ...(viaLabel ? [[ot("ml_via", lang), viaLabel]] : []),
    ...(has(lead.message) ? [[ot("ml_msg", lang), String(lead.message).trim().slice(0, 500)]] : []),
  ];
  const { html } = ownerAlertEmail({
    lang, kicker: words.kicker || ot("ml_kicker", lang), heading: words.heading || ot("ml_heading", lang, { client: name }),
    rows, lead: words.lead || ot("ml_lead", lang), cta: { label: ot("ml_cta", lang), href: leadPath(lead) },
    foot: nt("foot", lang), appUrl: appUrl || appBase(),
  });
  const email = String(lead.email || "").trim();
  return { subject: words.subject || ot("ml_subject", lang, { client: name }), html, replyTo: EMAILISH.test(email) ? email : undefined };
}

const within = (p, ms) => new Promise((resolve) => {
  const t = setTimeout(() => resolve("timeout"), ms);
  t.unref?.();
  Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, () => { clearTimeout(t); resolve("failed"); });
});

/**
 * @param {object} db  service-role client
 * @param {object} a
 * @param {string} a.companyId
 * @param {string} [a.via]  website | website_chat | telegram | estimate | referral | facebook | instagram
 * @param {{ id?, name?, phone?, email?, address?, bill?, message? }} a.lead  the saved row's id and what the visitor left (bill as display text)
 * @param {(lang: string) => [string, string][]} [a.extra]  more facts, as [label, value], in the email and the message
 * @param {(lang: string) => { subject?, kicker?, heading?, lead? }} [a.mail]  the email's own words, for a page that has them
 * @param {boolean} [a.email]  false: Telegram only (the caller sends its own email)
 * @param {object} [io]  for tests: { emailConfigured, sendEmail, tgToken, tgSend, appUrl, timeoutMs }
 * @returns {Promise<{ email: "sent"|"off"|"no_owner"|"failed"|"timeout", telegram: number }>}
 */
export async function sendLeadAlert(db, a, io = {}) {
  const out = { email: "off", telegram: 0 };
  try {
    const co = await companyOf(db, a.companyId);
    if (!co) return out;
    const lang = normLang(co.lang);
    const lead = a.lead || {};
    const url = (io.appUrl || appBase()) + leadPath(lead);
    const viaLabel = viaLabelOf(a.via, lang);
    const extra = (typeof a.extra === "function" ? a.extra(lang) : []) || [];
    const name = String(lead.name || "").trim() || ot("ml_none", lang);
    const jobs = [];
    const ms = io.timeoutMs || 8000;

    const mailOn = (io.emailConfigured || emailOn)();
    if (a.email !== false && mailOn && leadEmailOn(co)) {
      jobs.push(within((async () => {
        const { data: owner } = await db.from("profiles").select("email").eq("company_id", co.id)
          .eq("role", "owner").not("email", "eq", "").limit(1).maybeSingle();
        if (!owner?.email) return "no_owner";
        const words = (typeof a.mail === "function" ? a.mail(lang) : null) || {};
        const { subject, html, replyTo } = leadAlertEmail({ lang, lead, viaLabel, extra, words, appUrl: io.appUrl });
        const r = await (io.sendEmail || realSend)({ to: owner.email, subject, html, replyTo });
        return r?.sent ? "sent" : "failed";
      })(), ms).then((v) => { out.email = v; }));
    }

    const token = io.tgToken !== undefined ? io.tgToken : alertBotToken();
    if (token) {
      jobs.push(within((async () => {
        const chats = await alertChats(db, co.id);
        if (!chats.length) return 0;
        const text = leadAlertText({ lang, lead: { ...lead, name }, viaLabel, extra, url });
        const send = io.tgSend || ((chatId, body) => sendText(token, chatId, body));
        let n = 0;
        await Promise.all(chats.map(async (chatId) => {
          try { await send(chatId, text); n++; } catch (e) {
            // a person who blocked the bot or deleted the chat is disconnected, so no one keeps sending into nothing
            if (/blocked|deactivated|chat not found|kicked/i.test(e?.message || "")) {
              await db.from("lead_alert_chats").delete().eq("company_id", co.id).eq("chat_id", chatId);
            } else console.error("[leadAlert] telegram send failed:", e?.code || "", e?.message || "");
          }
        }));
        return n;
      })(), ms).then((v) => { out.telegram = typeof v === "number" ? v : 0; }));
    }
    await Promise.all(jobs);
  } catch (e) {
    console.error("[leadAlert] failed:", e?.message);
  }
  return out;
}
