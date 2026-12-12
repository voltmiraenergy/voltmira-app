// app/en/about/route.js: who made VoltMira, in English (see app/despre/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("about", "en");
}
