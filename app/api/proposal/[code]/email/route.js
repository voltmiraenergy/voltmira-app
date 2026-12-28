// app/api/proposal/[code]/email/route.js — send the proposal PDF to the client.
//
// This is the capability browser-printing made impossible: the PDF only existed
// after a human clicked through a print dialog on their own machine, so nothing
// server-side could ever attach it. Now it renders on demand and goes out with
// the covering note.
//
// AUTHORISATION MATTERS HERE. /p/<code> is a capability URL — anyone holding the
// link can read the proposal — but sending mail in an installer's name is not a
// read. The caller must be signed in AND the proposal must belong to their
// company, otherwise a leaked code would let a stranger email arbitrary
// recipients under that installer's brand.
import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../../../lib/supabase.js";
import { currentUser, currentCompany, currentActor } from "../../../../../lib/session.js";
import { renderProposalPdf } from "../../../../../lib/renderProposalPdf.js";
import { sendEmail, proposalEmail, emailConfigured } from "../../../../../lib/email.js";
import { isRateLimited, clientIp } from "../../../../../lib/ratelimit.js";
import { logActivity } from "../../../../../lib/activity.js";
import { isDemoEmail } from "../../../../../lib/demo.js";
import { holdFor } from "../../../../../lib/feeHold.js";
import { markSentWith } from "../../../../../lib/offerServer.js";
import { sendCrmWebhook } from "../../../../../lib/crmWebhook.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Deliberately simple: a full RFC 5322 regex rejects addresses people actually
// use. This catches typos; Resend is the real validator.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req, props) {
  const params = await props.params;
  if (!emailConfigured()) {
    return NextResponse.json({ error: "email_not_configured" }, { status: 503 });
  }
  if (await isRateLimited(`pdfmail:${clientIp(req)}`, 30, 60 * 60 * 1000)) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }

  const code = params.code;
  if (!/^[a-z0-9]{4,32}$/i.test(code)) {
    return NextResponse.json({ error: "bad_code" }, { status: 400 });
  }

  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const co = await currentCompany();
  if (!co) return NextResponse.json({ error: "no_company" }, { status: 403 });
  // a demo workspace is for looking: nothing it makes is sent to a real address (lib/demoServer.js)
  if (isDemoEmail(user.email)) return NextResponse.json({ error: "demo_only" }, { status: 403 });
  // a VoltMira statement 30 days late: no offer goes out until it is paid (lib/feeHold.js)
  if ((await holdFor(supabaseAdmin(), co.id)).level >= 2) return NextResponse.json({ error: "fee_hold_offers" }, { status: 402 });

  let body;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "bad_json" }, { status: 400 }); }
  const to = String(body?.to || "").trim();
  const note = String(body?.note || "").slice(0, 1000);
  if (!EMAIL_RE.test(to)) return NextResponse.json({ error: "bad_email" }, { status: 400 });
  // This sends mail from VoltMira's own domain to any address typed in: a day's cap for the workspace, and for
  // one recipient, so an account cannot be used to flood a stranger's inbox or burn the sender's reputation.
  if (await isRateLimited(`pdfmail-co:${co.id}`, 100, 86_400_000) || await isRateLimited(`pdfmail-to:${co.id}:${to.toLowerCase()}`, 5, 86_400_000)) {
    return NextResponse.json({ error: "rate" }, { status: 429 });
  }

  const admin = supabaseAdmin();
  const { data: prop } = await admin.from("proposals")
    .select("code, company_id, project_id, snapshot").eq("code", code).maybeSingle();
  if (!prop) return NextResponse.json({ error: "not_found" }, { status: 404 });
  // The ownership check. Without it, a capability URL would become a licence to
  // send mail as someone else's company.
  if (prop.company_id !== co.id) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }

  const base = process.env.NEXT_PUBLIC_APP_URL || new URL(req.url).origin;
  let pdf;
  try {
    ({ pdf } = await renderProposalPdf(code, base, { watermark: isDemoEmail(user.email) ? "DEMO" : null }));
  } catch (e) {
    console.error("[pdfmail] render failed:", e?.message || e);
    return NextResponse.json({ error: "pdf_failed" }, { status: 500 });
  }

  const snap = prop.snapshot || {};
  const { subject, html } = proposalEmail({
    clientName: snap.client || "",
    companyName: co.name,
    liveUrl: `${base}/p/${code}`,
    kw: snap.kw != null ? Number(snap.kw) : null,
    note,
    // the client reads it in the workspace's language, formally addressed
    lang: co.lang,
  });

  const res = await sendEmail({
    to, subject, html,
    // Replies reach the installer, not VoltMira's notify mailbox.
    replyTo: user.email || undefined,
    attachments: [{ filename: `proposal-${code}.pdf`, content: pdf.toString("base64") }],
  });
  if (!res.sent) {
    return NextResponse.json({ error: res.error || "send_failed" }, { status: 502 });
  }

  // The offer has left: a draft becomes sent. The mail is already out, so a failure here is logged, not returned as one.
  const sent = await markSentWith(admin, prop.project_id, "email").catch((e) => ({ ok: false, error: e?.message }));
  if (!sent.ok) console.error("[pdfmail] not marked sent:", sent.error);
  else if (!sent.already) await sendCrmWebhook(co.id, "proposal.sent", { projectId: prop.project_id, title: sent.project.title || "", code, via: "email" });

  // Same feed the rest of the app writes to, so "I emailed this" is visible to
  // the whole team rather than living only in the sender's memory.
  try {
    await logActivity(admin, {
      companyId: co.id, kind: "sent", key: "act_emailed",
      params: { b: snap.title || code, to },
      text: `Emailed the proposal for <b>${snap.title || code}</b> to ${to}`,
      actor: await currentActor(), link: `/projects/${prop.project_id}`,
    });
  } catch { /* the mail already went; never fail the request on the log */ }

  return NextResponse.json({ ok: true, to, marked: !!sent.ok, sentAt: sent.sentAt || null });
}
