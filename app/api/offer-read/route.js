// app/api/offer-read/route.js — read an installer's proposal for /verify (GET: is it on?).
//
// A thin shell: lib/offerRoute.js holds the logic and its tests. The browser has already read the file and sent only the text the
// person approved after seeing it (masked as far as it could, editable); that text goes to Anthropic to be read and is dropped. Nothing
// is stored, nothing is logged, and nothing about the document leaves this request except the reading, which the person reviews and
// corrects before it is used.
// Off unless OFFER_READ=on and ANTHROPIC_API_KEY is set (and, in production, a limiter shared across servers that is not the live
// database): with it off the page offers manual entry only. OFFER_READ=mock (development only) answers with an invented offer.
import Anthropic from "@anthropic-ai/sdk";
import { handleOfferRead, offerReadEnabled, offerReadMock } from "../../../lib/offerRoute.js";
import { clientIp } from "../../../lib/ratelimit.js";
import { consumerLimited } from "../../../lib/consumerLimit.js";
import { after } from "next/server";
import { countingOn, countStep } from "../../../lib/funnelCount.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const run = (req) => handleOfferRead(req, {
  ip: clientIp(req),
  limited: consumerLimited,
  client: !offerReadMock() && offerReadEnabled() ? new Anthropic({ timeout: 55_000, maxRetries: 1 }) : null,
  // one more reading (worked or not) in today's total, after the answer has gone; off until lib/funnelCount.js's three locks are open
  onRead: ({ ok, lang }) => { if (countingOn()) after(() => countStep(ok ? "read_ok" : "read_fail", lang)); },
});

export const GET = run;
export const POST = run;
