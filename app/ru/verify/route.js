// app/ru/verify/route.js — the proposal check in Russian (see app/verify/route.js).
import { verifyResponse } from "../../../lib/toolPage.js";

export const dynamic = "force-static";

export function GET() {
  return verifyResponse("ru");
}
