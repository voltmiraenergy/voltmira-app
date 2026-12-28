// app/api/offer-story/route.js — GET ?id=<project id>: what happened to one offer, in words, asked for when it is opened on the
// Oferte page (app/(app)/projects/OfferPanel.jsx). The list itself never reads anybody's history: a hundred offers would be a
// hundred of them. Auth: the session cookie; the rows are read under the workspace's own rules, and projectVisibility keeps a
// salesperson to the offers they see. Nothing is written.
import { NextResponse } from "next/server";
import { supabaseServer } from "../../../lib/supabase.js";
import { currentCompany, currentUser } from "../../../lib/session.js";
import { projectVisibility } from "../../../lib/projectAccess.js";
import { offerEvents } from "../../../lib/offerStory.js";
import { storyOf } from "../../../lib/offers.js";
import { storyWords } from "../../../lib/offersText.js";
import { mdDayKey } from "../../../lib/tz.js";
import { normLang } from "../../../lib/i18n.js";

export const dynamic = "force-dynamic";

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = ["open", "pdf", "decline", "request"];
const answer = (body, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

export async function GET(req) {
  const user = await currentUser();
  if (!user) return answer({ error: "auth" }, 401);
  const id = new URL(req.url).searchParams.get("id") || "";
  if (!ID.test(id)) return answer({ error: "bad_request" }, 400);
  const sb = await supabaseServer(), co = await currentCompany();
  const [{ data: p }, canSee] = await Promise.all([sb.from("projects").select("*").eq("id", id).maybeSingle(), projectVisibility(user, co)]);
  if (!p || !canSee(p)) return answer({ error: "not_found" }, 404);

  const { data: o } = await sb.from("proposals").select("code, created_at, last_open, accepted_at").eq("project_id", id).order("created_at", { ascending: true }).limit(1).maybeSingle();
  const none = { data: [] };
  // a part that cannot be read (a table this database does not have yet) is left out; the offer's own dates stand in for it
  const [events, activity, versions] = await Promise.all([
    o ? sb.from("proposal_events").select("kind, meta, created_at").eq("code", o.code).in("kind", KINDS).order("created_at", { ascending: false }).limit(400) : none,
    sb.from("activity").select("key, params, actor_id, actor_name, created_at").eq("link", `/projects/${id}`).order("created_at", { ascending: false }).limit(200),
    o ? sb.from("proposal_versions").select("version, created_at").eq("code", o.code).order("version", { ascending: true }).limit(100) : none,
  ]);
  const st = o && { sentAt: o.created_at, lastOpen: o.last_open, acceptedAt: o.accepted_at };
  const rows = storyOf(offerEvents(p, st, { events: events.data || [], activity: activity.data || [], versions: versions.data || [], me: user.id }));
  return answer({ lines: storyWords(rows, { todayKey: mdDayKey(Date.now()), lang: normLang(co?.lang) }) });
}
