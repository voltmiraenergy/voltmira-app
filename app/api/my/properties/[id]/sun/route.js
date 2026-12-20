// app/api/my/properties/[id]/sun/route.js: how sunny each month with a production reading was at the property, against the ten years before
// (NASA POWER, coordinates of the property's saved estimate only). lib/my/homeApi.js sunApi.
import { sunApi } from "../../../../../../lib/my/homeApi.js";
import { deps } from "../../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export const GET = async (req, ctx) => sunApi(req, deps(req), (await ctx.params).id);
