// app/api/my/auth/signup/route.js: create an account: Supabase Auth e-mails a link that confirms the address (lib/my/auth.js, 2026-12-24).
import { handleSignUp } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => handleSignUp(req, deps(req));
