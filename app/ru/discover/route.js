// app/ru/discover/route.js: the estimate in Russian (see app/discover/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("discover", "ru");
}
