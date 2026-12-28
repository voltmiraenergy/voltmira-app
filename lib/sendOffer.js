"use client";
// lib/sendOffer.js: the browser's way to an offer's link, once per quote at a time. offerLink() only gets it ready (the
// send window, a PDF); sendOffer() also records that it left for the client (a copied link).
// Offers are free and unlimited (VoltMira's one charge is a fee per won project, lib/jobFees.js).
import { readyOffer, markOfferSent } from "./actions.js";

// One call in flight per quote: a double tap on "Generate proposal" or "Download PDF" joins the first
// instead of starting a second (two links for one quote).
const inFlight = new Map();

// A workspace held for an unpaid VoltMira statement gets an answer, not a link (lib/feeHold.js): the app's banner
// is told (components/FeeHoldBanner.jsx) and the caller's catch runs as for any failure.
export function feeHoldAnswer(r) {
  if (r && typeof r === "object" && r.error) {
    // only a fee hold brings up the fee banner; a price out of range ("price_range") is said where the offer was asked for
    if (typeof window !== "undefined" && /^fee_hold/.test(r.error)) window.dispatchEvent(new CustomEvent("vm-fee-hold", { detail: r }));
    throw new Error(r.error);
  }
  return r;
}

/** The link with the quote as it is now: { code, updated, version, history }. `update`: also when the client has it. */
export function offerLink(projectId, { update = false } = {}) {
  if (inFlight.has(projectId)) return inFlight.get(projectId);
  const run = readyOffer(projectId, { update }).then(feeHoldAnswer).finally(() => inFlight.delete(projectId));
  inFlight.set(projectId, run);
  return run;
}

/** The link, on its way to the client: the code. Throws when it could not be recorded, so nothing claims it was sent. */
export async function sendOffer(projectId, via = "link") {
  const { code } = await offerLink(projectId);
  const r = await markOfferSent(projectId, via);
  if (!r?.ok) throw new Error(r?.error || "save_failed");
  return code;
}
