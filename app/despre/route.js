// app/despre/route.js: who made VoltMira and why it is independent, in Romanian, the product's primary language. English is at /en/about, Russian at /ru/o-nas.
// Rendered by lib/sitePages.js: a page of its own, built once and served from the CDN with its own Content-Security-Policy.
import { pageResponse } from "../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("about", "ro");
}
