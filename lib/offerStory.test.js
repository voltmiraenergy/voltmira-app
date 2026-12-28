import { test } from "node:test";
import assert from "node:assert/strict";
import { offerEvents } from "./offerStory.js";
import { ME, storyOf } from "./offers.js";
import { storyWords } from "./offersText.js";

const at = (day, hour = 10) => `2026-12-${String(day).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00Z`;
const P = { id: "p1", status: "sent", created_at: at(10) };
const keys = (list) => [...list].sort((a, b) => a.at.localeCompare(b.at)).map((e) => e.key);

test("the client's steps, the firm's and the offer's own dates come together once each", () => {
  const list = offerEvents(P, { sentAt: at(20), lastOpen: at(27) }, {
    me: "u1",
    events: [{ kind: "open", created_at: at(21) }, { kind: "heartbeat", created_at: at(21, 11) }, { kind: "open", created_at: at(27) }, { kind: "decline", created_at: at(27, 12), meta: { r: "price", n: "prea scump" } }],
    activity: [
      { key: "act_offer_sent", params: { v: "WhatsApp" }, actor_id: "u1", actor_name: "Ana Rusu", created_at: at(12) },
      { key: "act_proposal_refreshed", params: {}, actor_id: "u2", actor_name: "Dan Ceban", created_at: at(20) },
      { key: "act_opened", params: {}, created_at: at(21) },
      { key: "act_followup_sent", params: {}, created_at: at(24) },
    ],
    versions: [{ version: 1, created_at: at(12) }, { version: 2, created_at: at(20) }],
  });
  assert.deepEqual(keys(list), ["made", "sent", "renew", "open", "follow", "open", "decline"]);
  assert.deepEqual(list.find((e) => e.key === "sent"), { at: at(12), key: "sent", by: ME, v: "WhatsApp" });
  assert.equal(list.find((e) => e.key === "renew").by, "Dan Ceban");
  assert.equal(list.find((e) => e.key === "decline").v, "price");
});

test("an older offer without a history still has one: from its own dates and versions", () => {
  assert.deepEqual(keys(offerEvents(P, { sentAt: at(12), lastOpen: at(15) })), ["made", "sent", "open"]);
  assert.deepEqual(keys(offerEvents(P, { sentAt: at(20) }, { versions: [{ version: 2, created_at: at(20) }, { version: 1, created_at: at(12) }] })), ["made", "sent", "renew"]);
  assert.deepEqual(keys(offerEvents({ ...P, status: "won", won_at: at(22) }, { sentAt: at(12) })), ["made", "sent", "won"]);
  assert.deepEqual(keys(offerEvents({ ...P, status: "won", won_at: at(22) }, { sentAt: at(12), acceptedAt: at(22) }, { activity: [{ key: "act_won", created_at: at(22) }] })), ["made", "sent", "accept"]);
});

test("a draft was never sent, even when its link was already made", () => {
  assert.deepEqual(keys(offerEvents({ ...P, status: "draft" }, { sentAt: null }, { versions: [{ version: 1, created_at: at(11) }] })), ["made"]);
});

test("an e-mail with the PDF is one line, and so is what one person did on one day", () => {
  const list = offerEvents(P, { sentAt: at(12) }, { me: "u1", activity: [
    { key: "act_offer_sent", params: { v: "e-mail" }, actor_id: "u1", created_at: at(12) }, { key: "act_emailed", params: { to: "a@b.md" }, actor_id: "u1", created_at: at(12) },
  ] });
  assert.deepEqual(keys(list), ["made", "sent"]);
  assert.deepEqual(storyWords(storyOf(list), { todayKey: "2026-12-28", lang: "ro" }), [
    { when: "12 dec.", text: "Ai trimis oferta pe e-mail" }, { when: "10 dec.", text: "Oferta a fost începută" }]);
});
