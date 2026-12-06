// app/api/my/auth/verify/route.js: sign in with the code from the e-mail (lib/my/auth.js).
import { handleAuthVerify } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handleAuthVerify(req, deps(req));
