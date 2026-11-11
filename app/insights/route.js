// app/insights/route.js: the sun and the market in numbers in Romanian, the product's primary language. English is at /en/insights, Russian at /ru/insights.
// Rendered by lib/sitePages.js: a page of its own, built once and served from the CDN with its own Content-Security-Policy.
import { pageResponse } from "../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("insights", "ro");
}
