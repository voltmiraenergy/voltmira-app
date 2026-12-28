// app/api/my/auth/signin/route.js: sign in with the e-mail address and the password (lib/my/auth.js, 2026-12-24).
import { handlePasswordSignIn } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handlePasswordSignIn(req, deps(req));
