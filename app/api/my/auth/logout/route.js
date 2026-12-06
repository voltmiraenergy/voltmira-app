// app/api/my/auth/logout/route.js: end this device's session (lib/my/auth.js).
import { handleLogout } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handleLogout(req, deps(req));
