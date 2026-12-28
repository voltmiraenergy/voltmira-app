// app/api/my/auth/password/route.js: the signed-in person chooses a new password (lib/my/auth.js, 2026-12-24).
import { handlePasswordSet } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handlePasswordSet(req, deps(req));
