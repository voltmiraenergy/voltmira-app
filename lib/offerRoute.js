// lib/offerRoute.js — what happens between the text a person approved and its reading, in the order that keeps it safe and cheap.
// app/api/offer-read/route.js is a thin shell around handleOfferRead(); everything that can be wrong lives here so it can be tested
// without a network, a model or a server (the client and the rate limiter are passed in).
//
//   1. switched off unless OFFER_READ=on, there is an ANTHROPIC_API_KEY, and (in production) a limiter shared across servers that is
//      not the live database exists (lib/consumerLimit.js), AND (in production) the reader has passed its evaluation on real offers
//      (READER_STATUS.validated) or the owner has switched on a labelled pilot (OFFER_READ_PILOT=on). OFFER_READ=mock is a
//      development-only preview with an invented offer;
//   2. the rate limits, before anything is read: a few a minute and a few a day per address, and a daily ceiling for everyone;
//   3. the size and the form: consent is explicit (the text goes to Anthropic to be read, and the person agreed after seeing it), at most
//      12 pages and 84,000 characters, control characters removed;
//   4. lib/offerReader.js asks the model and checks the answer.
//
// WHAT COMES IN is the TEXT of the pages the person chose to send, already masked as far as the browser could and edited by them, or, for a
// scan or a photo, the IMAGES of the pages after the person blacked out what they chose (the browser re-drew them, so no camera metadata is
// left): never the file. One request reads one document of the check, as an offer or as a datasheet (`role`). NOTHING IS STORED: what was
// sent lives in this request's memory and is dropped with it, and neither it nor what was read from it is written to a database, a log or a
// cache. Errors are codes. The response is { ok, offer, flags } (an offer), { ok, sheets, flags, reader } (a datasheet) or { error }.
import { readOffer } from "./offerReader.js";
import { readDatasheet } from "./datasheetReader.js";
import { mockOffer } from "./offerMock.js";
import { mockDatasheet } from "./datasheetMock.js";
import { consumerAiAllowed } from "./consumerLimit.js";
import { DOC_LIMITS, IMAGE_LIMITS, cleanText } from "./docLimits.js";
import { READER_STATUS } from "./readerStatus.js";
import { sniffKind } from "./uploadCheck.js";
import { docId, MAX_DOCS } from "./offerModel.js";
import { readJsonBody } from "./readBody.js";
import { countLang } from "./funnelCount.js";

/** [how many, per how many milliseconds] */
export const OFFER_LIMITS = { perIpMinute: [5, 60_000], perIpDay: [15, 86_400_000], everyoneDay: [200, 86_400_000] };
/** Datasheets have their own counters: adding one to a check does not use up the readings of offers. */
export const SHEET_LIMITS = { perIpMinute: [8, 60_000], perIpDay: [30, 86_400_000], everyoneDay: [400, 86_400_000] };
export const MAX_BODY_BYTES = 300 * 1024;
/** Page images: their limits are shared with the browser, which keeps a document within them before it sends anything (lib/docLimits.js). */
export { IMAGE_LIMITS };
const MEDIA = ["image/jpeg", "image/png", "image/webp"];
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

/** OFFER_READ=mock: a preview for a development machine without a key (lib/offerMock.js). Never in production. */
export const offerReadMock = (env = process.env) => env.OFFER_READ === "mock" && env.NODE_ENV !== "production";
/**
 * The release gate for reading (G1 in docs/verify/10-of-10-product-audit.md, docs/verify/reader-evaluation.md). In production the reader
 * runs only when its evaluation on real, anonymised offers has passed (READER_STATUS.validated, which a test ties to the generated report),
 * or when the owner switches on a pilot with OFFER_READ_PILOT=on. A pilot never makes the reader "validated": the review screen keeps saying
 * that automatic reading has not been tested on real offers, and every value still waits for the person's confirmation. Outside production
 * OFFER_READ alone decides, so the reader can be developed and measured.
 */
