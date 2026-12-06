// app/ru/sun/route.js: the sun instrument in Russian (see app/sun/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("sun", "ru");
}
