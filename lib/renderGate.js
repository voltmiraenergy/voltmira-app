// lib/renderGate.js: how many report PDFs one server draws at the same time.
//
// Every report opens a page in the one Chromium the server keeps (lib/renderProposalPdf.js), and one server instance can be handling many
// requests at once, so without a gate a burst would open as many pages as there were requests and run the instance out of memory. The rate
// limits count requests over minutes and days and do not stop a burst. Here at most `max` renders run at once, a few more wait their turn for
// a short while, and the rest are told "busy" straight away (the route answers 503 with Retry-After) rather than queued without end.

export class GateBusy extends Error {
  constructor() { super("busy"); this.code = "busy"; }
}

/**
 * @param {{ max?: number, queue?: number, waitMs?: number }} [o]
 *   max     renders at the same time
 *   queue   requests that may wait for a free place
 *   waitMs  how long one waits before it is told "busy"
 */
export function makeGate({ max = 2, queue = 4, waitMs = 15_000 } = {}) {
  let active = 0;
  const waiting = [];
  const next = () => {
    while (active < max && waiting.length) {
      const w = waiting.shift();
      clearTimeout(w.timer);
      active++;
      w.go();
    }
  };
  const enter = () => {
    if (active < max) { active++; return Promise.resolve(); }
    if (waiting.length >= queue) return Promise.reject(new GateBusy());
    return new Promise((go, fail) => {
      const w = { go, timer: null };
      w.timer = setTimeout(() => { const i = waiting.indexOf(w); if (i >= 0) waiting.splice(i, 1); fail(new GateBusy()); }, waitMs);
      waiting.push(w);
    });
  };
  return {
    /** Runs `fn` when there is room; rejects with GateBusy when there is none in time. */
    async run(fn) {
      await enter();
      try { return await fn(); } finally { active--; next(); }
    },
    get active() { return active; },
    get waiting() { return waiting.length; },
  };
}

/** The gate every report route on this server shares: the fresh check's report and the saved check's report draw in the same Chromium. */
export const REPORT_GATE = makeGate();
