// lib/paperwork.js — where each quote's documents stand.
//
// Every state here is read from something the app already records: the
// proposal row (sent, accepted, who signed), the invoice number drawn on the
// proforma or on a stage of the payment plan (lib/milestones.js), the install checklist (permit, grid connection, commissioning) and
// commissioned_at. Nothing is ticked by hand on this screen, so it can't drift
// from the quote itself.
//
// Pure: no I/O, no language. The Documents page and the dashboard's paperwork
// card both read from here, so they always agree.

import { billedNo } from "./milestones.js";
import { jobStepDates } from "./workflow.js";

/** The documents a job can have, in the order they are usually produced. */
export const DOCS = ["proposal", "signed", "contract", "invoice", "permit", "grid", "commissioning", "diagram"];

/** What a won job still needs, in the order it is usually done. */
export const REQUIRED = ["signed", "invoice", "permit", "grid", "commissioning"];

/**
 * @param {object} p     a `projects` row
 * @param {object|null} prop  its proposal: { code, created_at, accepted_at, signer_name }
 * @returns {{ docs: Record<string, {state: "done"|"todo"|"waiting"|"planned", at?: string, by?: string, no?: string, code?: string}>, missing: string[] }}
 */
export function paperworkFor(p, prop = null) {
  // the same steps the job's page and the board read, the grid file's among them (lib/workflow.js)
  const at = jobStepDates(p);
  const step = (d) => (d ? { state: "done", at: d } : { state: "todo" });
  const docs = {
    proposal: prop ? { state: "done", at: prop.created_at || null, code: prop.code } : { state: "todo" },
    // Sent but not accepted yet is "waiting" on the client, not on you.
    signed: prop && prop.accepted_at
      ? { state: "done", at: prop.accepted_at, by: prop.signer_name || "" }
      // marked signed by the installer: signed on paper, so nothing waits on the client
      : p.status === "won" ? { state: "done", at: null, by: "" } : { state: prop ? "waiting" : "todo" },
    // The service contract template is always available to print.
    contract: { state: "todo" },
    // in stages: nothing to issue by hand, each comes out when its step is reached
    invoice: p.pay ? (p.pay.issued.length ? { state: "done", at: p.pay.issued[p.pay.issued.length - 1].issued_at || null, no: billedNo(p) } : { state: "planned" })
      : p.invoice_no ? { state: "done", at: p.invoiced_at || null, no: p.invoice_no } : { state: "todo" },
    permit: step(at.permit),
    grid: step(at.grid),
    commissioning: step(at.commission),
    diagram: { state: "todo" },
  };
  const missing = p.status === "won" ? REQUIRED.filter((k) => docs[k].state !== "done" && docs[k].state !== "planned") : [];
  return { docs, missing };
}

/** Headline counts across a set of projects (for the page header and strip). */
export function paperworkTotals(projects, proposalsByProject) {
  let won = 0, signed = 0, invoiced = 0, connected = 0, commissioned = 0, toFinish = 0;
  for (const p of projects) {
    const { docs, missing } = paperworkFor(p, proposalsByProject.get(p.id) || null);
    if (docs.signed.state === "done") signed++;
    if (docs.invoice.state === "done") invoiced++;
    if (p.status !== "won") continue;
    won++;
    if (docs.grid.state === "done") connected++;
    if (docs.commissioning.state === "done") commissioned++;
    if (missing.length) toFinish++;
  }
  return { won, signed, invoiced, connected, commissioned, toFinish };
}
