// app/api/my/auth/forgot/route.js: an e-mail with a link to choose a new password (lib/my/auth.js, 2026-12-24).
import { handleForgot } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handleForgot(req, deps(req));
