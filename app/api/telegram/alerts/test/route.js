// app/api/telegram/alerts/test/route.js — "Send a test" in Settings, Notifications: a sample new-lead message to
// the signed-in person's own connected Telegram, marked as a test, so they see what a real one looks like.
import { NextResponse } from "next/server";
import { caller } from "../../../../../lib/apiCaller.js";
import { isRateLimited } from "../../../../../lib/ratelimit.js";
import { normLang } from "../../../../../lib/i18n.js";
import { ot } from "../../../../../lib/opsText.js";
import { sendText } from "../../../../../lib/telegram.js";
import { alertBotToken, leadAlertText } from "../../../../../lib/leadAlertTg.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const me = await caller();
  if (!me) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const token = alertBotToken();
  if (!token) return NextResponse.json({ error: "unavailable" }, { status: 503 });
  if (await isRateLimited(`tga:test:${me.user.id}`, 6, 600_000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  const { data: row } = await me.admin.from("lead_alert_chats").select("chat_id").eq("profile_id", me.user.id).maybeSingle();
  if (!row?.chat_id) return NextResponse.json({ error: "not_linked" }, { status: 409 });
  const { data: co } = await me.admin.from("companies").select("lang").eq("id", me.companyId).maybeSingle();
  const lang = normLang(co?.lang);
  const base = String(process.env.NEXT_PUBLIC_APP_URL || "https://voltmira.com").replace(/\/+$/, "");
  const text = ot("tgm_test", lang) + "\n\n" + leadAlertText({
    lang, url: `${base}/leads`, viaLabel: ot("via_website", lang),
    lead: { name: ot("ml_test_name", lang), phone: "+373 69 000 000", address: "Chișinău", bill: "900 MDL" },
  });
  try {
    await sendText(token, row.chat_id, text);
  } catch (e) {
    if (/blocked|deactivated|chat not found/i.test(e?.message || "")) {
      await me.admin.from("lead_alert_chats").delete().eq("profile_id", me.user.id);
      return NextResponse.json({ error: "not_linked" }, { status: 409 });
    }
    return NextResponse.json({ error: "failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
