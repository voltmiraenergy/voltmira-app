// scripts/vendor-verify.mjs: builds the browser files of the /verify page into public/verify/vendor/ (git-ignored).
//
//   reader.worker.js  the file reader (lib/readerWorker.js with its PDF, spreadsheet and CSV code), run in a Worker
//   reader-*.js       the image decoders a scanned PDF may need (CCITT, JBIG2, JPEG 2000), split off and loaded only when one does
//   pdfjs.mjs         PDF.js, copied from the installed unpdf (loaded by the worker only when a PDF is chosen)
//   verify.js         the page's own script (app/_verify/main.js with the shared lib/ modules it imports)
//
// Run by `npm run dev` and `npm run build` (predev, prebuild), so the files always match the installed versions in the lockfile.
// Run it by hand after editing app/_verify or lib/readerWorker.js when the dev server was started without npm.
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public", "verify", "vendor");
fs.mkdirSync(out, { recursive: true });

const common = { bundle: true, format: "esm", platform: "browser", target: "es2022", minify: true, legalComments: "none", logLevel: "warning", absWorkingDir: root };

// the chunks of an earlier build go first, so the folder holds only what this build refers to
for (const f of fs.readdirSync(out)) if (/^reader-.*\.js$/.test(f)) fs.rmSync(path.join(out, f));
await build({
  ...common,
  entryPoints: { "reader.worker": "lib/readerWorker.js" },
  outdir: out,
  // the decoders unpdf imports on demand (registerImageDecoders) stay separate files, fetched only for a scan that needs them
  splitting: true, chunkNames: "reader-[name]-[hash]",
  // PDF.js is loaded by URL when needed (definePDFJSModule in the worker); the bare names below are never reached at run time
  external: ["/verify/vendor/pdfjs.mjs", "unpdf/pdfjs", "@napi-rs/canvas"],
});

const ui = path.join(root, "app", "_verify", "main.js");
if (fs.existsSync(ui)) {
  await build({ ...common, entryPoints: { verify: "app/_verify/main.js" }, outdir: out });
}

// the viewer of a SAVED analysis in My VoltMira (app/_verify/viewer.js): the same results code, on its own page
const viewer = path.join(root, "app", "_verify", "viewer.js");
if (fs.existsSync(viewer)) {
  await build({ ...common, entryPoints: { viewer: "app/_verify/viewer.js" }, outdir: out });
}

const pdfjs = path.join(root, "node_modules", "unpdf", "dist", "pdfjs.mjs");
fs.copyFileSync(pdfjs, path.join(out, "pdfjs.mjs"));

const sizes = fs.readdirSync(out).map((f) => `${f} ${Math.round(fs.statSync(path.join(out, f)).size / 1024)} KB`);
console.log("verify vendor files:", sizes.join(", "));
