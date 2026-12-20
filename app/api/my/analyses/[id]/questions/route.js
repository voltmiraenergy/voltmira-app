// app/api/my/analyses/[id]/questions/route.js: mark one installer question of a saved check as asked, answered or settled (status null takes
// it back). lib/my/homeApi.js.
import { saveQuestionApi } from "../../../../../../lib/my/homeApi.js";
import { deps } from "../../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = async (req, ctx) => saveQuestionApi(req, deps(req), (await ctx.params).id);
