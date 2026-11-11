// app/api/my/analyses/[id]/route.js: rename, link or delete one of the person's saved analyses (lib/my/api.js).
import { patchAnalysis, deleteAnalysis } from "../../../../../lib/my/api.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = async (req, ctx) => patchAnalysis(req, deps(req), (await ctx.params).id);
export const DELETE = async (req, ctx) => deleteAnalysis(req, deps(req), (await ctx.params).id);
