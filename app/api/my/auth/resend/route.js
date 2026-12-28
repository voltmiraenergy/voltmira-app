// app/api/my/auth/resend/route.js: the e-mail that confirms a new account, once more (lib/my/auth.js, 2026-12-24).
import { handleResend } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handleResend(req, deps(req));
