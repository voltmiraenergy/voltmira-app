// app/api/my/session/route.js: is anyone signed in here, and can this environment save? (lib/my/auth.js)
import { handleSession } from "../../../../lib/my/auth.js";
import { deps } from "../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req) => handleSession(req, deps(req));
