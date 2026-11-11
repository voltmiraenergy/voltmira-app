// app/discover/route.js: the estimate in Romanian, the product's primary language. English is at /en/discover, Russian at /ru/discover.
// Rendered by lib/sitePages.js: a page of its own, built once and served from the CDN with its own Content-Security-Policy.
import { pageResponse } from "../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("discover", "ro");
}
