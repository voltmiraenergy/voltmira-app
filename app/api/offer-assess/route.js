// app/api/offer-assess/route.js — the independent assessment of an offer the person confirmed on /verify.
//
// A thin shell: lib/assessRoute.js holds the logic and its tests. No AI, no database. The address text goes to OpenStreetMap
// (Nominatim) to find the roof and the coordinates to PVGIS for the sun (and to NASA POWER for recorded temperatures when the equipment is
// known); nothing is stored, and the PVGIS answers are kept in this process's memory by rounded coordinates only. A smart meter's hours,
// when the person added a meter file, are used for this check and not kept.
// The visitor limits count in Upstash or in memory, never in the live database (lib/consumerLimit.js).
import { handleOfferAssess } from "../../../lib/assessRoute.js";
import { sunFor } from "../../../lib/estimateCore.js";
import { clientIp } from "../../../lib/ratelimit.js";
import { consumerLimited } from "../../../lib/consumerLimit.js";
import { memoryCache, getClippingCurve, getSolarYield, getHourlyPerKwp } from "@voltmira/engine/pvgis";
import { getSiteClimate } from "@voltmira/engine/siteClimate";
import { after } from "next/server";
import { countingOn, countStep } from "../../../lib/funnelCount.js";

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
    const key = `clip:${lat.toFixed(2)}:${lon.toFixed(2)}:${o.angle}:${o.aspect}${o.mounting === "building" ? ":building" : ""}`;
    const hit = await cache.get(key);
    if (hit) return hit;
    const curve = await getClippingCurve(lat, lon, { ...o, timeoutMs: 12_000 });
    await cache.set(key, curve);
    return curve;
  },
  // the other roof directions and tilts, when the person did not give them: the same cache, the same rounded coordinates
  yieldFor: (lat, lon, o) => getSolarYield(lat, lon, { ...o, cache, timeoutMs: 8_000 }),
  // PVGIS's hourly year, only when a smart meter's hours came with the check
  seriesFor: (lat, lon, o) => getHourlyPerKwp(lat, lon, { ...o, cache, timeoutMs: 15_000 }),
  // one more completed check in today's total, after the answer has gone; off until lib/funnelCount.js's three locks are open
  onDone: ({ lang }) => { if (countingOn()) after(() => countStep("check_done", lang)); },
});
