// app/api/my/properties/[id]/readings/route.js: save one month's production reading for a property (the same month again replaces it), or
// delete one month (?month=2026-07). lib/my/homeApi.js.
import { saveReadingApi, deleteReadingApi } from "../../../../../../lib/my/homeApi.js";
import { deps } from "../../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = async (req, ctx) => saveReadingApi(req, deps(req), (await ctx.params).id);
export const DELETE = async (req, ctx) => deleteReadingApi(req, deps(req), (await ctx.params).id, new URL(req.url).searchParams.get("month"));
