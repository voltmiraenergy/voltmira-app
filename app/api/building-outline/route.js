// app/api/building-outline/route.js: signed-in endpoint, a house's pin → the buildings within 40 m of it from OpenStreetMap
// (Overpass), each with its outline tidied and the roof shape it most likely has (lib/buildingOutline.js). The roof
// designer shows them on the map and splits the one picked into a roof. Only the coordinates go to Overpass. Cached in
// pvgis_cache for 30 days, one row per place (a pin moved by less than ~10 m asks nothing new).
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "../../../lib/supabase.js";
import { isRateLimited } from "../../../lib/ratelimit.js";
import { pvgisDbCache } from "../../../lib/pvgisCache.js";
import { overpassAsk } from "../../../lib/overpass.js";
import { buildingsQuery, parseBuildings, roofGuess, OUTLINE_RADIUS_M } from "../../../lib/buildingOutline.js";

export async function GET(req) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // one look-up per roof designed; Overpass asks for light use
  if (await isRateLimited(`bld:${user.id}`, 30, 3_600_000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  const url = new URL(req.url);
  const lat = parseFloat(url.searchParams.get("lat"));
  const lon = parseFloat(url.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return NextResponse.json({ error: "need lat/lon" }, { status: 400 });
  const at = { lat: Math.round(lat * 1e4) / 1e4, lon: Math.round(lon * 1e4) / 1e4 };
  const cache = pvgisDbCache(supabaseAdmin());
  const key = `osm-bld|${at.lat.toFixed(4)},${at.lon.toFixed(4)}`;
  let list = await cache.get(key);
  let source = "cache";
  if (!Array.isArray(list)) {
    try {
      // a designer waits for this: no queueing for a busy slot, the mirrors instead
      list = await overpassAsk(buildingsQuery(at.lat, at.lon, OUTLINE_RADIUS_M), (json) => parseBuildings(json, at), { mainMs: 10000, mirrorMs: 8000, maxWaitS: 0 });
    } catch (e) {
      return NextResponse.json({ error: "overpass_failed", detail: String(e?.message || e).slice(0, 80) }, { status: 502 });
    }
    source = "osm";
    await cache.set(key, list);
  }
  const buildings = list.map((b) => {
    const g = roofGuess(b);
    return { id: b.id, ring: b.ring, tidy: g.ring, kind: g.kind, ridge: g.ridge, corners: g.corners, areaM2: b.areaM2, inside: b.inside, distM: b.distM, use: b.use };
  });
  return NextResponse.json({ buildings, source });
}
