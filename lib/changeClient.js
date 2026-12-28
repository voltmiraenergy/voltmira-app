"use client";
// lib/changeClient.js — how a button changes a job: requestChange(change). Asks the server (lib/changeActions.js); when
// the change needs a yes, components/ChangeHost.jsx (mounted once, in app/(app)/layout.jsx) shows the question with the
// real figures, runs the change and then offers the payment link of what was issued. A lost connection is thrown, so a
// caller that keeps work on the device (lib/offlineQueue.js) still can.
import { changeJob } from "./changeActions.js";

let host = null;
/** ChangeHost registers itself; returns the way to leave. */
export function setChangeHost(h) { host = h; return () => { if (host === h) host = null; }; }

function tell(ids) {
  // the quote's rail, its checklist and its stock card re-read it
  for (const projectId of ids) {
    try { window.dispatchEvent(new CustomEvent("voltmira:workflow", { detail: { projectId } })); } catch { /* old browser: they re-read on focus */ }
  }
}

/**
 * @param {object} change  see lib/changeActions.js changeJob
 * @param {{ dry?: boolean }} [o]  dry: only ask; the caller makes the change itself (the grid submission's own route)
 * @returns {Promise<{ ok: true, progress?: object, changed?: number, issued?: object[] } | { ok: false, cancelled?: true, error?: string }>}
 */
export async function requestChange(change, { dry = false } = {}) {
  const first = await changeJob(change, { dry });
  if (!first.ok) { host?.refused(first.error); return first; }
  if (first.ask) {
    if (!host) return { ok: false, error: "no_host" };
    return host.ask(first.ask, async () => {
      if (dry) return { ok: true };
      const r = await changeJob(change, { confirmed: true });
      if (r.ok) tell(change.ids);
      return r;
    });
  }
  if (!dry) { tell(change.ids); host?.after(first); }
  return first;
}

/** Invoices another route has just issued (the grid submission): the same "send the payment link" window. */
export const showIssued = (issued) => { if (issued?.length) host?.after({ ok: true, issued }); };
