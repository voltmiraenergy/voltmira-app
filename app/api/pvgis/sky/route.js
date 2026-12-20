// app/api/pvgis/sky/route.js: signed-in endpoint, lat/lon → the sunlight at the place month by month and its diffuse share
// (lib/pvgisSky.js, PVGIS MRcalc). The roof designer uses it to take the shade of what is drawn off the production: only the
// direct part of the light (lib/skyShare.js). Cached in pvgis_cache for 30 days, one row per place.
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "../../../../lib/supabase.js";
import { isRateLimited } from "../../../../lib/ratelimit.js";
import { pvgisDbCache } from "../../../../lib/pvgisCache.js";
import { getSky } from "../../../../lib/pvgisSky.js";

export async function GET(req) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  // one answer per place: a designer asks once per roof, so this is generous
  if (await isRateLimited(`pvgis-sky:${user.id}`, 60, 3_600_000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  const url = new URL(req.url);
  const lat = parseFloat(url.searchParams.get("lat"));
  const lon = parseFloat(url.searchParams.get("lon"));
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return NextResponse.json({ error: "need lat/lon" }, { status: 400 });
  try {
    const sky = await getSky(lat, lon, { cache: pvgisDbCache(supabaseAdmin()) });
    return NextResponse.json({ lat, lon, hh: sky.hh, kd: sky.kd, db: sky.db, years: sky.years, source: sky.source });
  } catch (e) {
    return NextResponse.json({ error: "pvgis_failed", detail: String(e?.message || e).slice(0, 120) }, { status: 502 });
  }
}
