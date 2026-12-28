// lib/pdfRoutes.mjs — every route that launches headless Chromium
// (lib/renderProposalPdf.js). next.config.mjs bundles the Chromium binary into
// exactly these functions on Vercel; a route missing here deploys without the
// binary and answers {"error":"pdf_failed"} in production only. The test in
// lib/pdfRoutes.test.js fails if an importer of the renderer is not listed.
export const CHROMIUM_ROUTES = [
  "/api/proposal/[code]/pdf",
  "/api/proposal/[code]/email",
  // a loan application to a lender reached by email carries it as a PDF (lib/lenderAdapters.js)
  "/api/proposal/[code]/loan",
  "/api/admin/lenders",
  "/api/proposal/warm",
  "/api/projects/[id]/invoice",
  // the installer's preview of an offer before sending it, and of an earlier version (MASTER PROMPT phase 3)
  "/api/projects/[id]/offer-preview-pdf",
  // the handover of a won job to its client (Phase 3)
  "/api/projects/[id]/handover-pdf",
  // the client's production report for a year, from Service
  "/api/projects/[id]/performance-pdf",
  "/api/projects/[id]/roof-plan-pdf",
  "/api/studio/pdf",
  "/api/portfolios/[id]/report",
  "/api/portfolios/[id]/dataroom",
  "/api/portfolios/[id]/teaser",
  "/api/portfolios/[id]/bankpack",
  "/api/deal/[token]/pack",
  // the consumer offer report (lib/offerReportRoute.js), and the same report from a check the person saved (lib/my/savedReport.js)
  "/api/offer-report",
  "/api/my/analyses/[id]/report",
];

/** The PDF routes that word the report from the offer check's own text (lib/verifyWords.js reads app/_landing/verify.html with fs). */
export const WORDED_ROUTES = ["/api/offer-report", "/api/my/analyses/[id]/report"];

/**
 * The outputFileTracingIncludes key for a route. The keys are globs and the
 * Turbopack build matches no key with a "[param]" segment, so each dynamic
 * segment is written as "*": "/api/proposal/[code]/pdf" -> "/api/proposal/*\/pdf".
 */
export function traceKey(route) {
  return route.replace(/\[[^\]/]+\]/g, "*");
}
