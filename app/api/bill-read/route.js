// app/api/bill-read/route.js — read an electricity bill for the homepage estimate (GET: is it on?).
//
// A thin shell: lib/billRoute.js holds the logic and its tests. One file per request (a serverless function takes at most 4.5 MB,
// so the page sends a bill at a time and shrinks photos first). The file is read in memory by Claude and dropped; nothing is stored,
// and nothing leaves this request except the reading, which the person reviews and corrects before it is used.
// Off unless BILL_READ=on and ANTHROPIC_API_KEY is set: with it off the page never draws the upload.
// BILL_READ=mock (development only) answers with invented bills and calls no model.
import Anthropic from "@anthropic-ai/sdk";
import { handleBillRead, billReadEnabled, billReadMock } from "../../../lib/billRoute.js";
import { clientIp } from "../../../lib/ratelimit.js";
import { consumerLimited } from "../../../lib/consumerLimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const run = (req) => handleBillRead(req, {
  ip: clientIp(req),
  limited: consumerLimited,
  client: !billReadMock() && billReadEnabled() ? new Anthropic({ timeout: 55_000, maxRetries: 1 }) : null,
});

export const GET = run;
export const POST = run;
