// app/api/client-map/route.js — what the dashboard's client map (app/(app)/dashboard/map) asks for once it is open:
//   GET                        the day again, as the page opened with it (every minute, and after a recorded step)
//   GET ?roof=<project id>     the roof the installer drew, with the panels the offer sells, for the client that was opened
//   POST { keys: ["l:…"] }     where up to four addresses are, for the clients only their town is known of
// A route and not a server action: actions run one after the other, and a slow lookup would hold up the button pressed next.
// Auth: the session cookie; the rows are read under the workspace's own rules, and projectVisibility keeps them to the offers
// the person may see. Nothing is written but the shared cache of looked-up addresses.
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "../../../lib/supabase.js";
import { currentCompany } from "../../../lib/session.js";
import { projectVisibility } from "../../../lib/projectAccess.js";
import { isRateLimited } from "../../../lib/ratelimit.js";
import { pvgisDbCache } from "../../../lib/pvgisCache.js";
import { geoKey } from "../../../lib/roofSite.js";
import { lookedUp, siteFromAddress } from "../../../lib/roofSiteServer.js";
import { areaOf, leadKey, lookupText, placeOf, projectKey } from "../../../lib/clientMap.js";
import { roofDrawn } from "../../../lib/roofDrawn.js";
import { imageryLevel } from "../../../lib/satZoom.js";
import { mapDay } from "../../(app)/dashboard/map/clients.js";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const ID = new RegExp(`^${UUID}$`, "i"), KEY = new RegExp(`^[lp]:${UUID}$`, "i");
const AT_ONCE = 4;
const PAUSE_MS = 1100;   // the map service takes one question a second

const answer = (body, status = 200) => NextResponse.json(body, { status, headers: { "cache-control": "no-store" } });

async function whoAsks() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const co = await currentCompany();
  return { sb, user, co, sees: await projectVisibility(user, co) };
}

// which photograph a roof was drawn on, remembered while this server runs: finding out takes a few questions to the photo's host
const levels = new Map();
async function levelOf(lat, lon) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return 18;
  const k = lat.toFixed(4) + "," + lon.toFixed(4);
  if (!levels.has(k)) {
    if (levels.size > 500) levels.clear();
    levels.set(k, await imageryLevel(lat, lon));
  }
  return levels.get(k);
}

export async function GET(req) {
  const me = await whoAsks();
  if (!me) return answer({ error: "auth" }, 401);
  const id = new URL(req.url).searchParams.get("roof");
  if (id === null) return answer(await mapDay());
  if (!ID.test(id)) return answer({ error: "bad_request" }, 400);
  const { data: p } = await me.sb.from("projects").select("*").eq("id", id).maybeSingle();
  if (!p || !me.sees(p)) return answer({ error: "not_found" }, 404);
  let d = null;
  try { d = roofDrawn({ design: p.site_design, bom: p.bom, kw: p.kw }); } catch { /* a drawing that cannot be read: the pin stands in */ }
  if (!d) return answer({ roof: null });
  return answer({ roof: { sides: d.sides.map((s) => s.polygon), panels: d.panels.flat(), obstacles: d.obstacles, z: await levelOf(Number(p.lat), Number(p.lon)) } });
}

export async function POST(req) {
  const me = await whoAsks();
  if (!me) return answer({ error: "auth" }, 401);
  const body = await req.json().catch(() => null);
  const keys = [...new Set((Array.isArray(body?.keys) ? body.keys : []).filter((k) => typeof k === "string" && KEY.test(k)))].slice(0, AT_ONCE);
  if (!keys.length) return answer({ error: "bad_request" }, 400);
  if (await isRateLimited("cmap:" + me.user.id, 20, 60_000)) return answer({ error: "slow_down" }, 429);

  const ids = (kind) => keys.filter((k) => k[0] === kind).map((k) => k.slice(2));
  const read = async (table, list) => (list.length ? (await me.sb.from(table).select("*").in("id", list)).data || [] : []);
  const [leads, projects] = await Promise.all([read("leads", ids("l")), read("projects", ids("p"))]);
  const home = me.co?.default_market || "MD";
  const rows = [
    ...leads.map((l) => ({ key: leadKey(l.id), kind: "lead", row: { ...l, market: l.market || home } })),
    ...projects.filter(me.sees).map((p) => ({ key: projectKey(p.id), kind: "offer", row: p })),
  ].map((c) => ({ ...c, text: lookupText({ address: c.row.address, title: c.kind === "lead" ? "" : c.row.title, market: c.row.market }) })).filter((c) => c.text);

  const admin = supabaseAdmin(), cache = pvgisDbCache(admin);
  const known = await lookedUp(admin, rows.map((c) => c.text));
  const places = [];
  let asked = 0;
  for (const c of rows) {
    const k = geoKey(c.text);
    if (!known.has(k)) {
      if (asked++) await new Promise((done) => setTimeout(done, PAUSE_MS));
      const site = await siteFromAddress(c.text, { cache });
      if (site) known.set(k, [site.lat, site.lon]);
    }
    // the town it names still has the last word: an answer from another one is no place at all
    const place = known.has(k) ? placeOf(c, known) : null;
    if (place && (place.how === "street" || place.how === "pin")) places.push({ key: c.key, at: place.at, how: place.how, r: areaOf(place) });
  }
  return answer({ places });
}
