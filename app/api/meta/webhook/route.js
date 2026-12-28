// app/api/meta/webhook/route.js — where Meta announces a new lead from a connected page's lead form, on Facebook or
// on the Instagram account linked to the page (lib/metaLeads.js, lib/metaServer.js).
//   GET   Meta checking the address when the webhook is set up in the Meta app: the challenge echoed back
//   POST  a delivery, signed with the app secret: each new lead read with its page's token and saved once
// Public (Meta calls it); everything that is not Meta's signed delivery is refused. An error answer makes Meta
// deliver again later, so one is given only when a lead could not be saved for a passing reason.
import { NextResponse } from "next/server";
import { metaConfig, verifyChallenge, verifySignature, parseLeadgen } from "../../../../lib/metaLeads.js";
import { handleLeadgen } from "../../../../lib/metaServer.js";
import { keyFromEnv } from "../../../../lib/secretBox.js";
import { supabaseAdmin } from "../../../../lib/supabase.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const MAX_BYTES = 512 * 1024;
const NO_STORE = { "cache-control": "no-store" };

export async function GET(req) {
  const cfg = metaConfig();
  if (!cfg) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  const challenge = verifyChallenge(req.nextUrl.searchParams, cfg.verifyToken);
  if (!challenge) return NextResponse.json({ error: "forbidden" }, { status: 403, headers: NO_STORE });
  return new NextResponse(challenge, { status: 200, headers: { ...NO_STORE, "content-type": "text/plain; charset=utf-8" } });
}

export async function POST(req) {
  const cfg = metaConfig();
  if (!cfg) return NextResponse.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
  if (Number(req.headers.get("content-length") || 0) > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413, headers: NO_STORE });
  let raw;
  try {
    raw = Buffer.from(await req.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400, headers: NO_STORE });
  }
  if (raw.length > MAX_BYTES) return NextResponse.json({ error: "too_large" }, { status: 413, headers: NO_STORE });
  // the signature covers the exact bytes Meta sent: checked before the body is read at all
  if (!verifySignature(raw, req.headers.get("x-hub-signature-256"), cfg.appSecret)) {
    return NextResponse.json({ error: "bad_signature" }, { status: 401, headers: NO_STORE });
  }
  let body = null;
  try { body = JSON.parse(raw.toString("utf8")); } catch { body = null; }
  const events = parseLeadgen(body);
  // signed but nothing to save here (another field, or a test ping): answered so Meta does not send it again
  if (!events.length) return NextResponse.json({ ok: true }, { headers: NO_STORE });

  const { retry, results } = await handleLeadgen(supabaseAdmin(), events, { cfg, key: keyFromEnv() });
  // counts only: a lead's name or phone never goes to the logs
  const tally = results.reduce((m, r) => ({ ...m, [r.status]: (m[r.status] || 0) + 1 }), {});
  if (retry) {
    console.warn("[meta] delivery not fully saved, Meta will deliver it again:", JSON.stringify(tally));
    return NextResponse.json({ ok: false }, { status: 503, headers: NO_STORE });
  }
  if (tally.needs_db) console.warn("[meta] leads not saved: the database needs add-meta-leads.sql");
  if (tally.kept) console.warn("[meta] a page needs reconnecting; its leads are kept until then:", tally.kept);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
