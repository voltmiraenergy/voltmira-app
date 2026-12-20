// app/api/offer-report/route.js — the offer report as a PDF (lib/offerReportRoute.js): only from a signed result, only where REPORT_PDF=on.
import { handleOfferReport, handleReportStatus } from "../../../lib/offerReportRoute.js";
import { renderHtmlPdf } from "../../../lib/renderProposalPdf.js";
import { clientIp } from "../../../lib/ratelimit.js";
import { consumerLimited } from "../../../lib/consumerLimit.js";
import { after } from "next/server";
import { countingOn, countStep } from "../../../lib/funnelCount.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = () => handleReportStatus();
export const POST = (req) => handleOfferReport(req, {
  ip: clientIp(req),
  limited: consumerLimited,
  render: (html) => renderHtmlPdf(html),
  // one more report in today's total, after the PDF has gone; off until lib/funnelCount.js's three locks are open
  onDone: ({ lang }) => { if (countingOn()) after(() => countStep("report_done", lang)); },
});
