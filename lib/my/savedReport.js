// lib/my/savedReport.js: GET /api/my/analyses/[id]/report, the offer report (PDF) of a Verify check the person saved.
//
// The same report as /api/offer-report, drawn from the saved row instead of a freshly signed result: the row was stored from a signed result
// (lib/my/api.js saveAnalysis checks the signature) and is read AS the person (row level security), so someone else's id, an id that does not
// exist and a saved Discover estimate are all "not found". Nothing is recomputed and nothing is stored. Switched off unless the report is
// (REPORT_PDF=on with a signing secret, lib/offerReportRoute.js): then the route answers 404 like a route that does not exist. It stays free.
//
// Counted three ways: per person an hour, every report on the site in a day (shared with /api/offer-report), and at most a few drawn at once
// on one server (lib/renderGate.js). The page links here with a plain link, so when the report cannot be made and the browser came by that link
// (Sec-Fetch-Mode: navigate) the answer is a redirect back to the saved check with ?report=<code>, which the page words; a script still gets JSON.
import { withUser } from "./api.js";
import { json } from "./http.js";
import { cleanId } from "./paths.js";
import { reportEnabled, savedReportHtml, drawReport, REPORT_LANGS, REPORT_LIMITS, REPORT_EVERYONE_KEY } from "../offerReportRoute.js";
import { REPORT_GATE } from "../renderGate.js";
import * as repo from "./repo.js";

const HOUR = 3_600_000;
export const SAVED_REPORT_LIMIT = { key: "report", max: 20, windowMs: HOUR };
/** The codes the saved check's page words after a redirect (lib/my/copy.js ad_report_er_*). */
export const REPORT_PAGE_CODES = ["rate", "busy", "failed", "missing"];
const pageCode = (status) => status === 429 ? "rate" : status === 503 ? "busy" : status === 404 ? "missing" : "failed";

/**
 * @param {Request} req
 * @param {{ env?: object, limited?: Function, createSession?: Function, render: (html: string) => Promise<Uint8Array>, gate?: object, today?: string }} deps
 * @param {string} rawId  the analysis id from the URL
 */
export async function savedReportApi(req, deps, rawId) {
  const { env = process.env, render, gate = REPORT_GATE, limited = async () => false, today = new Date().toISOString().slice(0, 10) } = deps;
  if (!reportEnabled(env)) return json(404, { error: "disabled" }, { env });
  let lang = "ro";
  try { const l = new URL(req.url).searchParams.get("lang"); if (REPORT_LANGS.includes(l)) lang = l; } catch { /* the default */ }
  const res = await withUser(req, deps, async ({ db }) => {
    const id = cleanId(rawId);
    if (!id) return { status: 404, body: { error: "not_found" } };
    const got = await repo.getAnalysis(db, id);
    if (!got.ok) return { status: got.error === "not_found" ? 404 : 500, body: { error: got.error === "not_found" ? "not_found" : "internal" } };
    const html = savedReportHtml(got.row, { lang, today });
    if (!html) return { status: 404, body: { error: "not_found" } };
    if (await limited(REPORT_EVERYONE_KEY, ...REPORT_LIMITS.everyoneDay)) return { status: 429, body: { error: "rate" } };
    const drawn = await drawReport(html, render, gate);
    if (drawn.busy) return { status: 503, body: { error: "busy" } };
    if (!drawn.pdf) return { status: 500, body: { error: "pdf_failed" } };
    return { status: 200, file: { bytes: drawn.pdf, type: "application/pdf", name: `voltmira-raport-${String(got.row.attest_id || id).slice(0, 8)}.pdf` } };
  }, { mutate: false, limit: SAVED_REPORT_LIMIT });
  if (res.status === 200 || req.headers.get("sec-fetch-mode") !== "navigate") {
    if (res.status === 503) res.headers.set("retry-after", "30");
    return res;
  }
  // the link was followed: back to the saved check (or the list, for an id that is not one), which says what happened
  const id = cleanId(rawId);
  const to = new URL(id ? `/my/analyses/${id}` : "/my/analyses", req.url);
  if (id && res.status !== 401) to.searchParams.set("report", pageCode(res.status));
  const back = new Response(null, { status: 303, headers: { location: to.pathname + to.search, "cache-control": "no-store" } });
  for (const c of res.headers.getSetCookie ? res.headers.getSetCookie() : []) back.headers.append("set-cookie", c);
  return back;
}
