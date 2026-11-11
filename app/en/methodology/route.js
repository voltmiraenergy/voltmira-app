// app/en/methodology/route.js: how an offer is checked, with its sources in English (see app/methodology/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("methodology", "en");
}
