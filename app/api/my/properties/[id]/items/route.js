// app/api/my/properties/[id]/items/route.js: add a piece of equipment to a property's home file. lib/my/homeApi.js.
import { createItemApi } from "../../../../../../lib/my/homeApi.js";
import { deps } from "../../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = async (req, ctx) => createItemApi(req, deps(req), (await ctx.params).id);
