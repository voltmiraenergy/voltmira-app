// app/en/insights/route.js: the sun and the market in numbers in English (see app/insights/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("insights", "en");
}
