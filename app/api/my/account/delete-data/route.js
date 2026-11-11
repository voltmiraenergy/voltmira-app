// app/api/my/account/delete-data/route.js: empty the person's properties, analyses and reports (lib/my/api.js).
import { deleteData } from "../../../../../lib/my/api.js";
import { deps } from "../../../../../lib/my/runtime.js";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = (req) => deleteData(req, deps(req));
