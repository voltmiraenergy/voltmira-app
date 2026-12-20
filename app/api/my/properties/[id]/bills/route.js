// app/api/my/properties/[id]/bills/route.js: save one month's electricity bill for a property (the same month again replaces it), or delete
// one month (?month=2026-11). lib/my/homeApi.js.
import { saveBillApi, deleteBillApi } from "../../../../../../lib/my/homeApi.js";
import { deps } from "../../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = async (req, ctx) => saveBillApi(req, deps(req), (await ctx.params).id);
export const DELETE = async (req, ctx) => deleteBillApi(req, deps(req), (await ctx.params).id, new URL(req.url).searchParams.get("month"));
