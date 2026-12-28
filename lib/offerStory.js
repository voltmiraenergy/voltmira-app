// lib/offerStory.js — what happened to one offer, put together from where each part of it is kept: what the client did on the
// offer's own page (proposal_events), what somebody in the firm did (activity), the versions it went through (proposal_versions)
// and the dates of the offer itself, which stand in for whatever an older offer never wrote down. The rows are read in
// app/api/offer-story/route.js, joined by day in lib/offers.js storyOf(), put into words in lib/offersText.js. Pure: no I/O.
import { ME } from "./offers.js";

const BY_CLIENT = new Set(["open", "pdf", "request", "decline"]);
const SENT = new Set(["act_offer_sent", "act_offer_sent_link", "act_offer_sent_pdf", "act_sent", "act_emailed"]);
const SAME = 5 * 60e3;   // two records of one press are never further apart than this
const ms = (v) => { const t = Date.parse(v || ""); return Number.isFinite(t) ? t : null; };
const near = (a, b) => Math.abs(ms(a) - ms(b)) < SAME;

/**
 * @param {object} p  the `projects` row
 * @param {{ sentAt?: string|null, lastOpen?: string|null, acceptedAt?: string|null }|null} st  what is known of its link (lib/proposalStats.js)
 * @param {{ events?: object[], activity?: object[], versions?: object[], me?: string }} [rows]  me: the id of who is reading
 * @returns {{ at: string, key: string, by?: string, v?: string }[]}
 */
export function offerEvents(p, st, { events = [], activity = [], versions = [], me = "" } = {}) {
  const out = [];
  const add = (at, key, more = {}) => { if (ms(at) != null) out.push({ at, key, ...more }); };
  const has = (key) => out.some((e) => e.key === key);
  const by = (a) => (a.actor_id && a.actor_id === me ? { by: ME } : a.actor_name ? { by: a.actor_name } : {});

  for (const e of events) if (BY_CLIENT.has(e.kind)) add(e.created_at, e.kind, e.kind === "decline" ? { v: e.meta?.r || "other" } : {});
  if (st?.lastOpen && !has("open")) add(st.lastOpen, "open");
  if (st?.acceptedAt) add(st.acceptedAt, "accept");

  for (const a of activity) {
    if (SENT.has(a.key)) {
      const channel = a.key === "act_emailed" ? "e-mail" : a.key === "act_offer_sent" ? a.params?.v : "";
      // an e-mail with the PDF is written down twice: that the offer left, and to whom
      if (!out.some((e) => e.key === "sent" && near(e.at, a.created_at))) add(a.created_at, "sent", { ...by(a), ...(channel ? { v: String(channel) } : {}) });
    } else if (a.key === "act_proposal_refreshed") add(a.created_at, "renew", by(a));
    else if (a.key === "act_followup_sent") add(a.created_at, "follow");
    // signed by the client on the page: that is the event, not the mark that followed it
    else if (a.key === "act_won" && !st?.acceptedAt) add(a.created_at, "won", by(a));
  }

  if (p.status !== "draft") {
    const first = [...versions].sort((a, b) => a.version - b.version)[0];
    if (!has("sent")) add(first?.created_at || st?.sentAt, "sent");
    for (const v of versions) if (v !== first && !out.some((e) => ["renew", "sent"].includes(e.key) && near(e.at, v.created_at))) add(v.created_at, "renew");
    if (p.status === "won" && !has("won") && !has("accept")) add(p.won_at, "won");
  }
  add(p.created_at, "made");
  return out;
}
