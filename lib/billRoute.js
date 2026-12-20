// lib/billRoute.js — what happens between an uploaded bill and its reading, in the order that keeps it safe and cheap.
// app/api/bill-read/route.js is a thin shell around handleBillRead(); everything that can be wrong lives here so it can be tested
// without a network, a model or a server (the client, the rate limiter and the PDF reader are passed in).
//
//   1. switched off unless BILL_READ=on and there is an ANTHROPIC_API_KEY (its own switch: not the installer app's AI flag), and in
//      production a limiter shared across servers that is not the live database exists (lib/consumerLimit.js);
//      BILL_READ=mock is a development-only preview with invented bills and no model (it is ignored in production);
//   2. the rate limits, before anything is read: a few a minute and a few a day per address, and a daily ceiling for everyone,
//      so a script cannot run up the model's bill;
//   3. the size, then the form: consent is required (the file is sent to Anthropic to be read, and the person agreed), and a
//      file is a PDF or a picture by its first bytes, not by what it is called (lib/uploadCheck.js);
//   4. a PDF is read for its text on the server, in memory (a scan has none and is refused with a plain message: photograph or
//      screenshot the bill instead); a picture is sent as it is;
//   5. lib/billReader.js asks the model and checks the answer.
//
// NOTHING IS STORED: the file lives in this request's memory and is dropped with it, and neither the file, its text, nor what was
// read from it is written to a database, a log or a cache. Errors are codes. The response is { ok, bill } or { error }.
import { checkUpload, MAX_FILE_BYTES, MAX_FILES, MAX_PDF_PAGES } from "./uploadCheck.js";
import { readBill } from "./billReader.js";
import { hasTextLayer } from "./studyPages.js";
import { MOCK_BILLS } from "./billMock.js";
import { consumerAiAllowed } from "./consumerLimit.js";
import { readFormBody } from "./readBody.js";

/** A picture goes to the model as it is; the browser has already shrunk it, and the model takes at most 5 MB of image. */
export const MAX_IMAGE_BYTES = 3.5 * 1024 * 1024;
/** [how many, per how many milliseconds] */
export const BILL_LIMITS = { perIpMinute: [6, 60_000], perIpDay: [20, 86_400_000], everyoneDay: [300, 86_400_000] };

/** BILL_READ=mock: a preview for a development machine without a key (lib/billMock.js). Never in production: NODE_ENV=production switches it off. */
export const billReadMock = (env = process.env) => env.BILL_READ === "mock" && env.NODE_ENV !== "production";
export const billReadEnabled = (env = process.env) => billReadMock(env) || (env.BILL_READ === "on" && !!env.ANTHROPIC_API_KEY && consumerAiAllowed(env));
let mockNext = 0;

const STATUS = { not_bill: 422, declined: 422, unreadable: 502, failed: 502, auth: 503, rate: 429, too_large: 413 };
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const bad = (error, status) => json({ error }, status);

/** The text of each page of a PDF, read in memory with unpdf. */
export async function extractPdfPages(bytes) {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  return Array.isArray(text) ? text : [String(text || "")];
}

/**
 * @param {Request} req
 * @param {object} deps
 * @param {NodeJS.ProcessEnv} [deps.env]
 * @param {string} [deps.ip]
 * @param {(key:string, max:number, windowMs:number) => Promise<boolean>} deps.limited  true when the key is over its limit
 * @param {{ messages: { create: Function } }|null} deps.client  an Anthropic client (needed only when the feature is on)
 * @param {(bytes:Uint8Array) => Promise<string[]>} [deps.extractPages]
 */
export async function handleBillRead(req, { env = process.env, ip = "unknown", limited, client, extractPages = extractPdfPages }) {
  // what the page asks first, to know whether to show the upload at all
  if (req.method === "GET") return json({ enabled: billReadEnabled(env), maxBytes: MAX_FILE_BYTES, maxFiles: MAX_FILES });
  if (!billReadEnabled(env) || (!client && !billReadMock(env))) return bad("unavailable", 503);

  const { perIpMinute, perIpDay, everyoneDay } = BILL_LIMITS;
  if (await limited(`billread:min:${ip}`, ...perIpMinute) || await limited(`billread:day:${ip}`, ...perIpDay) || await limited("billread:everyone", ...everyoneDay)) return bad("rate", 429);

  // the file and the form around it, read only up to the limit whether or not the request says its size (lib/readBody.js)
  const got = await readFormBody(req, MAX_FILE_BYTES + 256 * 1024);
  if (!got.ok) return bad(got.code, got.code === "too_large" ? 413 : 400);
  const form = got.form;
  if (form.get("consent") !== "yes") return bad("consent_required", 400);
  const file = form.get("file");
  if (!file || typeof file === "string" || typeof file.arrayBuffer !== "function") return bad("bad_request", 400);
  if (file.size > MAX_FILE_BYTES) return bad("too_large", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  const up = checkUpload({ bytes, size: bytes.length });
  if (!up.ok) return bad(up.code, up.code === "too_large" ? 413 : up.code === "bad_type" ? 415 : 400);

  // the preview: the upload was checked like a real one, but the answer is one of two invented bills, not read from the file
  if (billReadMock(env)) return json({ ok: true, mock: true, bill: MOCK_BILLS[mockNext++ % MOCK_BILLS.length] });

  let r;
  if (up.kind === "pdf") {
    let texts;
    try { texts = await extractPages(bytes); } catch { return bad("unreadable_pdf", 422); }
    if (texts.length > MAX_PDF_PAGES) return bad("too_many_pages", 413);
    if (!hasTextLayer(texts)) return bad("scan_pdf", 422);
    r = await readBill(client, { pages: texts.map((text, i) => ({ n: i + 1, text })) });
  } else {
    if (bytes.length > MAX_IMAGE_BYTES) return bad("too_large", 413);
    r = await readBill(client, { image: { mime: up.mime, data: Buffer.from(bytes).toString("base64") } });
  }
  if (!r.ok) return bad(r.code, STATUS[r.code] || 502);
  return json({ ok: true, bill: r.bill });
}
