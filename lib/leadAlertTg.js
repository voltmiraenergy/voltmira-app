// lib/leadAlertTg.js — the pure parts of the new-lead Telegram alert (lib/leadAlert.js sends it).
//
// One VoltMira bot for every workspace (TELEGRAM_ALERT_BOT_TOKEN, made once with @BotFather), unlike the lead
// assistant, where each installer brings their own bot. A team member connects their own Telegram from Settings,
// Notifications: the page opens t.me/<bot>?start=<code>, Telegram sends "/start <code>" to the webhook
// (app/api/telegram/alerts), and the code says, signed and with an expiry, which VoltMira profile is connecting.
// The chat id is then kept server-side only (lead_alert_chats, add-lead-alerts.sql).
//
// The code fits Telegram's start parameter (at most 64 characters of A-Z a-z 0-9 _ -): the profile id as 32 hex
// characters, the expiry as 7 base-36 characters (seconds), and 16 characters of an HMAC over both.
import crypto from "node:crypto";
import { validToken, webhookSecret } from "./telegram.js";
import { ot } from "./opsText.js";

export const ALERT_LINK_TTL_MS = 60 * 60 * 1000;
const HEX32 = /^[0-9a-f]{32}$/;
const CODE = /^([0-9a-f]{32})([0-9a-z]{7})([A-Za-z0-9_-]{16})$/;

/** VoltMira's alerts bot token, or "" when this server has none (the feature then says it is not switched on). */
export function alertBotToken(env = process.env) {
  const t = String(env.TELEGRAM_ALERT_BOT_TOKEN || "").trim();
  return validToken(t) ? t : "";
}

/** The secret Telegram sends back with each update to the alerts webhook (derived, never stored). */
export const alertWebhookSecret = (serverSecret) => webhookSecret("lead-alerts", serverSecret);

const mac = (body, secret) =>
  crypto.createHmac("sha256", "voltmira-tg-alert:" + secret).update(body).digest("base64url").slice(0, 16);

/** The start code for `profileId`, valid for ALERT_LINK_TTL_MS. Null without a server secret or a real id. */
export function startCode(profileId, nowMs, secret) {
  const hex = String(profileId || "").toLowerCase().replace(/-/g, "");
  if (!secret || !HEX32.test(hex)) return null;
  const exp = Math.floor((nowMs + ALERT_LINK_TTL_MS) / 1000).toString(36).padStart(7, "0");
  if (exp.length !== 7) return null;
  return hex + exp + mac(hex + exp, secret);
}

/**
 * Read a start code back.
 * @returns {{ profileId: string } | { expired: true } | null}  null for anything forged or malformed
 */
export function readStartCode(code, nowMs, secret) {
  const m = CODE.exec(String(code || ""));
  if (!m || !secret) return null;
  const want = mac(m[1] + m[2], secret);
  if (!crypto.timingSafeEqual(Buffer.from(m[3]), Buffer.from(want))) return null;
  if (parseInt(m[2], 36) * 1000 < nowMs) return { expired: true };
  const h = m[1];
  return { profileId: `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}` };
}

const langOf = (code) => (/^ro\b/i.test(code || "") ? "ro" : /^ru\b/i.test(code || "") ? "ru" : "en");

/**
 * What the alerts webhook needs from an update.
 * @returns {{ kind: "start", chatId: string, code: string, username: string, lang: string }
 *   | { kind: "blocked", chatId: string } | { kind: "other", chatId: string, lang: string } | null}
 */
export function parseAlertUpdate(update) {
  const cm = update?.my_chat_member;
  if (cm) {
    if (cm.chat?.type === "private" && cm.new_chat_member?.status === "kicked") return { kind: "blocked", chatId: String(cm.chat.id) };
    return null;
  }
  const m = update?.message;
  if (!m || m.chat?.type !== "private" || m.from?.is_bot) return null;
  const chatId = String(m.chat.id);
  const lang = langOf(m.from?.language_code);
  const text = typeof m.text === "string" ? m.text.trim() : "";
  const s = /^\/start(?:@\w+)?(?:\s+(\S+))?$/.exec(text);
  if (s) return { kind: "start", chatId, code: s[1] || "", username: String(m.from?.username || "").slice(0, 64), lang };
  return { kind: "other", chatId, lang };
}

const clip = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

/**
 * The Telegram message for a new lead: plain text (no markup to escape), one fact a line, the link to Leads last.
 * @param {{ lang: string, lead: { name?, phone?, email?, address?, bill?, message? }, viaLabel?: string, extra?: [string, string][], url: string }} a
 */
export function leadAlertText({ lang, lead = {}, viaLabel = "", extra = [], url }) {
  const line = (k, v) => (clip(v, 300) ? `${ot(k, lang)}: ${clip(v, 300)}` : "");
  const facts = [
    ot("tgm_new", lang, { name: clip(lead.name, 120) || ot("ml_none", lang) }),
    `${ot("ml_phone", lang)}: ${clip(lead.phone, 40) || ot("ml_none", lang)}`,
    line("ml_email", lead.email),
    line("ml_addr", lead.address),
    line("ml_bill", lead.bill),
    ...extra.filter(([, v]) => clip(v, 300)).map(([k, v]) => `${clip(k, 60)}: ${clip(v, 300)}`),
    viaLabel ? `${ot("ml_via", lang)}: ${viaLabel}` : "",
    line("ml_msg", lead.message),
  ].filter(Boolean);
  return [...facts, "", ot("tgm_open", lang, { url })].join("\n");
}