export const offerReadGate = (env = process.env, status = READER_STATUS) => env.NODE_ENV !== "production" || status.validated === true || env.OFFER_READ_PILOT === "on";
/** True when production reads offers only because of the pilot switch (the gate has not passed). */
export const offerReadPilot = (env = process.env, status = READER_STATUS) => env.NODE_ENV === "production" && status.validated !== true && env.OFFER_READ_PILOT === "on";
export const offerReadEnabled = (env = process.env, status = READER_STATUS) => offerReadMock(env) || (env.OFFER_READ === "on" && !!env.ANTHROPIC_API_KEY && consumerAiAllowed(env) && offerReadGate(env, status));

const STATUS = { not_offer: 422, not_datasheet: 422, declined: 422, unreadable: 502, failed: 502, auth: 503, rate: 429, too_large: 413 };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const bad = (error, status) => json({ error }, status);

/** The first bytes of a base64 string, decoded (enough to tell what the image is). */
function headBytes(b64) {
  let s;
  try { s = atob(b64.slice(0, 24)); } catch { return null; }
  const u = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
  return u;
}

/**
 * The page images of a request, checked: each a JPEG, PNG or WebP by its first bytes (not by what it says it is), within the size limits.
 * @returns {{ ok: true, images: {n:number, media:string, data:string}[] } | { ok: false, error: string, status: number }}
 */
export function checkImages(list) {
  if (!Array.isArray(list) || !list.length) return { ok: false, error: "bad_request", status: 400 };
  if (list.length > DOC_LIMITS.pagesSent) return { ok: false, error: "too_large", status: 413 };
  const images = [];
  let total = 0;
  for (const p of list) {
    if (!p || !Number.isInteger(p.n) || p.n < 1 || p.n > 999 || !MEDIA.includes(p.media) || typeof p.data !== "string" || !BASE64.test(p.data)) return { ok: false, error: "bad_request", status: 400 };
    if (p.data.length > IMAGE_LIMITS.pageChars) return { ok: false, error: "too_large", status: 413 };
    total += p.data.length;
    const k = sniffKind(headBytes(p.data));
    if (!k || k.kind !== "image" || k.mime !== p.media) return { ok: false, error: "bad_request", status: 400 };
    images.push({ n: p.n, media: p.media, data: p.data });
  }
  if (total > IMAGE_LIMITS.totalChars) return { ok: false, error: "too_large", status: 413 };
  return { ok: true, images };
}

/**
 * @param {Request} req
 * @param {object} deps
 * @param {NodeJS.ProcessEnv} [deps.env]
 * @param {string} [deps.ip]
 * @param {(key:string, max:number, windowMs:number) => Promise<boolean>} deps.limited  true when the key is over its limit
 * @param {{ messages: { create: Function } }|null} deps.client  an Anthropic client (needed only when the feature is on)
 * @param {((o:{ok:boolean, lang:string}) => void)|null} [deps.onRead]  told once per real offer reading (not the preview, not a
 *   datasheet), whether it worked, with the page language and nothing else (lib/funnelCount.js); it can never change the answer
 */
