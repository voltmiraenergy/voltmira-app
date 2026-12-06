// lib/offerReportRoute.js — POST /api/offer-report: the offer report as a PDF, made only from a result the check signed.
//
// Switched off unless REPORT_PDF=on (the paid report is not on sale: until the pilot opens, the switch is for the owner to make reports by hand
// and for development). The browser sends back the signed envelope it received from /api/offer-assess with the result beside it; the signature
// is checked (lib/my/attest.js), and the report is drawn from the signed assessment, offer and home answers only. Nothing is stored; errors are
// codes. GET says whether the report can be made here, so the page shows the button only where it works.
import { verifyAttestation, signingSecret } from "./my/attest.js";
import { renderReportHtml } from "./offerReport.js";
import { wordsFor } from "./verifyWords.js";

export const REPORT_MAX_BODY = 900_000;
const LANGS = ["ro", "ru", "en"];
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export const reportEnabled = (env = process.env) => env.REPORT_PDF === "on" && !!signingSecret(env);

export function handleReportStatus({ env = process.env } = {}) {
  return json(200, { enabled: reportEnabled(env) });
}

/**
 * @param {Request} req
 * @param {{ env?: object, ip?: string, limited: Function, render: (html: string) => Promise<Uint8Array>, today?: string, now?: number }} deps
 */
export async function handleOfferReport(req, { env = process.env, ip = "unknown", limited, render, today = new Date().toISOString().slice(0, 10), now = Date.now() }) {
  if (!reportEnabled(env)) return json(404, { error: "disabled" });
  if (await limited(`offerreport:min:${ip}`, 4, 60_000) || await limited(`offerreport:day:${ip}`, 30, 86_400_000)) return json(429, { error: "rate" });
  const len = Number(req.headers.get("content-length") || 0);
  if (len > REPORT_MAX_BODY) return json(413, { error: "too_large" });
  let body;
  try { const text = await req.text(); if (text.length > REPORT_MAX_BODY) return json(413, { error: "too_large" }); body = JSON.parse(text); } catch { return json(400, { error: "bad_request" }); }
  const result = body && body.result;
  const v = verifyAttestation({ attest: body && body.attest, result }, { secret: signingSecret(env), now });
  if (!v.ok) return json(v.reason === "expired" ? 410 : 400, { error: v.reason === "expired" ? "expired" : "bad_attestation" });
  if (v.kind !== "verify" || !result || !result.assessment || !Array.isArray(result.assessment.records)) return json(400, { error: "bad_attestation" });
  const lang = LANGS.includes(body.lang) ? body.lang : "ro";
  const html = renderReportHtml({ assessment: result.assessment, notices: result.notices || {}, offer: v.inputs.offer || null, site: v.inputs.site || null, id: v.id, lang, t: wordsFor(lang), madeOn: today });
  let pdf;
  try { pdf = await render(html); } catch { return json(500, { error: "pdf_failed" }); }
  return new Response(pdf, { status: 200, headers: { "content-type": "application/pdf", "content-disposition": `attachment; filename="voltmira-raport-${v.id.slice(0, 8)}.pdf"`, "cache-control": "no-store" } });
}
