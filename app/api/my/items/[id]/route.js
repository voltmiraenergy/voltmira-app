// app/api/my/items/[id]/route.js: change or delete one entry of a home file. lib/my/homeApi.js.
import { updateItemApi, deleteItemApi } from "../../../../../lib/my/homeApi.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = async (req, ctx) => updateItemApi(req, deps(req), (await ctx.params).id);
export const DELETE = async (req, ctx) => deleteItemApi(req, deps(req), (await ctx.params).id);
