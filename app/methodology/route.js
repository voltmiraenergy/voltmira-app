// app/methodology/route.js: how an offer is checked, with its sources in Romanian, the product's primary language. English is at /en/methodology, Russian at /ru/methodology.
// Rendered by lib/sitePages.js: a page of its own, built once and served from the CDN with its own Content-Security-Policy.
import { pageResponse } from "../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("methodology", "ro");
}
