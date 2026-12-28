// lib/leadAlertBot.js — the server side of VoltMira's alerts bot that the routes share: its username (for the
// t.me link) and making sure Telegram delivers to /api/telegram/alerts. Server-only; lib/leadAlertTg.js holds the
// pure parts. Each answer is kept for the life of the server instance, so a page that checks the connection every
// few seconds does not call Telegram every few seconds.
import { tgCall, webhookServerSecret } from "./telegram.js";
import { alertBotToken, alertWebhookSecret } from "./leadAlertTg.js";

const appUrl = () => String(process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
export const alertWebhookUrl = () => `${appUrl()}/api/telegram/alerts`;

/** What is missing on this server for the alerts bot: [] when it can work. */
export function alertBotMissing() {
  const out = [];
  if (!alertBotToken()) out.push("TELEGRAM_ALERT_BOT_TOKEN");
  if (!webhookServerSecret()) out.push("CREDENTIALS_SECRET_KEY");
  if (!/^https:\/\//.test(appUrl())) out.push("https");
  return out;
}

let me = null;
/** The bot's @username, without the @. Throws TelegramError when Telegram refuses the token. */
export async function alertBotUsername() {
  if (me) return me;
  const bot = await tgCall(alertBotToken(), "getMe");
  me = String(bot?.username || "");
  return me;
}

let hookedAt = 0;
/** Point the bot at this server once per hour at most; Telegram keeps a webhook until it is changed. */
export async function ensureAlertWebhook() {
  if (Date.now() - hookedAt < 3600_000) return;
  const token = alertBotToken();
  const want = alertWebhookUrl();
  const info = await tgCall(token, "getWebhookInfo").catch(() => null);
  if (info?.url !== want) {
    await tgCall(token, "setWebhook", {
      url: want,
      secret_token: alertWebhookSecret(webhookServerSecret()),
      allowed_updates: ["message", "my_chat_member"],
      drop_pending_updates: true,
    });
  }
  hookedAt = Date.now();
}
