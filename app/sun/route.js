// app/sun/route.js: the sun instrument in Romanian, the product's primary language. English is at /en/sun, Russian at /ru/sun.
// Rendered by lib/sitePages.js: a page of its own, built once and served from the CDN with its own Content-Security-Policy.
import { pageResponse } from "../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("sun", "ro");
}
