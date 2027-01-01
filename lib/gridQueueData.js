// lib/gridQueueData.js: Moldelectrica's register of connection approvals and
// waiting list, as the app uses them: the switch, and the snapshot behind it
// (lib/data/mdGridQueue.js, updated with scripts/build-grid-queue.mjs).
//
// THE SWITCH. Moldelectrica publishes both lists for anyone to read, but its
// site states no terms for reusing them, only a copyright line (read on
// 1 January 2027). So on the live site nothing shows until GRID_QUEUE=on is set
// there. Vercel's preview of a branch and a local run show it without that, so
// it can be looked at first; GRID_QUEUE=off turns it off anywhere.
//
// SERVER ONLY, like lib/cnedData.js: the browser gets the projects round one
// site from /api/grid-queue, never the whole list.
import { MD_GRID_QUEUE } from "./data/mdGridQueue.js";

export function queueEnabled(env = process.env) {
  const v = String(env.GRID_QUEUE || "").toLowerCase();
  if (v === "on") return true;
  if (v === "off") return false;
  return env.VERCEL_ENV === "preview" || (!env.VERCEL_ENV && env.NODE_ENV !== "production");
}

/** The snapshot while the switch is on, else null. */
export const queueSnapshot = (env = process.env) => (queueEnabled(env) ? MD_GRID_QUEUE : null);
