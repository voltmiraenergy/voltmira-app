// lib/assessRoute.js — what happens between a confirmed offer and its assessment, in the order that keeps it safe.
// app/api/offer-assess/route.js is a thin shell around handleOfferAssess(); everything that can be wrong lives here so it can be tested
// without a network or a server (the sun, the climate, the clipping curve and the rate limiter are passed in).
//
//   1. the rate limits and the size of the body, before anything is read;
//   2. the form: an offer, what the person said about their home, optional technical values (lib/assessOffer.js cleanInput);
//   3. the sun for the roof (an address to coordinates, then PVGIS, with the mounting the offer states), the same for the other roof
//      directions and tilts that are possible when the person did not give them (south, east-west, nearly flat), the recorded temperature
//      extremes when the panels or the inverter are known (in VoltMira's equipment register, or from a datasheet read with the offer) or
//      technical values were given, PVGIS's clipping curve when the offer states both sizes, and PVGIS's hourly year when a smart meter's
//      hours came with the check. Each is OPTIONAL: when one cannot be had the assessment is still returned, with what depends on it
//      incomplete or estimated another way, and a notice says why;
//   4. lib/assessOffer.js, which is deterministic and needs no AI, no database and no network.
//
// WHAT COMES IN is the offer the person confirmed and their answers, never the document or its text. NOTHING IS STORED: no row, no log
// line, no cache entry holds the offer or the address (the PVGIS answer is cached by rounded coordinates in this process's memory, which
// names no one). Errors are codes. The response is { ok, assessment, notices } or { error }, plus `attest` where My VoltMira can save in this
// environment (lib/my/attestRoutes.js: a signature over the inputs and the result, so a saved assessment is exactly this one; the assessment is untouched).
import { assessOffer, cleanInput } from "./assessOffer.js";
import { normalizeOffer } from "./offerModel.js";
import { systemOf } from "./assessCommon.js";
import { attestVerify } from "./my/attestRoutes.js";
import { buildManifest } from "./runManifest.js";
import { offerEquipment } from "./equipmentLines.js";
import { pvgisMounting } from "./offerModel.js";
import { readJsonBody } from "./readBody.js";
import { countLang } from "./funnelCount.js";

/** The tilts and directions tried when the roof's are not known: a usual pitched roof, a nearly flat one; south, and east and west halves. */
export const ORIENTATION_CASES = { tilt: 35, flatTilt: 10, eastWest: [-90, 90] };

/**
 * The roof cases to read PVGIS for, given what the person said. The first case is the one the sun was read for. Nothing is added when both
 * the tilt and the direction were given.
 * @returns {{ key:"given"|"south"|"east_west"|"flat", angle:number, aspects:number[] }[]}
 */
export function orientationCases({ angle, aspect, angleGiven, aspectGiven }) {
  if (angleGiven && aspectGiven) return [];
  const T = angleGiven ? angle : ORIENTATION_CASES.tilt;
  const own = aspectGiven ? { key: "given", aspects: [aspect] } : { key: "south", aspects: [0] };
  const out = [{ key: own.key, angle: T, aspects: own.aspects }];
  if (!aspectGiven) out.push({ key: "east_west", angle: T, aspects: ORIENTATION_CASES.eastWest });
  if (!angleGiven) out.push({ key: "flat", angle: ORIENTATION_CASES.flatTilt, aspects: own.aspects });
  return out;
}

/** [how many, per how many milliseconds] */
export const ASSESS_LIMITS = { perIpMinute: [8, 60_000], perIpDay: [80, 86_400_000], everyoneDay: [4000, 86_400_000] };
export const MAX_BODY_BYTES = 400 * 1024;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const bad = (error, status) => json({ error }, status);
const num = (v, lo, hi) => { const n = v === "" || v == null ? NaN : Number(v); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };

