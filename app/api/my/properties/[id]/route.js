// app/api/my/properties/[id]/route.js: read, change or delete one of the person's properties (lib/my/api.js).
import { getPropertyApi, updateProperty, deleteProperty } from "../../../../../lib/my/api.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = async (req, ctx) => getPropertyApi(req, deps(req), (await ctx.params).id);
export const PATCH = async (req, ctx) => updateProperty(req, deps(req), (await ctx.params).id);
// ?analyses=1 also deletes the analyses made about the property; without it they stay, unlinked
export const DELETE = async (req, ctx) => deleteProperty(req, deps(req), (await ctx.params).id, new URL(req.url).searchParams.get("analyses") === "1");
