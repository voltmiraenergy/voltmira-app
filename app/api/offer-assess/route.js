// app/api/offer-assess/route.js — the independent assessment of an offer the person confirmed on /verify.
//
// A thin shell: lib/assessRoute.js holds the logic and its tests. No AI, no database. The address text goes to OpenStreetMap
// (Nominatim) to find the roof and the coordinates to PVGIS for the sun (and to NASA POWER for recorded temperatures when technical
// values were entered); nothing is stored, and the PVGIS answers are kept in this process's memory by rounded coordinates only.
// The visitor limits count in Upstash or in memory, never in the live database (lib/consumerLimit.js).
import { handleOfferAssess } from "../../../lib/assessRoute.js";
import { sunFor } from "../../../lib/estimateCore.js";
import { clientIp } from "../../../lib/ratelimit.js";
import { consumerLimited } from "../../../lib/consumerLimit.js";
import { memoryCache, getClippingCurve } from "@voltmira/engine/pvgis";
import { getSiteClimate } from "@voltmira/engine/siteClimate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

// one cache for the process: PVGIS answers by rounded coordinates, never the database
const cache = memoryCache();

export const POST = (req) => handleOfferAssess(req, {
  ip: clientIp(req),
  limited: consumerLimited,
  sunFor: (a) => sunFor({ ...a, cache }),
  climateFor: (lat, lon) => getSiteClimate(lat, lon, { timeoutMs: 15_000 }),
  clippingFor: async (lat, lon, o) => {
    // the hourly series is large, and a roof's curve does not change: keep it by rounded coordinates, tilt and direction
    const key = `clip:${lat.toFixed(2)}:${lon.toFixed(2)}:${o.angle}:${o.aspect}`;
    const hit = await cache.get(key);
    if (hit) return hit;
    const curve = await getClippingCurve(lat, lon, { ...o, timeoutMs: 12_000 });
    await cache.set(key, curve);
    return curve;
  },
});
