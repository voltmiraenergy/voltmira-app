// app/route.js — the marketing homepage in Romanian, the primary language of the product, and the x-default.
// Rendered server-side per language by lib/landing.js so /en and /ru are real
// documents rather than the same HTML behind an hreflang tag. English is at /en.
import { landingResponse } from "../lib/landing.js";

export const dynamic = "force-static";

export function GET() {
  return landingResponse("ro");
}