export async function handleOfferRead(req, { env = process.env, ip = "unknown", limited, client, onRead = null }) {
  // what the page asks first, to know whether to offer reading at all
  if (req.method === "GET") {
    return json({ enabled: offerReadEnabled(env), maxPages: DOC_LIMITS.pagesSent, maxChars: DOC_LIMITS.charsSent, maxPageChars: DOC_LIMITS.charsPerPage, maxDocs: MAX_DOCS, images: true, imageChars: IMAGE_LIMITS.totalChars, validated: READER_STATUS.validated, pilot: offerReadEnabled(env) && offerReadPilot(env), mock: offerReadMock(env) });
  }
  if (!offerReadEnabled(env) || (!client && !offerReadMock(env))) return bad("unavailable", 503);

  // the role is in the address (?role=datasheet), so the rate limits are counted before anything of the body is read
  let role = "offer";
  try { if (new URL(req.url).searchParams.get("role") === "datasheet") role = "datasheet"; } catch { /* a request without a full URL reads an offer */ }
  const L = role === "datasheet" ? SHEET_LIMITS : OFFER_LIMITS, key = role === "datasheet" ? "sheetread" : "offerread";
  if (await limited(`${key}:min:${ip}`, ...L.perIpMinute) || await limited(`${key}:day:${ip}`, ...L.perIpDay) || await limited(`${key}:everyone`, ...L.everyoneDay)) return bad("rate", 429);

  // read only up to the larger limit (pictures), whether or not the request says its size (lib/readBody.js); text must fit the smaller one
  const got = await readJsonBody(req, IMAGE_LIMITS.bodyBytes);
  if (!got.ok) return bad(got.code, got.code === "too_large" ? 413 : 400);
  const body = got.value;
  if (!body || typeof body !== "object") return bad("bad_request", 400);

  const asImages = Array.isArray(body.images);
  if (!asImages && got.size > MAX_BODY_BYTES) return bad("too_large", 413);
  if (body.consent !== true) return bad("consent_required", 400);

  const lang = ["ro", "ru", "en"].includes(body.lang) ? body.lang : "en";
  const doc = docId(body.doc);
  const fileName = cleanText(String(body.fileName || ""), 160);
  let origin, pages = null, images = null;
  if (asImages) {
    origin = ["scan", "photo"].includes(body.source) ? body.source : null;
    if (!origin) return bad("bad_request", 400);
    const c = checkImages(body.images);
    if (!c.ok) return bad(c.error, c.status);
    images = c.images;
  } else {
    origin = ["pdf", "xlsx", "csv"].includes(body.source) ? body.source : null;
    if (!origin || !Array.isArray(body.pages) || !body.pages.length) return bad("bad_request", 400);
    if (body.pages.length > DOC_LIMITS.pagesSent) return bad("too_large", 413);
    pages = [];
    let total = 0;
    for (const p of body.pages) {
      if (!p || !Number.isInteger(p.n) || p.n < 1 || p.n > 999 || typeof p.text !== "string") return bad("bad_request", 400);
      const t = cleanText(p.text, DOC_LIMITS.charsPerPage);
      total += t.length;
      pages.push({ n: p.n, label: cleanText(String(p.label || ""), 60), text: t });
    }
    if (total > DOC_LIMITS.charsSent) return bad("too_large", 413);
    if (total < 20) return bad("bad_request", 400);
  }

  // the preview: the request was checked like a real one, but the answer is invented, not read from what was sent
  if (offerReadMock(env)) {
    if (role === "datasheet") {
      const m = mockDatasheet({ doc, scan: asImages });
      return json({ ok: true, mock: true, sheets: m.sheets, flags: m.flags, reader: m.reader });
    }
    const variant = Number.isInteger(body.variant) && body.variant >= 0 && body.variant <= 5 ? body.variant : 0;
    const m = mockOffer(fileName || undefined, asImages ? "scan" : origin, { doc, variant, scan: asImages });
    return json({ ok: true, mock: true, offer: m.offer, flags: m.flags });
  }

  if (role === "datasheet") {
    const models = (Array.isArray(body.models) ? body.models : []).slice(0, 12).map((m) => cleanText(String(m || ""), 60));
    const r = await readDatasheet(client, { pages, images, models, doc });
    if (!r.ok) return bad(r.code, STATUS[r.code] || 502);
    return json({ ok: true, sheets: r.sheets, flags: r.flags, reader: r.reader });
  }
  const r = await readOffer(client, { pages, images, origin, lang, fileName, doc });
  if (onRead) { try { onRead({ ok: !!r.ok, lang: countLang(body.lang) }); } catch { /* a count never changes the answer */ } }
  if (!r.ok) return bad(r.code, STATUS[r.code] || 502);
  return json({ ok: true, offer: r.offer, flags: r.flags });
}
