// app/en/discover/route.js: the estimate in English (see app/discover/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("discover", "en");
}
