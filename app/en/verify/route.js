// app/en/verify/route.js — the proposal check in English (see app/verify/route.js).
import { verifyResponse } from "../../../lib/toolPage.js";

export const dynamic = "force-static";

export function GET() {
  return verifyResponse("en");
}
