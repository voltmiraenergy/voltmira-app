// app/en/preview/route.js: the v17 demo in English (lib/landing.js, Batch 6). Both products by need; a preview, never indexed.
import { landingResponse } from "../../../lib/landing.js";

export const dynamic = "force-static";

export function GET() {
  return landingResponse("en", "v17");
}
