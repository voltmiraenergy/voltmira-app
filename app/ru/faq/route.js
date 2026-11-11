// app/ru/faq/route.js: the questions and answers in Russian (see app/faq/route.js).
import { pageResponse } from "../../../lib/sitePages.js";

export const dynamic = "force-static";

export function GET() {
  return pageResponse("faq", "ru");
}
