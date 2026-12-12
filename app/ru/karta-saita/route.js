// app/ru/karta-saita/route.js: the site map for people, in Russian (Batch 14, 2026-12-07). Every page of the site in one place, grouped as the
// header's menus. /sitemap.xml stays the list for search engines. Rendered by lib/sitePages.js and served from the CDN with its own policy.
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("sitemap", "ru");
}
