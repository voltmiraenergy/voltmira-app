// app/api/quote-check/route.js — PUBLIC quote check behind the homepage.
// POST { country, address, lat?, lon?, angle?, aspect?, kw, price?, currency?, claimedKwh?, claimedSavings?, kwhYear?, bill?, stated? }
//
// What an installer's offer says, checked against the sun for that roof (PVGIS, through lib/estimateCore.js sunFor, the same call
// the free estimate makes) and against the tariff: lib/quoteCheck.js. The answer is codes and numbers, never prose, so the page
// words it in the visitor's language. No account, and nothing about the visitor or the offer is stored: the only thing written is
// the shared pvgis_cache, which holds the sun for a spot, never a person. Rate-limited by IP.
import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabase.js";
import { isRateLimited, clientIp } from "../../../lib/ratelimit.js";
import { sunFor, EstimateError } from "../../../lib/estimateCore.js";
import { parseQuoteInput, checkQuote } from "../../../lib/quoteCheck.js";
import { readJsonBody } from "../../../lib/readBody.js";

const J = (body, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(req) {
  const ip = clientIp(req);
  if (await isRateLimited(`quotecheck:${ip}`, 12, 60_000))
    return J({ error: "rate", message: "Too many requests, give it a minute." }, 429);

  // a form is a few hundred bytes: refuse anything that is not, without reading past the limit (lib/readBody.js)
  const got = await readJsonBody(req, 6000);
  if (!got.ok) return got.code === "too_large" ? J({ error: "too_large" }, 413) : J({ error: "bad_json" }, 400);
  const raw = got.value;

  const parsed = parseQuoteInput(raw);
  if (!parsed.ok) return J({ error: "invalid", fields: parsed.errors }, 400);
  const v = parsed.value;

  try {
    const s = await sunFor({ address: v.address, lat: v.lat, lon: v.lon, angle: v.angle, aspect: v.aspect, admin: supabaseAdmin() });
    const result = checkQuote({
      ...v,
      sun: {
        yieldPerKwp: s.yieldPerKwp, monthlyShape: s.monthlyShape, angle: s.ori.angle, aspect: s.ori.aspect,
        orientationGiven: s.ori.given, place: s.precision, variability: s.variability, losses: s.losses,
      },
    });
    return J({ ...result, location: s.g.display, lat: s.g.lat, lon: s.g.lon, precision: s.precision });
  } catch (e) {
    if (e instanceof EstimateError) return J({ error: e.code, message: e.message }, e.status);
    return J({ error: "upstream", message: "The sun-data service is busy, try again in a moment." }, 502);
  }
}
