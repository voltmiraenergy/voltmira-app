// app/api/meta/connect/route.js — Settings, Notifications, "Facebook and Instagram lead forms", "Connect a Facebook
// page": sends the installer to Facebook's sign-in, which asks which of their pages VoltMira may read the lead forms
// of. The state it carries is signed and names this person and workspace (lib/metaLeads.js signState), so the answer
// (app/api/meta/callback) cannot be replayed into another account. Only the owner or a manager connects pages.
import { NextResponse } from "next/server";
import { caller } from "../../../../lib/apiCaller.js";
import { metaConfig, signState, connectUrl } from "../../../../lib/metaLeads.js";
import { metaRedirectUri } from "../../../../lib/metaServer.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const back = (req, result) => NextResponse.redirect(new URL(`/settings?tab=notifications&meta=${result}`, req.url), 303);

export async function GET(req) {
  const me = await caller();
  if (!me) return NextResponse.redirect(new URL("/login", req.url), 303);
  if (!me.canManage) return back(req, "not_allowed");
  const cfg = metaConfig();
  if (!cfg) return back(req, "unavailable");
  const state = signState({ userId: me.user.id, companyId: me.companyId, nowMs: Date.now() }, cfg.appSecret);
  if (!state) return back(req, "failed");
  const res = NextResponse.redirect(connectUrl({ appId: cfg.appId, version: cfg.version, redirectUri: metaRedirectUri(), state, configId: cfg.configId }), 303);
  res.headers.set("cache-control", "no-store");
  return res;
}
