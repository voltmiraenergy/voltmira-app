// app/api/my/settings/route.js: the person's language (lib/my/api.js).
import { patchSettings } from "../../../../lib/my/api.js";
import { deps } from "../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const PATCH = (req) => patchSettings(req, deps(req));
