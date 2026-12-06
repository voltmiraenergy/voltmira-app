// lib/assessTerms.js — the commercial terms of the offer that protect (or expose) the buyer: how much is paid up front, how long the offer
// stays valid, and whether the installer can be found in the public register.
//
// Facts and arithmetic only. The thresholds are VoltMira's own rules of caution, named here so they can be changed in one place, never a
// legal limit: a large first instalment or a very short validity is something to ask about, not proof of anything.
import { record, input, missing, note } from "@voltmira/engine/evidence";
import { field, fv, round } from "./assessCommon.js";

/** A first instalment above this share of the price is worth a question (VoltMira's rule of caution, not a legal limit). */
export const ADVANCE_ATTENTION_PCT = 50;
/** An offer valid for fewer days than this leaves little time to compare (VoltMira's rule of caution). */
export const VALIDITY_SHORT_DAYS = 7;
/** CNED's register of qualified installers of solar photovoltaic systems (category B1), on Moldova's open-data portal. */
export const INSTALLER_REGISTER_URL = "https://dataset.gov.md/ro/dataset/registrul-instalatorilor-de-sisteme-fotovoltaice-solare-categoria-b1";

const payGrade = (p) => (p.source && p.source.kind === "user" ? "user_entered" : p.source && p.source.check === "verified" ? "proposal" : "user_entered");

export function assessTerms(ctx) {
  const { offer } = ctx;
  const t = offer.terms || {};
  const out = [];

  // ---- the first instalment
  const pay = (t.payment || []).filter((p) => Number.isFinite(p.pct));
  if (pay.length) {
    const first = pay[0];
    const high = first.pct > ADVANCE_ATTENTION_PCT;
    out.push(record({
      dimension: "evidence", id: "terms.advance", code: high ? "advance_high" : "advance_ok", status: "stated", outcome: high ? "attention" : "ok",
      inputs: [input("first instalment", first.pct, "%", payGrade(first), { quote: (first.source && first.source.quote) || "" })],
      rule: { id: "terms.advance", formula: "the first instalment of the payment schedule, as a share of the price, against VoltMira's rule of caution", parameters: { attentionAbovePct: ADVANCE_ATTENTION_PCT } },
      result: { firstPct: round(first.pct, 1), when: first.when || "", steps: pay.length, thresholdPct: ADVANCE_ATTENTION_PCT },
      limitations: [note("caution_rule")],
      questions: high ? [{ code: "q_advance", params: { pct: first.pct } }] : [],
    }));
  }

  // ---- how long the offer is valid (a missing validity is already asked about with the other terms)
  const days = fv(t.validityDays);
  if (days != null) {
    const short = days < VALIDITY_SHORT_DAYS;
    out.push(record({
      dimension: "evidence", id: "terms.validity", code: short ? "validity_short" : "validity_ok", status: "stated", outcome: short ? "attention" : "ok",
      inputs: [field("offer validity", t.validityDays, "days")],
      rule: { id: "terms.validity", formula: "the validity the offer states, against VoltMira's rule of caution", parameters: { shortBelowDays: VALIDITY_SHORT_DAYS } },
      result: { days: round(days, 0), thresholdDays: VALIDITY_SHORT_DAYS },
      limitations: [note("caution_rule")],
      questions: short ? [{ code: "q_validity_short" }] : [],
    }));
  }

  // ---- the installer in the public register: VoltMira cannot confirm it, the person can, in one look
  const name = offer.seller && offer.seller.value ? offer.seller.value : null;
  out.push(record({
    dimension: "evidence", id: "evidence.installer", code: "installer_register", status: "incomplete", outcome: "attention",
    inputs: [input("installer named", name, "", name ? (offer.origin === "manual" ? "user_entered" : "proposal") : "proposal")],
    rule: { id: "installer.register", formula: "the installer named in the offer, to be looked up in CNED's public register of solar installers" },
    result: { name, registerUrl: INSTALLER_REGISTER_URL },
    sources: [{ name: "CNED, Registrul instalatorilor de sisteme fotovoltaice solare, categoria B1 (date deschise)", url: INSTALLER_REGISTER_URL }],
    missing: [missing("installer_register", "you", "q_installer_register")],
    limitations: [note("register_currency_unknown")],
    questions: [{ code: "q_installer_register" }],
  }));
  return out;
}
