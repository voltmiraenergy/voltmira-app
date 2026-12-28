// app/ru/preview/route.js: the design being looked at as the next homepage (PREVIEW_DESIGN in lib/landing.js, v20 since 2026-12-23, v19 before; while it is the homepage design too, this address sends the visitor home), in Russian; never indexed.
import { previewResponse } from "../../../lib/landing.js";

export const dynamic = "force-static";

export function GET() {
  return previewResponse("ru"); // the preview design, or (while it is the homepage design itself) a redirect to the homepage
}