/**
 * @param {Request} req
 * @param {object} deps
 * @param {((lat:number, lon:number, o:{angle:number, aspect:number, mounting?:string}) => Promise<{yieldPerKwp:number, monthlyShape:number[]}>)|null} [deps.yieldFor]
 *   PVGIS's yield for another tilt and direction at the same place (engine/pvgis.js getSolarYield, cached), for the orientation range
 * @param {((lat:number, lon:number, o:object) => Promise<{perKwp:number[], year:number, db:string}>)|null} [deps.seriesFor]
 *   PVGIS's hourly year for 1 kWp (engine/pvgis.js getHourlyPerKwp), for a smart meter's hours
 * @param {NodeJS.ProcessEnv} [deps.env]
 * @param {string} [deps.ip]
 * @param {(key:string, max:number, windowMs:number) => Promise<boolean>} deps.limited  true when the key is over its limit
 * @param {(a:object) => Promise<object>} deps.sunFor   lib/estimateCore.js sunFor, with its own cache
 * @param {((lat:number, lon:number) => Promise<object>)|null} [deps.climateFor]
 * @param {((lat:number, lon:number, o:object) => Promise<object>)|null} [deps.clippingFor]
 * @param {string} [deps.today]
 * @param {((o:{lang:string}) => void)|null} [deps.onDone]  told once, only after a check succeeded, with the page language and
 *   nothing else (the route counts it, lib/funnelCount.js); it can never change the answer
 */
