// app/_verify/read.js: reads a chosen file in a Worker (no page, no cookies, no storage) and stops it after 20 seconds, or 45 once the
// Worker says it is drawing the pages of a scan. A new Worker for every file, so one that hangs on a hostile file is simply terminated and
// the next file starts clean. The file's SHA-256 is taken here, before its bytes go to the Worker: the same file added twice is one file.
import { DOC_LIMITS } from "../../lib/docLimits.js";
import { sha256Hex } from "../../lib/docSet.js";

const WORKER_URL = "/verify/vendor/reader.worker.js";

/**
 * @returns {Promise<{ok:true, kind:string, mode:"text"|"image", sha256:string|null, pages?:object[], images?:{n:number,w:number,h:number,small:boolean,blob:Blob}[], skipped?:object[], totalPages:number} | {ok:false, code:string}>}
 */
export function readFile(file) {
  return new Promise((resolve) => {
    let worker = null, done = false, timer = null, sha256 = null;
    const finish = (r) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try { if (worker) worker.terminate(); } catch { /* already gone */ }
      if (r && r.ok && Array.isArray(r.images)) r.images = r.images.map(({ buffer, ...rest }) => ({ ...rest, blob: new Blob([buffer], { type: "image/jpeg" }) }));
      resolve(r && r.ok ? { ...r, sha256 } : r);
    };
    file.arrayBuffer().then(async (buffer) => {
      try { sha256 = await sha256Hex(buffer); } catch { sha256 = null; }
      try { worker = new Worker(WORKER_URL, { type: "module" }); } catch { return finish({ ok: false, code: "worker" }); }
      timer = setTimeout(() => finish({ ok: false, code: "timeout" }), DOC_LIMITS.parseMs);
      // PDF.js announces itself on the same channel when it loads inside the Worker ({ action: "ready" }); only the replies to this request count
      worker.onmessage = (e) => {
        const d = e.data;
        if (!d || d.id !== 1) return;
        if (d.phase === "render") { clearTimeout(timer); timer = setTimeout(() => finish({ ok: false, code: "timeout" }), DOC_LIMITS.renderMs); return; }
        if (typeof d.ok === "boolean") finish(d);
      };
      worker.onerror = () => finish({ ok: false, code: "worker" });
      worker.postMessage({ id: 1, name: file.name, buffer }, [buffer]);
    }, () => finish({ ok: false, code: "unreadable" }));
  });
}
