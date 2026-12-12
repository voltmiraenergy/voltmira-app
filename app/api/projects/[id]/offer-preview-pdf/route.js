// app/api/projects/[id]/offer-preview-pdf/route.js: the PDF of an offer before it is sent (the draft, marked DRAFT on
// every page in the offer's language) or of an earlier version as it was sent (?v=2). Printed from the installer's
// preview (app/offer-preview/[id]?print=1) by the same renderer as the client's PDF, so it is the same document.
//
// AUTH: signed in, the company's own quote (the preview page checks it again through row security); the headless
// browser replays the caller's own session cookies, so it can never render more than they may see. Nothing is
// recorded: no offer, version or event is created.
import { NextResponse } from "next/server";
import { renderPdf, requestOrigin } from "../../../../../lib/renderProposalPdf.js";
import { supabaseServer } from "../../../../../lib/supabase.js";
import { currentUser, currentCompany } from "../../../../../lib/session.js";
import { projectVisibility } from "../../../../../lib/projectAccess.js";
import { isRateLimited, clientIp } from "../../../../../lib/ratelimit.js";
import { isDemoEmail } from "../../../../../lib/demo.js";
import { proposalFileName } from "../../../../../lib/proposalFileName.js";
import { ovt } from "../../../../../lib/offerVersionText.js";
import { normLang } from "../../../../../lib/i18n.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID_RE = /^[0-9a-f-]{36}$/i;

/** Only the Supabase auth cookies are replayed. */
function authCookies(req) {
  return req.cookies.getAll().filter((c) => c.name.startsWith("sb-")).map((c) => ({ name: c.name, value: c.value }));
}

export async function GET(req, props) {
  const params = await props.params;
  if (await isRateLimited(`pdfprev:${clientIp(req)}`, 30, 60 * 60 * 1000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  if (!UUID_RE.test(params.id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const co = await currentCompany();
  if (!co) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const { data: p } = await (await supabaseServer()).from("projects").select("id, title, company_id, owner_id").eq("id", params.id).maybeSingle();
  if (!p || p.company_id !== co.id || !(await projectVisibility(user, co))(p)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const v = new URL(req.url).searchParams.get("v");
  const version = /^\d{1,4}$/.test(String(v || "")) ? Number(v) : null;
  const target = `${requestOrigin(req)}/offer-preview/${params.id}?print=1&auto=0${version ? `&v=${version}` : ""}`;
  // the draft says so on every page; a sent version is printed as it was sent (a demo workspace says DEMO)
  const watermark = !version ? ovt("watermark", normLang(co.lang)) : isDemoEmail(user.email) ? "DEMO" : null;
  try {
    // the pages filled like the client's own PDF (lib/fitPages.js), so the preview is what the client will get
    const { pdf } = await renderPdf(target, { cookies: authCookies(req), ready: ".pv-top", fit: {}, watermark });
    const base = proposalFileName({ companyName: co.name, code: version ? `v${version}` : "draft" });
    return new NextResponse(pdf, {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `inline; filename="${base}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (e) {
    console.error("[pdf preview] failed:", e?.message || e);
    // the browser's own print view of the same preview, rather than an error
    return NextResponse.redirect(`${requestOrigin(req)}/offer-preview/${params.id}?print=1${version ? `&v=${version}` : ""}`, 303);
  }
}
