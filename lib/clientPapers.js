// lib/clientPapers.js — the bills and papers on the client's own page once they have signed (app/p/[code],
// ClientAfter.jsx): what they have paid and what is due, each stage's invoice and its pay link (lib/milestones.js,
// app/pay/[token]), and the documents the installer chose to put there (the service contract and the handover act
// from the job's Documents, lib/legalDocs.js), next to the signed offer and its warranties. Pure, no I/O: the offer
// payload (lib/proposalPublic.js) reads the rows, the installer's action (lib/clientDocActions.js) writes the documents.
//
// A document is shown only once the installer put it there: the contract in Documents is a template the installer
// edits (and should have a lawyer read), so VoltMira never shows a generated one to the client as if it were theirs.
// The text is kept as the installer last put it (projects.client_docs, add-client-docs.sql), with the day.
import { stateOf } from "./milestones.js";

export const CLIENT_DOC_KINDS = ["contract", "commissioning"];
export const CLIENT_DOC_MAX = 60000;

const DAY = /^\d{4}-\d{2}-\d{2}/;
const day = (v) => (DAY.test(String(v || "")) ? String(v).slice(0, 10) : null);
const minor = (v) => Math.max(0, Math.round(Number(v) || 0));

/**
 * The client's payments, from the job's stages: void stages left out, amounts in minor units of the job's currency.
 * A stage not invoiced yet (planned) has no link, as its pay page does not exist until it is issued.
 * @param {object[]} rows  pay_milestones rows, any order
 * @param {string} today  "YYYY-MM-DD", Chisinau
 * @returns {null | { currency: string, total: number, paid: number, due: number, later: number,
 *   stages: Array<{ seq: number, trigger: string, pct: number, amount: number, paid: number, owed: number,
 *   state: "planned"|"open"|"due_soon"|"overdue"|"paid", invoiceNo: string|null, dueOn: string|null,
 *   paidOn: string|null, url: string|null }> }}
 */
export function clientPayments(rows, today) {
  const live = (Array.isArray(rows) ? rows : []).filter((m) => m && m.status !== "void" && minor(m.amount_minor) > 0);
  if (!live.length) return null;
  const currency = String(live[0].currency || "MDL");
  const stages = live
    .filter((m) => String(m.currency || "MDL") === currency)
    .sort((a, b) => Number(a.seq) - Number(b.seq))
    .map((m) => {
      const state = stateOf(m, today);
      const amount = minor(m.amount_minor);
      const paid = state === "paid" ? amount : Math.min(amount, minor(m.paid_minor));
      const token = String(m.pay_token || "");
      return {
        seq: Number(m.seq) || 0, trigger: String(m.trigger || ""), pct: Number(m.pct) || 0, amount, paid,
        owed: state === "planned" ? 0 : amount - paid, state,
        invoiceNo: state === "planned" ? null : String(m.invoice_no || "") || null,
        dueOn: state === "planned" ? null : day(m.due_on), paidOn: state === "paid" ? day(m.paid_at) : null,
        url: state !== "planned" && /^[A-Za-z0-9_-]{20,64}$/.test(token) ? `/pay/${token}` : null,
      };
    });
  const sum = (f) => stages.reduce((t, s) => t + f(s), 0);
  return {
    currency, stages,
    total: sum((s) => s.amount),
    paid: sum((s) => s.paid),
    // invoiced and not paid yet: what the client can pay today
    due: sum((s) => s.owed),
    // not invoiced yet: comes with the later steps
    later: sum((s) => (s.state === "planned" ? s.amount : 0)),
  };
}

/** The documents on the client's page, without their text: [{ kind, at }], in a fixed order. */
export function clientDocsOf(raw) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  return CLIENT_DOC_KINDS
    .filter((k) => typeof o[k]?.text === "string" && o[k].text.trim())
    .map((k) => ({ kind: k, at: day(o[k].at) }));
}

/** One document's text and day, or null when the installer has not put it on the client's page. */
export function clientDocText(raw, kind) {
  if (!CLIENT_DOC_KINDS.includes(kind)) return null;
  const d = raw && typeof raw === "object" ? raw[kind] : null;
  if (typeof d?.text !== "string" || !d.text.trim()) return null;
  return { text: d.text, at: day(d.at) };
}

/**
 * A document's text as the installer typed it, made safe to keep and show as plain text: line ends made "\n",
 * control characters out (tabs kept), the length capped.
 * @returns {{ ok: true, text: string } | { ok: false, error: "empty"|"too_long"|"bad_kind" }}
 */
export function cleanClientDoc(kind, text) {
  if (!CLIENT_DOC_KINDS.includes(kind)) return { ok: false, error: "bad_kind" };
  const t = String(text ?? "").replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, "").trim();
  if (t.length < 20) return { ok: false, error: "empty" };
  if (t.length > CLIENT_DOC_MAX) return { ok: false, error: "too_long" };
  return { ok: true, text: t };
}

/** client_docs with `kind` put (text given) or taken off (text null); the others kept as they were. */
export function withClientDoc(raw, kind, text, { at, by = null } = {}) {
  const o = raw && typeof raw === "object" && !Array.isArray(raw) ? { ...raw } : {};
  if (text == null) delete o[kind];
  else o[kind] = { text, at, by };
  return o;
}
