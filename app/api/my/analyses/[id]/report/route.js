// app/api/my/analyses/[id]/report/route.js: the offer report (PDF) of a saved Verify check, as its owner (lib/my/savedReport.js). Off unless REPORT_PDF=on.
import { savedReportApi } from "../../../../../../lib/my/savedReport.js";
import { renderHtmlPdf } from "../../../../../../lib/renderProposalPdf.js";
import { deps } from "../../../../../../lib/my/runtime.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export const GET = async (req, ctx) => savedReportApi(req, { ...deps(req), render: (html) => renderHtmlPdf(html) }, (await ctx.params).id);
