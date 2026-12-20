// app/api/my/auth/callback/route.js: where Google, through Supabase Auth, sends a person back to My VoltMira (lib/my/auth.js handleGoogleCallback).
import { handleGoogleCallback } from "../../../../../lib/my/auth.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const GET = (req) => handleGoogleCallback(req, deps(req));