export async function handleOfferAssess(req, { env = process.env, ip = "unknown", limited, sunFor, climateFor = null, clippingFor = null, yieldFor = null, seriesFor = null, today = new Date().toISOString().slice(0, 10), now = () => new Date(), onDone = null }) {
  if (env.OFFER_ASSESS === "off") return bad("unavailable", 503);
  if (req.method !== "POST") return bad("method", 405);

  const { perIpMinute, perIpDay, everyoneDay } = ASSESS_LIMITS;
  if (await limited(`offerassess:min:${ip}`, ...perIpMinute) || await limited(`offerassess:day:${ip}`, ...perIpDay) || await limited("offerassess:everyone", ...everyoneDay)) return bad("rate", 429);

  // read only up to the limit, whether or not the request says its size (lib/readBody.js)
  const got = await readJsonBody(req, MAX_BODY_BYTES);
  if (!got.ok) return bad(got.code, got.code === "too_large" ? 413 : 400);
  const body = got.value;
  if (!body || typeof body !== "object" || !body.offer || typeof body.offer !== "object" || Array.isArray(body.offer)) return bad("bad_request", 400);

  const cleaned = cleanInput(body);
  const rawSite = body.site && typeof body.site === "object" ? body.site : {};
  const address = cleaned.site.address;
  const lat = num(rawSite.lat, -90, 90), lon = num(rawSite.lon, -180, 180);
  const notices = { sun: "none", climate: "none", clipping: "none", range: "none", hourly: "none" };
  const offerIn = normalizeOffer(body.offer);
  // how the panels are mounted, as PVGIS counts it: built into the roof is warmer than any other way (lib/offerModel.js pvgisMounting)
  const mounting = offerIn.mounting || "unknown";
  const place = pvgisMounting(mounting);
  const viaMounting = place === "building" ? { mounting: place } : {};

  // the sun for the roof: optional, and its failure is a notice, not an error
  let sun = null, coords = null;
  if (address || (lat != null && lon != null)) {
    try {
      const s = await sunFor({ address: address || "", lat, lon, angle: rawSite.angle ?? null, aspect: rawSite.aspect ?? null, ...viaMounting });
      const angleGiven = num(rawSite.angle, 0, 90) != null, aspectGiven = num(rawSite.aspect, -180, 180) != null;
      sun = {
        yieldPerKwp: s.yieldPerKwp, monthlyShape: s.monthlyShape, angle: s.ori.angle, aspect: s.ori.aspect, orientationGiven: !!s.ori.given, angleGiven, aspectGiven,
        mounting, pvgisMounting: place, place: s.g.display || null, precision: s.precision, api: "5.2", variability: s.variability || null, losses: s.losses || null,
      };
      coords = { lat: s.g.lat, lon: s.g.lon };
      notices.sun = "ok";
    } catch (e) {
      notices.sun = e && (e.code === "no_address" || e.code === "not_found") ? e.code : "upstream";
    }
  } else notices.sun = "no_address";

  // the roof directions and tilts that are possible when the person did not give them: PVGIS for each, at the same place and mounting
  const cases = sun ? orientationCases(sun) : [];
  if (cases.length && coords && yieldFor) {
    try {
      const read = async (angle, aspect) => (angle === sun.angle && aspect === sun.aspect ? sun.yieldPerKwp : (await yieldFor(coords.lat, coords.lon, { angle, aspect, ...viaMounting })).yieldPerKwp);
      const got = await Promise.all(cases.map(async (c) => {
        const ys = await Promise.all(c.aspects.map((a) => read(c.angle, a)));
        if (!ys.every((y) => Number.isFinite(y) && y > 0)) throw new Error("range");
        // an east-west roof has half its panels on each side
        return { ...c, yieldPerKwp: ys.reduce((x, y) => x + y, 0) / ys.length };
      }));
      sun.range = { cases: got };
      notices.range = "ok";
    } catch { notices.range = "unavailable"; }
  }

  // a smart meter's hours meet PVGIS's hours for the same roof: without them the measured hours are added up into months instead
  if (sun && coords && cleaned.use.hourly && seriesFor) {
    try {
      const h = await seriesFor(coords.lat, coords.lon, { angle: sun.angle, aspect: sun.aspect, ...viaMounting });
      if (h && Array.isArray(h.perKwp) && h.perKwp.length === 8760) { sun.pvHourlyPerKwp = h.perKwp; sun.hourlyYear = { year: h.year, db: h.db || "" }; notices.hourly = "ok"; }
      else notices.hourly = "unavailable";
    } catch { notices.hourly = "unavailable"; }
  }

  const anyTech = cleaned.tech && ["module", "inverter", "layout", "design"].some((k) => Object.keys(cleaned.tech[k] || {}).length > 0);
  // the string checks can run when the equipment is known: then the site's recorded temperatures stand in for a design temperature
  const knownKit = offerEquipment(offerIn).some((r) => r.entry && (r.kind === "module" || r.kind === "inverter")) || (offerIn.datasheets || []).some((sh) => sh.kind === "module" || sh.kind === "inverter");
  let climate = null;
  if ((anyTech || knownKit) && coords && climateFor) {
    try {
      const c = await climateFor(coords.lat, coords.lon);
      climate = c && c.tMinC != null ? { tMinC: c.tMinC, tMaxC: c.tMaxC ?? null, period: c.period || "", db: c.db || "" } : null;
      notices.climate = climate ? "ok" : "unavailable";
    } catch { notices.climate = "unavailable"; }
  }

  let clipping = null;
  if (sun && coords && clippingFor) {
    const sys = systemOf(normalizeOffer(body.offer));
    if (sys.dc.value && sys.ac.value) {
      try { clipping = await clippingFor(coords.lat, coords.lon, { angle: sun.angle, aspect: sun.aspect, ...viaMounting }); notices.clipping = clipping ? "ok" : "unavailable"; }
      catch { notices.clipping = "unavailable"; }
    }
  }

  // exactly what the engine is given, kept for the manifest and the signature (the offer with any corrections the person made)
  const inputs = { offer: normalizeOffer(body.offer), site: cleaned.site, use: cleaned.use, tech: cleaned.tech || null, assumptions: cleaned.assumptions };
  const result = assessOffer({ ...inputs, sun, climate, clipping, today });
  if (!result.ok) return bad("internal", 500);
  // what this check ran on (lib/runManifest.js): inside the assessment, so it is signed and saved with it
  const assessment = { ...result.assessment, manifest: buildManifest({ inputs, sun, climate, clipping, notices, today, now: now() }) };
  const attestation = attestVerify({ env, ...inputs, result: { assessment, notices } });
  if (onDone) { try { onDone({ lang: countLang(body.lang) }); } catch { /* a count never changes the answer */ } }
  return json({ ok: true, assessment, notices, ...(attestation ? { attest: attestation } : {}) });
}
