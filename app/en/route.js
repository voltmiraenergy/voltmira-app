// app/en/route.js — the homepage in English, served as English HTML.
// Same document as the Romanian one at /, translated on the server: <html lang="en">, English title,
// description and body copy, canonical https://voltmira.com/en. (/en used to redirect to /, back when
// English was the page at the root; next.config.mjs no longer does that.)
import { landingResponse } from "../../lib/landing.js";

export const dynamic = "force-static";

export function GET() {
  return landingResponse("en");
}
