// app/api/my/analyses/route.js: save an analysis the engine produced (lib/my/api.js). The body is the signed result, not a claim.
import { saveAnalysis } from "../../../../lib/my/api.js";
import { deps } from "../../../../lib/my/runtime.js";
import { after } from "next/server";
import { countingOn, countStep } from "../../../../lib/funnelCount.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const maxDuration = 20;

// 201 is a new save (a repeat of the same analysis answers 200 and is not counted again). One more in today's total, with no
// language and nothing about the person, after the answer has gone; off until lib/funnelCount.js's three locks are open.
export const POST = async (req) => {
  const res = await saveAnalysis(req, deps(req));
  if (res.status === 201 && countingOn()) after(() => countStep("saved", "any"));
  return res;
};
