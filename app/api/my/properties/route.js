// app/api/my/properties/route.js: list the person's properties for a menu (GET), or create one (POST) (lib/my/api.js).
import { createProperty, listPropertiesApi } from "../../../../lib/my/api.js";
import { deps } from "../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req) => listPropertiesApi(req, deps(req));
export const POST = (req) => createProperty(req, deps(req));
