// app/en/faq/route.js: the questions and answers in English (see app/faq/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("faq", "en");
}
