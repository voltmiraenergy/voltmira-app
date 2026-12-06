// app/api/my/auth/start/route.js: e-mail a sign-in code and link (lib/my/auth.js).
import { handleAuthStart } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handleAuthStart(req, deps(req));
