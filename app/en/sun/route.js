// app/en/sun/route.js: the sun instrument in English (see app/sun/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("sun", "en");
}
