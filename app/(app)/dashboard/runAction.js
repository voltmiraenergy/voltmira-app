// app/(app)/dashboard/runAction.js — one place that runs a dashboard button:
// its rows and the client map's (all through actions.jsx) carry the same action
// shapes as the quote's rail (lib/workflow.js), and run them through the same
// server actions the rest of the app uses. Plain links (link, tel) and the
// invoice chooser are rendered by the caller; this runs everything that writes.
import { setLeadStatus, createProjectFromLead, setLeadCallback, doneLeadCallback, offerState } from "../../../lib/actions.js";
import { requestChange } from "../../../lib/changeClient.js";
import { sendOffer } from "../../../lib/sendOffer.js";
import { mdDayKey } from "../../../lib/tz.js";

/** Nothing was changed (the person said no, or it was refused): the row stays as it is. */
const asked = (r) => (r.ok ? {} : { stay: true });

/**
 * @returns {Promise<{ go?: string, copied?: string, stay?: true }>} where to navigate, or the
 *   proposal link that was put on the clipboard
 */
export async function runAction(a) {
  switch (a.type) {
    case "lead_quote": {
      const pid = await createProjectFromLead(a.id);
      return pid ? { go: `/projects/${pid}` } : {};
    }
    case "lead_contacted":
      await setLeadStatus(a.id, "contacted");
      return {};
    // the call-back day on a lead (lib/leadCallback.js): rang back as promised, or moved to another day
    case "lead_callback_done":
      await doneLeadCallback(a.id);
      return {};
    case "lead_callback":
      await setLeadCallback(a.id, a.day || null);
      return {};
    case "step":
      return asked(await requestChange({ kind: "step", ids: [a.projectId], step: a.step, done: a.done !== false }));
    case "grid":
      return asked(await requestChange({ kind: "grid", ids: [a.projectId], patch: a.clear
        ? { stage: a.stage, date: null }
        : { stage: a.stage, date: mdDayKey(Date.now()), ...(a.operator ? { operator: a.operator } : {}) } }));
    case "won":
      return asked(await requestChange({ kind: "won", ids: [a.projectId] }));
    case "send":
    case "copy_link": {
      const code = await sendOffer(a.projectId);
      const url = `${window.location.origin}/p/${code}`;
      try { await navigator.clipboard?.writeText(url); } catch { /* the link is shown either way */ }
      // the link is right, but it shows what was sent before the last edits: the row says so
      const s = await offerState(a.projectId).catch(() => null);
      return { copied: url, old: !!s?.changes?.length };
    }
    case "portfolio":
      return { go: `/projects/${a.projectId}#portfolio` };
    default:
      return {};
  }
}

/** The actions this module runs (the rest are links the caller renders). */
export const RUNNABLE = new Set(["lead_quote", "lead_contacted", "lead_callback_done", "lead_callback", "step", "grid", "won", "send", "copy_link", "portfolio"]);
