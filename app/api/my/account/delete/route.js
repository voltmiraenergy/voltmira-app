// app/api/my/account/delete/route.js: delete the person's sign-in and everything under it (lib/my/api.js).
import { deleteAccount } from "../../../../../lib/my/api.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => deleteAccount(req, deps(req));
