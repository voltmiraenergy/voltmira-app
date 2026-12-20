// app/api/my/auth/google/route.js: "Continue with Google" on the My VoltMira sign-in page (lib/my/auth.js handleGoogleStart).
import { handleGoogleStart } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req) => handleGoogleStart(req, deps(req));
