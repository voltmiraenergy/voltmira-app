// app/api/my/analyses/route.js: save an analysis the engine produced (lib/my/api.js). The body is the signed result, not a claim.
import { saveAnalysis } from "../../../../lib/my/api.js";
import { deps } from "../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const maxDuration = 20;

export const POST = (req) => saveAnalysis(req, deps(req));
