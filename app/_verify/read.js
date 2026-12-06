// app/_verify/read.js: reads a chosen file in a Worker (no page, no cookies, no storage) and stops it after 20 seconds.
// A new Worker for every file, so one that hangs on a hostile file is simply terminated and the next file starts clean.
import { DOC_LIMITS } from "../../lib/docLimits.js";

const WORKER_URL = "/verify/vendor/reader.worker.js";

/** @returns {Promise<{ok:true, kind:string, pages:object[], skipped:object[], totalPages:number} | {ok:false, code:string}>} */
export function readFile(file) {
  return new Promise((resolve) => {
    let worker = null, done = false, timer = null;
    const finish = (r) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { if (worker) worker.terminate(); } catch { /* already gone */ }
      resolve(r);
    };
    file.arrayBuffer().then((buffer) => {
      try { worker = new Worker(WORKER_URL, { type: "module" }); } catch { return finish({ ok: false, code: "worker" }); }
      timer = setTimeout(() => finish({ ok: false, code: "timeout" }), DOC_LIMITS.parseMs);
      // PDF.js announces itself on the same channel when it loads inside the Worker ({ action: "ready" }); only the reply to this request counts
      worker.onmessage = (e) => { const d = e.data; if (d && d.id === 1 && typeof d.ok === "boolean") finish(d); };
      worker.onerror = () => finish({ ok: false, code: "worker" });
      worker.postMessage({ id: 1, name: file.name, buffer }, [buffer]);
    }, () => finish({ ok: false, code: "unreadable" }));
  });
}
