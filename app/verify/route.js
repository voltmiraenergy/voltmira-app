// app/verify/route.js — the proposal check in Romanian, the product's primary language. English is at /en/verify, Russian at /ru/verify.
// Rendered by lib/toolPage.js: a page of its own with its own policy, because it reads a visitor's documents in their browser.
import { verifyResponse } from "../../lib/toolPage.js";

export const dynamic = "force-static";

export function GET() {
  return verifyResponse("ro");
}
