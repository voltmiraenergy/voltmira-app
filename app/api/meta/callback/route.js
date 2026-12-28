// app/api/meta/callback/route.js — Facebook sends the installer back here after its sign-in (app/api/meta/connect).
// The signed state must name the same person and workspace that is signed in now. Then the code becomes a token,
// the pages they granted are listed, and:
//   no page     the card says the account manages none
//   one page    it is connected at once (subscribed to its leads, its token stored sealed)
//   more        the card lists them to choose from; the person's token waits in a sealed, httpOnly cookie for
//               15 minutes (lib/metaServer.js sealPick), never in the page
// Every answer goes back to Settings, Notifications, which says what happened.
import { NextResponse } from "next/server";
import { caller } from "../../../../lib/apiCaller.js";
import { metaConfig, readState, META_STATE_TTL_MS } from "../../../../lib/metaLeads.js";
import { exchangeCode, listPages, connectPage, catchUpPage, sealPick, PICK_COOKIE, metaRedirectUri } from "../../../../lib/metaServer.js";
import { keyFromEnv } from "../../../../lib/secretBox.js";
import { writeAudit } from "../../../../lib/audit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const back = (req, result) => {
  const res = NextResponse.redirect(new URL(`/settings?tab=notifications&meta=${result}`, req.url), 303);
  res.headers.set("cache-control", "no-store");
  return res;
};

export async function GET(req) {
  const sp = req.nextUrl.searchParams;
  const me = await caller();
  if (!me) return NextResponse.redirect(new URL("/login", req.url), 303);
  const cfg = metaConfig();
  const key = keyFromEnv();
  if (!cfg || !key) return back(req, "unavailable");
  const st = readState(sp.get("state"), Date.now(), cfg.appSecret);
  if (!st || st.userId !== me.user.id || st.companyId !== me.companyId) return back(req, "failed");
  if (!me.canManage) return back(req, "not_allowed");
  // the person pressed Cancel, or refused the permissions, on Facebook
  if (sp.get("error") || !sp.get("code")) return back(req, "denied");

  let userToken, pages;
  try {
    userToken = await exchangeCode(cfg, { code: sp.get("code"), redirectUri: metaRedirectUri() });
    pages = await listPages(cfg, userToken);
  } catch {
    return back(req, "failed");
  }
  if (!pages.length) return back(req, "no_pages");

  if (pages.length === 1) {
    const page = pages[0];
    const r = await connectPage(me.admin, cfg, { companyId: me.companyId, userId: me.user.id, page, key });
    if (!r.ok) return back(req, r.error);
    await writeAudit(me.admin, { companyId: me.companyId, actor: { id: me.user.id, email: me.user.email }, action: "meta.page_connect",
      entity: "meta_page", entityId: page.id, after: { page_name: page.name } });
    // leads it announced while it was not connected properly come in now
    await catchUpPage(me.admin, cfg, { pageId: page.id, key });
    return back(req, "done");
  }

  const res = back(req, "pick");
  res.cookies.set(PICK_COOKIE, sealPick({ userId: me.user.id, companyId: me.companyId, token: userToken, nowMs: Date.now() }, key), {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: Math.floor(META_STATE_TTL_MS / 1000),
  });
  return res;
}
