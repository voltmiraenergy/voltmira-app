// lib/offerRoute.js — what happens between the text a person approved and its reading, in the order that keeps it safe and cheap.
// app/api/offer-read/route.js is a thin shell around handleOfferRead(); everything that can be wrong lives here so it can be tested
// without a network, a model or a server (the client and the rate limiter are passed in).
//
//   1. switched off unless OFFER_READ=on, there is an ANTHROPIC_API_KEY, and (in production) a limiter shared across servers that is
//      not the live database exists (lib/consumerLimit.js). OFFER_READ=mock is a development-only preview with an invented offer;
//   2. the rate limits, before anything is read: a few a minute and a few a day per address, and a daily ceiling for everyone;
//   3. the size and the form: consent is explicit (the text goes to Anthropic to be read, and the person agreed after seeing it), at most
//      12 pages and 84,000 characters, control characters removed;
//   4. lib/offerReader.js asks the model and checks the answer.
//
// WHAT COMES IN is the TEXT of the pages the person chose to send, already masked as far as the browser could and edited by them: not
// the file. NOTHING IS STORED: the text lives in this request's memory and is dropped with it, and neither the text nor what was read
// from it is written to a database, a log or a cache. Errors are codes. The response is { ok, offer, flags } or { error }.
import { readOffer } from "./offerReader.js";
import { mockOffer } from "./offerMock.js";
import { consumerAiAllowed } from "./consumerLimit.js";
import { DOC_LIMITS, cleanText } from "./docLimits.js";
import { READER_STATUS } from "./readerStatus.js";

/** [how many, per how many milliseconds] */
export const OFFER_LIMITS = { perIpMinute: [5, 60_000], perIpDay: [15, 86_400_000], everyoneDay: [200, 86_400_000] };
export const MAX_BODY_BYTES = 300 * 1024;

/** OFFER_READ=mock: a preview for a development machine without a key (lib/offerMock.js). Never in production. */
export const offerReadMock = (env = process.env) => env.OFFER_READ === "mock" && env.NODE_ENV !== "production";
export const offerReadEnabled = (env = process.env) => offerReadMock(env) || (env.OFFER_READ === "on" && !!env.ANTHROPIC_API_KEY && consumerAiAllowed(env));

const STATUS = { not_offer: 422, declined: 422, unreadable: 502, failed: 502, auth: 503, rate: 429, too_large: 413 };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const bad = (error, status) => json({ error }, status);

/**
 * @param {Request} req
 * @param {object} deps
 * @param {NodeJS.ProcessEnv} [deps.env]
 * @param {string} [deps.ip]
 * @param {(key:string, max:number, windowMs:number) => Promise<boolean>} deps.limited  true when the key is over its limit
 * @param {{ messages: { create: Function } }|null} deps.client  an Anthropic client (needed only when the feature is on)
 */
export async function handleOfferRead(req, { env = process.env, ip = "unknown", limited, client }) {
  // what the page asks first, to know whether to offer reading at all
  if (req.method === "GET") {
    return json({ enabled: offerReadEnabled(env), maxPages: DOC_LIMITS.pagesSent, maxChars: DOC_LIMITS.charsSent, maxPageChars: DOC_LIMITS.charsPerPage, validated: READER_STATUS.validated, mock: offerReadMock(env) });
  }
  if (!offerReadEnabled(env) || (!client && !offerReadMock(env))) return bad("unavailable", 503);

  const { perIpMinute, perIpDay, everyoneDay } = OFFER_LIMITS;
  if (await limited(`offerread:min:${ip}`, ...perIpMinute) || await limited(`offerread:day:${ip}`, ...perIpDay) || await limited("offerread:everyone", ...everyoneDay)) return bad("rate", 429);

  const declared = Number(req.headers.get("content-length"));
  if (declared > MAX_BODY_BYTES) return bad("too_large", 413);
  let text;
  try { text = await req.text(); } catch { return bad("bad_request", 400); }
  if (text.length > MAX_BODY_BYTES) return bad("too_large", 413);
  let body;
  try { body = JSON.parse(text); } catch { return bad("bad_request", 400); }
  if (!body || typeof body !== "object") return bad("bad_request", 400);
  if (body.consent !== true) return bad("consent_required", 400);

  const origin = ["pdf", "xlsx", "csv"].includes(body.source) ? body.source : null;
  const lang = ["ro", "ru", "en"].includes(body.lang) ? body.lang : "en";
  if (!origin || !Array.isArray(body.pages) || !body.pages.length) return bad("bad_request", 400);
  if (body.pages.length > DOC_LIMITS.pagesSent) return bad("too_large", 413);
  const pages = [];
  let total = 0;
  for (const p of body.pages) {
    if (!p || !Number.isInteger(p.n) || p.n < 1 || p.n > 999 || typeof p.text !== "string") return bad("bad_request", 400);
    const t = cleanText(p.text, DOC_LIMITS.charsPerPage);
    total += t.length;
    pages.push({ n: p.n, label: cleanText(String(p.label || ""), 60), text: t });
  }
  if (total > DOC_LIMITS.charsSent) return bad("too_large", 413);
  if (total < 20) return bad("bad_request", 400);

  // the preview: the request was checked like a real one, but the answer is an invented offer, not read from what was sent
  if (offerReadMock(env)) {
    const m = mockOffer(cleanText(String(body.fileName || ""), 160) || undefined, origin);
    return json({ ok: true, mock: true, offer: m.offer, flags: m.flags });
  }

  const r = await readOffer(client, { pages, origin, lang, fileName: cleanText(String(body.fileName || ""), 160) });
  if (!r.ok) return bad(r.code, STATUS[r.code] || 502);
  return json({ ok: true, offer: r.offer, flags: r.flags });
}
