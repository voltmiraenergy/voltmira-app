"use server";
// lib/metaActions.js — what the Settings card "Facebook and Instagram lead forms" (app/(app)/settings/MetaLeads.jsx)
// asks the server: the workspace's connected pages, the pages to choose from after a sign-in, connecting one of
// them, and disconnecting. The workspace and the person come from the session (lib/apiCaller.js), never from the
// page; tokens never leave the server. Only the owner or a manager connects or disconnects.
import { cookies } from "next/headers";
import { caller } from "./apiCaller.js";
import { metaConfig } from "./metaLeads.js";
import { PICK_COOKIE, openPick, listPages, connectPage, disconnectPage, catchUpPage } from "./metaServer.js";
import { keyFromEnv } from "./secretBox.js";
import { writeAudit } from "./audit.js";

const missing = (e) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
const PAGE_ID = /^\d{1,30}$/;

async function pickToken(me, key) {
  const raw = (await cookies()).get(PICK_COOKIE)?.value;
  return raw && key ? openPick(raw, { userId: me.user.id, companyId: me.companyId, nowMs: Date.now() }, key) : null;
}

async function clearPick() {
  (await cookies()).set(PICK_COOKIE, "", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 0 });
}

/**
 * @returns {Promise<{ ok: true, on: boolean, canManage: boolean, needsDb: boolean,
 *   pages: { id, name, since, last, broken }[], pick: { id, name, connected }[] | null } | { ok: false, error: string }>}
 */
export async function metaLeadsState() {
  const me = await caller();
  if (!me) return { ok: false, error: "unauthorized" };
  const cfg = metaConfig();
  const { data, error } = await me.admin.from("meta_pages").select("page_id, page_name, connected_at, last_lead_at, broken_at")
    .eq("company_id", me.companyId).order("connected_at", { ascending: true });
  if (error && !missing(error)) return { ok: false, error: "db" };
  const needsDb = missing(error);
  const pages = (data || []).map((p) => ({ id: p.page_id, name: p.page_name || p.page_id, since: p.connected_at, last: p.last_lead_at, broken: !!p.broken_at }));
  let pick = null;
  if (cfg && me.canManage && !needsDb) {
    const token = await pickToken(me, keyFromEnv());
    if (token) {
      try {
        pick = (await listPages(cfg, token)).map((p) => ({ id: p.id, name: p.name, connected: pages.some((x) => x.id === p.id) }));
      } catch {
        pick = null;
      }
    }
  }
  return { ok: true, on: !!cfg, canManage: !!me.canManage, needsDb, pages, pick };
}

/** Connect one of the pages listed after the sign-in. */
export async function metaConnectPage(pageId) {
  const me = await caller();
  if (!me) return { ok: false, error: "unauthorized" };
  if (!me.canManage) return { ok: false, error: "not_allowed" };
  const cfg = metaConfig();
  const key = keyFromEnv();
  if (!cfg || !key) return { ok: false, error: "unavailable" };
  const id = String(pageId || "");
  if (!PAGE_ID.test(id)) return { ok: false, error: "failed" };
  const token = await pickToken(me, key);
  if (!token) return { ok: false, error: "expired" };
  let page = null;
  try {
    page = (await listPages(cfg, token)).find((p) => p.id === id) || null;
  } catch {
    return { ok: false, error: "failed" };
  }
  if (!page) return { ok: false, error: "failed" };
  const r = await connectPage(me.admin, cfg, { companyId: me.companyId, userId: me.user.id, page, key });
  if (!r.ok) return r;
  await writeAudit(me.admin, { companyId: me.companyId, actor: { id: me.user.id, email: me.user.email }, action: "meta.page_connect",
    entity: "meta_page", entityId: page.id, after: { page_name: page.name } });
  await catchUpPage(me.admin, cfg, { pageId: page.id, key });
  return { ok: true };
}

/** Close the list of pages to choose from (the person's token is forgotten). */
export async function metaCancelPick() {
  await clearPick();
  return { ok: true };
}

/** Disconnect a page: its leads stop coming in and its token is deleted. */
export async function metaDisconnect(pageId) {
  const me = await caller();
  if (!me) return { ok: false, error: "unauthorized" };
  if (!me.canManage) return { ok: false, error: "not_allowed" };
  const id = String(pageId || "");
  if (!PAGE_ID.test(id)) return { ok: false, error: "not_found" };
  // with the feature switched off the page is still deleted here; Meta is then not asked
  const r = await disconnectPage(me.admin, metaConfig(), { companyId: me.companyId, pageId: id, key: keyFromEnv() });
  if (r.ok) {
    await writeAudit(me.admin, { companyId: me.companyId, actor: { id: me.user.id, email: me.user.email }, action: "meta.page_disconnect",
      entity: "meta_page", entityId: id });
  }
  return r;
}
