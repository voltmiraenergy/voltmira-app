// lib/offerReportRoute.js — POST /api/offer-report: the offer report as a PDF, made only from a result the check signed.
//
// Switched off unless REPORT_PDF=on (the paid report is not on sale: until the pilot opens, the switch is for the owner to make reports by hand
// and for development). The browser sends back the signed envelope it received from /api/offer-assess with the result beside it; the signature
// is checked (lib/my/attest.js), and the report is drawn from the signed assessment, offer and home answers only. Nothing is stored; errors are
// codes. GET says whether the report can be made here, so the page shows the button only where it works.
import { verifyAttestation, signingSecret } from "./my/attest.js";
import { renderReportHtml } from "./offerReport.js";
import { wordsFor } from "./verifyWords.js";
import { assessmentOf } from "./my/snapshots.js";
import { readJsonBody } from "./readBody.js";
import { REPORT_GATE } from "./renderGate.js";
import { countLang } from "./funnelCount.js";

export const REPORT_MAX_BODY = 900_000;
const DAY = 86_400_000;
/**
 * Per address a minute and a day, and every report made on the site in a day (the fresh check's and the saved check's together, key
 * `offerreport:everyone`): each report is a page drawn in Chromium, the most expensive thing these routes do.
 */
export const REPORT_LIMITS = { perIpMinute: [4, 60_000], perIpDay: [30, DAY], everyoneDay: [600, DAY] };
export const REPORT_EVERYONE_KEY = "offerreport:everyone";
const LANGS = ["ro", "ru", "en"];
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const reportEnabled = (env = process.env) => env.REPORT_PDF === "on" && !!signingSecret(env);
export const REPORT_LANGS = LANGS;

/**
 * The report's HTML for a Verify check the person saved (lib/my/snapshots.js): drawn from the row as it was saved, with the offer and the home
 * answers it was computed from, and the report says it was made from a saved check and when. Nothing is recomputed. Null for a row that is
 * not a saved Verify check.
 * @param {object} row  the analyses row, read as its owner
 */
export function savedReportHtml(row, { lang = "ro", today = new Date().toISOString().slice(0, 10) } = {}) {
  if (!row || row.kind !== "verify") return null;
  const { assessment, notices } = assessmentOf(row);
  if (!Array.isArray(assessment.records) || !assessment.records.length) return null;
  const inputs = row.inputs && typeof row.inputs === "object" ? row.inputs : {};
  const on = typeof row.created_at === "string" ? row.created_at.slice(0, 10) : assessment.asOf || null;
  const l = LANGS.includes(lang) ? lang : "ro";
  return renderReportHtml({ assessment, notices, offer: inputs.offer || null, site: inputs.site || null, id: String(row.attest_id || row.id || ""), lang: l, t: wordsFor(l), madeOn: today, saved: on ? { on } : null });
}

/** The PDF, drawn through the gate (lib/renderGate.js): { pdf } or { busy: true } or { failed: true }. */
export async function drawReport(html, render, gate = REPORT_GATE) {
  try { return { pdf: await gate.run(() => render(html)) }; } catch (e) { return e && e.code === "busy" ? { busy: true } : { failed: true }; }
}

export function handleReportStatus({ env = process.env } = {}) {
  return json(200, { enabled: reportEnabled(env) });
}

/**
 * @param {Request} req
 * @param {{ env?: object, ip?: string, limited: Function, render: (html: string) => Promise<Uint8Array>, gate?: object, today?: string, now?: number, onDone?: ((o:{lang:string}) => void)|null }} deps
 *   onDone is told once, only after a PDF was made, with the page language and nothing else (lib/funnelCount.js); it can never change the answer
 */
export async function handleOfferReport(req, { env = process.env, ip = "unknown", limited, render, gate = REPORT_GATE, today = new Date().toISOString().slice(0, 10), now = Date.now(), onDone = null }) {
  if (!reportEnabled(env)) return json(404, { error: "disabled" });
  const { perIpMinute, perIpDay, everyoneDay } = REPORT_LIMITS;
  if (await limited(`offerreport:min:${ip}`, ...perIpMinute) || await limited(`offerreport:day:${ip}`, ...perIpDay) || await limited(REPORT_EVERYONE_KEY, ...everyoneDay)) return json(429, { error: "rate" });
  const got = await readJsonBody(req, REPORT_MAX_BODY);
  if (!got.ok) return json(got.code === "too_large" ? 413 : 400, { error: got.code });
  const body = got.value;
  const result = body && body.result;
  const v = verifyAttestation({ attest: body && body.attest, result }, { secret: signingSecret(env), now });
  if (!v.ok) return json(v.reason === "expired" ? 410 : 400, { error: v.reason === "expired" ? "expired" : "bad_attestation" });
  if (v.kind !== "verify" || !result || !result.assessment || !Array.isArray(result.assessment.records)) return json(400, { error: "bad_attestation" });
  const lang = LANGS.includes(body.lang) ? body.lang : "ro";
  const html = renderReportHtml({ assessment: result.assessment, notices: result.notices || {}, offer: v.inputs.offer || null, site: v.inputs.site || null, id: v.id, lang, t: wordsFor(lang), madeOn: today });
  const drawn = await drawReport(html, render, gate);
  if (drawn.busy) return new Response(JSON.stringify({ error: "busy" }), { status: 503, headers: { "content-type": "application/json", "cache-control": "no-store", "retry-after": "30" } });
  if (!drawn.pdf) return json(500, { error: "pdf_failed" });
  const pdf = drawn.pdf;
  if (onDone) { try { onDone({ lang: countLang(body.lang) }); } catch { /* a count never changes the answer */ } }
  return new Response(pdf, { status: 200, headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="voltmira-raport-${v.id.slice(0, 8)}.pdf"`, "cache-control": "no-store" } });
}
