// app/ru/methodology/route.js: how an offer is checked, with its sources in Russian (see app/methodology/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("methodology", "ru");
}
