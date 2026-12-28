// app/api/telegram/alerts/route.js — Telegram delivers what people write to VoltMira's alerts bot here
// (registered by lib/leadAlertBot.js). Every update must carry the secret header only Telegram and this server
// know. Three things happen here:
//   "/start <code>"  from Settings, Notifications, Connect Telegram: the signed code (lib/leadAlertTg.js) says
//                    which team member is connecting; their chat is kept in lead_alert_chats, once per code
//   blocked bot      the person stopped the bot in Telegram: their chat is removed
//   anything else    a short answer on what the bot is for
// Always answers 200 once the update is genuine: anything else makes Telegram send the same update again.
import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../lib/supabase.js";
import { isRateLimited } from "../../../../lib/ratelimit.js";
import { normLang } from "../../../../lib/i18n.js";
import { ot } from "../../../../lib/opsText.js";
import { sendText, webhookServerSecret } from "../../../../lib/telegram.js";
import { alertBotToken, alertWebhookSecret, parseAlertUpdate, readStartCode } from "../../../../lib/leadAlertTg.js";
import crypto from "node:crypto";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const OK = () => NextResponse.json({ ok: true });

function secretOk(given, server) {
  const want = alertWebhookSecret(server);
  const g = String(given || "");
  return g.length === want.length && crypto.timingSafeEqual(Buffer.from(g), Buffer.from(want));
}

export async function POST(req) {
  const server = webhookServerSecret();
  const token = alertBotToken();
  if (!server || !token || !secretOk(req.headers.get("x-telegram-bot-api-secret-token"), server)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let update; try { update = await req.json(); } catch { return OK(); }
  const u = parseAlertUpdate(update);
  if (!u) return OK();
  const updateId = Number(update.update_id) || null;
  if (updateId && (await isRateLimited(`tga:upd:${updateId}`, 1, 86_400_000))) return OK();
  const db = supabaseAdmin();
  const say = async (text) => { try { await sendText(token, u.chatId, text); } catch (e) { console.error("[tg-alerts] send failed", e?.code, e?.message); } };

  if (u.kind === "blocked") {
    await db.from("lead_alert_chats").delete().eq("chat_id", u.chatId);
    return OK();
  }
  if (await isRateLimited(`tga:chat:${u.chatId}`, 20, 600_000)) return OK();
  if (u.kind !== "start" || !u.code) { await say(ot("tgm_hello", u.lang)); return OK(); }

  const read = readStartCode(u.code, Date.now(), server);
  // each code connects one chat, once: a link that was forwarded or seen over a shoulder cannot be used again
  if (!read || read.expired || (await isRateLimited(`tga:code:${u.code}`, 1, 2 * 3600_000))) { await say(ot("tgm_expired", u.lang)); return OK(); }

  const { data: prof } = await db.from("profiles").select("id, company_id").eq("id", read.profileId).maybeSingle();
  if (!prof?.company_id) { await say(ot("tgm_expired", u.lang)); return OK(); }
  const { data: co } = await db.from("companies").select("name, short_name, lang").eq("id", prof.company_id).maybeSingle();
  const lang = normLang(co?.lang || u.lang);
  const { error } = await db.from("lead_alert_chats").upsert({
    profile_id: prof.id, company_id: prof.company_id, chat_id: u.chatId, tg_username: u.username, created_at: new Date().toISOString(),
  }, { onConflict: "profile_id" });
  if (error) {
    console.error("[tg-alerts] link not saved:", error.message);
    await say(ot("tg_failed", lang));
    return OK();
  }
  await say(ot("tgm_linked", lang, { company: co?.short_name || co?.name || "VoltMira Studio" }));
  return OK();
}
