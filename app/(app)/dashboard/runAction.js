// app/(app)/dashboard/runAction.js — one place that runs a dashboard button:
// the "to do" rows (NextMoves.jsx) and the jobs under a phase (Phases.jsx)
// carry the same action shapes as the quote's rail (lib/workflow.js), and run
// them through the same server actions the rest of the app uses. Plain links
// (link, tel) and the invoice chooser are rendered by the caller; this runs
// everything that writes.
import { setLeadStatus, createProjectFromLead, setInstallStep, setGridFile, markProjectWon } from "../../../lib/actions.js";
import { sendOffer } from "../../../lib/sendOffer.js";
import { offerState } from "../../../lib/offerStateActions.js";
import { mdDayKey } from "../../../lib/tz.js";

/**
 * @returns {Promise<{ go?: string, copied?: string }>} where to navigate, or the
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
    case "step":
      await setInstallStep(a.projectId, a.step, a.done !== false);
      return {};
    case "grid":
      await setGridFile(a.projectId, a.clear
        ? { stage: a.stage, date: null }
        : { stage: a.stage, date: mdDayKey(Date.now()), ...(a.operator ? { operator: a.operator } : {}) });
      return {};
    case "won":
      await markProjectWon(a.projectId);
      return {};
    case "send":
    case "copy_link": {
      const code = await sendOffer(a.projectId);
      const url = `${window.location.origin}/p/${code}`;
      try { await navigator.clipboard?.writeText(url); } catch { /* the link is shown either way */ }
      // the link is right but shows what was sent before the last edits: the row says so (lib/offerStateActions.js)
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
export const RUNNABLE = new Set(["lead_quote", "lead_contacted", "step", "grid", "won", "send", "copy_link", "portfolio"]);
