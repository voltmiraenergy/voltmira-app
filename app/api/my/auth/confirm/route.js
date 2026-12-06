// app/api/my/auth/confirm/route.js: sign in with the e-mailed link, after the person pressed Continue on /my/auth/confirm (lib/my/auth.js).
import { handleAuthConfirm } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handleAuthConfirm(req, deps(req));
