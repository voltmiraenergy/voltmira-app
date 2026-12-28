// A copy of a quote takes the client and the system, and nothing that happened to the original (lib/quoteCopy.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyOfQuote } from "./quoteCopy.js";

test("nothing that belongs to the original job goes into the copy", () => {
  const p = {
    id: "1", created_at: "x", updated_at: "x", company_id: "c", owner_id: "o", client_name: "Ion", address: "Orhei", kw: 8, bom: [{ kind: "panel", qty: 18 }], offer_price: 7000,
    status: "won", won_at: "x", service_token: "secret", invoice_no: "PF-2026-0001", invoiced_at: "x", invoice_amounts: {}, install_progress: { deposit: "2026-01-01" },
    commissioned_at: "2026-02-01", offer_intro: "Dragă Ion", followup_snoozed_at: "x", next_follow_up: "2026-01-01", is_sample: true, sample: true, maintenance_off: true, referral_source: "ad", a_column_added_later: 1,
  };
  assert.deepEqual(copyOfQuote(p), {
    company_id: "c", owner_id: "o", client_name: "Ion", address: "Orhei", kw: 8, bom: p.bom, offer_price: 7000, status: "draft", install_progress: {},
  });
});
