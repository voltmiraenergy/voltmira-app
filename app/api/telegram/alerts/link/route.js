// app/api/telegram/alerts/link/route.js — Settings, Notifications, "New leads in Telegram", for the signed-in
// person only (never someone else on the team):
//   GET     whether this server can send alerts, whether the database has the table, this person's connection,
//           and a fresh link that opens the bot with a signed code (valid an hour, usable once)
//   DELETE  disconnect this person's Telegram
import { NextResponse } from "next/server";
import { caller } from "../../../../../lib/apiCaller.js";
import { webhookServerSecret, TelegramError } from "../../../../../lib/telegram.js";
import { startCode } from "../../../../../lib/leadAlertTg.js";
import { alertBotMissing, alertBotUsername, ensureAlertWebhook } from "../../../../../lib/leadAlertBot.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const missingTable = (e) => e?.code === "42P01" || e?.code === "PGRST205" || /lead_alert_chats|does not exist|schema cache/i.test(e?.message || "");

export async function GET() {
  const me = await caller();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data, error } = await me.admin.from("lead_alert_chats").select("tg_username, created_at").eq("profile_id", me.user.id).maybeSingle();
  const migrated = !(error && missingTable(error));
  const linked = data ? { since: data.created_at, username: data.tg_username || "" } : null;
  const missing = alertBotMissing();
  if (!migrated || missing.length) return NextResponse.json({ available: !missing.length, missing, migrated, linked, startUrl: null });

  let startUrl = null;
  try {
    await ensureAlertWebhook();
    const bot = await alertBotUsername();
    const code = startCode(me.user.id, Date.now(), webhookServerSecret());
    if (bot && code) startUrl = `https://t.me/${bot}?start=${code}`;
  } catch (e) {
    return NextResponse.json({ available: true, missing: [], migrated, linked, startUrl: null, error: e instanceof TelegramError ? e.code : "network" });
  }
  return NextResponse.json({ available: true, missing: [], migrated, linked, startUrl });
}

export async function DELETE() {
  const me = await caller();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { error } = await me.admin.from("lead_alert_chats").delete().eq("profile_id", me.user.id);
  if (error && !missingTable(error)) return NextResponse.json({ error: "db" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
