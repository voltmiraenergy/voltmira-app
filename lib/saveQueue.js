// lib/saveQueue.js: one save at a time, the newest state last, and a way to wait for it.
//
// The quote editor saved 600 ms after the last keystroke with a bare timer. Three things went wrong with it (2026-12-28):
//   - two saves could be under way at once, and the older one could reach the database last and win;
//   - leaving the page inside those 600 ms lost the edit;
//   - "Send", "PDF" and "Update the offer" read the database without waiting, so the client could be sent the price from before the
//     last edit.
// Here a state waits, is written alone, and whoever needs it saved calls flush() and learns whether it was.
//
// Pure apart from the `write` it is handed and the timer, so it is tested without a browser (lib/saveQueue.test.js).

/**
 * @param {{ write: (state: any) => Promise<boolean>, delay?: number, setTimer?: Function, clearTimer?: Function }} o
 *   write: saves one state and answers whether it was saved; it is never called while another write is under way.
 */
export function createSaveQueue({ write, delay = 600, setTimer = setTimeout, clearTimer = clearTimeout }) {
  let waiting = null;      // { state } not written yet
  let unsaved = null;      // { state } whose write failed: the next flush tries it again
  let timer = null;
  let running = null;

  function run() {
    if (running) return running;
    running = (async () => {
      let ok = !unsaved;
      while (waiting) {
        const { state } = waiting;
        waiting = null;
        try { ok = (await write(state)) !== false; } catch { ok = false; }
        unsaved = ok ? null : { state };
      }
      return ok;
    })().finally(() => { running = null; });
    return running;
  }
  const stop = () => { if (timer != null) { clearTimer(timer); timer = null; } };

  return {
    /** Keep this state and save it once the typing pauses. */
    push(state) {
      waiting = { state };
      stop();
      timer = setTimer(() => { timer = null; run(); }, delay);
    },
    /** Save what waits (and what failed before) now. @returns {Promise<boolean>} true when nothing is left unsaved. */
    async flush() {
      stop();
      if (!waiting && unsaved) waiting = unsaved;
      // a state pushed while the last write was under way is picked up by the same run
      let ok = await run();
      if (waiting) { stop(); ok = await run(); }
      return ok;
    },
    /** Is there something the database does not have yet? */
    dirty: () => !!waiting || !!unsaved || !!running,
    stop,
  };
}
