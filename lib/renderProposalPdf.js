// lib/renderProposalPdf.js — renders a proposal to PDF bytes in headless Chromium.
//
// Shared by the download route and the email route, so a client who is sent the
// PDF receives byte-for-byte what the installer sees. Server-only: imports a
// 67MB browser.
//
// PERFORMANCE. Three things dominated the original 8.7s cold / 2.6s warm:
//   1. Launching Chromium on every request.
//   2. waitUntil:"networkidle0", which by definition sits idle for 500ms after
//      the last request AND waits on the Google Fonts stylesheet the page links
//      — a stylesheet whose result we then throw away, because we inject Inter
//      ourselves.
//   3. Loading the page's client JS, which the PDF does not need: PrintSheet is
//      server-rendered, so the layout is final at DOMContentLoaded.
// The browser is now reused across warm invocations, external CSS/JS is aborted
// at the network layer, and we wait for images rather than for the network to
// go quiet.
import { existsSync } from "node:fs";
import puppeteer from "puppeteer-core";
import chromium from "@sparticuz/chromium";
import { INTER_EMBED_CSS } from "./interEmbed.js";
import { pullTail } from "./pdfTail.js";
import { fitPagesInPage } from "./fitPages.js";

/**
 * Local dev has no Lambda Chromium layer, so it borrows an installed browser:
 * CHROME_EXECUTABLE_PATH if set, else Chrome, else Edge, tried in that order
 * until one starts. Edge alone was the Windows choice until an Edge update
 * (December 2026) made it quit at launch ("Failed to launch the browser
 * process: Code: 0"), which turned every local PDF into pdf_failed.
 */
export function localBrowserPaths(platform = process.platform, env = process.env, exists = existsSync) {
  const all = platform === "win32"
    ? ["C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe"]
    : platform === "darwin"
      ? ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"]
      : ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"];
  const found = all.filter((p) => exists(p));
  return env.CHROME_EXECUTABLE_PATH ? [env.CHROME_EXECUTABLE_PATH, ...found] : found;
}

// Module scope survives between invocations that land on the same warm
// container, so the launch cost is paid once rather than per request.
let browserPromise = null;

async function launchBrowser() {
  const onLambda = !!process.env.AWS_LAMBDA_FUNCTION_NAME || !!process.env.VERCEL;
  if (!onLambda) {
    const paths = localBrowserPaths();
    if (!paths.length) throw new Error("no local browser found for PDFs: install Chrome or set CHROME_EXECUTABLE_PATH");
    let last;
    for (const executablePath of paths) {
      try { return await puppeteer.launch({ executablePath, headless: true }); }
      catch (e) { last = e; console.warn("[pdf] local browser failed to start, trying the next:", executablePath); }
    }
    throw last;
  }
  // No WebGL needed for a document; skipping the graphics stack avoids
  // extracting swiftshader (~40MB) on every cold start.
  chromium.setGraphicsMode = false;
  return puppeteer.launch({
    args: chromium.args,
    executablePath: await chromium.executablePath(),
    headless: true,
  });
}

async function getBrowser() {
  if (browserPromise) {
    try {
      const b = await browserPromise;
      // A container can be frozen and thawed between invocations; if Chromium
      // died in the meantime, fall through and relaunch rather than throwing.
      if (b.connected) return b;
    } catch { /* fall through to relaunch */ }
    browserPromise = null;
  }
  browserPromise = launchBrowser();
  try {
    return await browserPromise;
  } catch (e) {
    browserPromise = null;   // never cache a failed launch
    throw e;
  }
}

/** Close the shared browser, if one was launched: for scripts that render a few PDFs and then end (scripts/review-pack.mjs). */
export async function closeBrowser() {
  const p = browserPromise;
  browserPromise = null;
  if (!p) return;
  try { await (await p).close(); } catch { /* already gone */ }
}

/**
 * Launch (or confirm) the shared browser without rendering anything.
 * The UI calls this the moment the share modal opens, so the ~3.5s Chromium
 * launch overlaps with the installer typing an address instead of landing on
 * them after they click Send. Warm containers return instantly.
 */
export async function warmBrowser() {
  const t0 = Date.now();
  await getBrowser();
  return Date.now() - t0;
}

/**
 * Render any page of this app to PDF.
 *
 * @param {string} target  absolute URL to render
 * @param {object} [opts]
 * @param {string} [opts.ready]
 *        A CSS selector for the document itself. Pages inside the app shell
 *        stream behind its loading screen (app/(app)/loading.jsx): the HTML
 *        is parsed first and React swaps the real page in a moment later, so
 *        printing at "parsed" can capture the loading skeleton. With `ready`
 *        the render waits until that element is actually on screen.
 * @param {object} [opts.fit]
 *        The client's offer only: enlarge each page that has room until it fills its sheet (lib/fitPages.js), with these
 *        options ({} for the defaults). Run after the fonts and pictures are in, just before printing.
 * @param {Array<{name:string,value:string}>} [opts.cookies]
 *        Session cookies to replay. The proposal lives on a public capability
 *        URL, but the proforma invoice is auth-scoped and RLS-filtered, so the
 *        headless browser has to carry the CALLER's own session — it must see
 *        exactly what they are allowed to see, never more.
 * @returns {Promise<{pdf: Buffer, timings: Record<string, number>}>}
 */
// A document made in a /demo workspace says so across every page (lib/demoServer.js): a fixed element repeats on
// each printed page in Chromium, drawn over the content, faint enough to read through, impossible to crop out.
const watermarkCss = (text) => `.vm-wm{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none;z-index:2147483647}
.vm-wm span{transform:rotate(-32deg);font:800 150px/1 Inter,system-ui,sans-serif;letter-spacing:.12em;color:rgba(168,67,42,.16);white-space:nowrap}`;

async function addWatermark(page, text) {
  if (!text) return;
  await page.addStyleTag({ content: watermarkCss(text) });
  await page.evaluate((t) => {
    const wm = document.createElement("div");
    wm.className = "vm-wm";
    const s = document.createElement("span");
    s.textContent = t;
    wm.appendChild(s);
    // the diagonal mark only: a fixed line at the page's foot sat over the last line of content
    document.body.append(wm);
  }, String(text).slice(0, 20));
}

export async function renderPdf(target, opts = {}) {
  const t0 = Date.now();
  const mark = {};

  const browser = await getBrowser();
  mark.browser = Date.now() - t0;

  let page;
  try {
    page = await browser.newPage();
    // Documents are always light. The app's theme follows the system's dark
    // mode (app/layout.jsx), and a headless browser on a dark-mode machine
    // reports dark: the PDF then printed on a dark canvas.
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);

    if (opts.cookies?.length) {
      const { hostname } = new URL(target);
      await page.setCookie(...opts.cookies.map((c) => ({ ...c, domain: hostname, path: "/" })));
    }

    // Drop what the PDF cannot use. The Google Fonts stylesheet is the important
    // one: we inject Inter as base64 below, so fetching it only adds latency and
    // a chance of a slow third party stalling the render.
    await page.setRequestInterception(true);
    page.on("request", (r) => {
      const type = r.resourceType();
      const url = r.url();
      // The site's own font files are variable fonts, which Chromium prints as faint Type3 bitmaps (docs: the PDF font bug): the
      // page's /app/fonts.css and the files it names are dropped too, so the PDF is set only in the static Inter injected below.
      if (type === "script" || type === "media" || url.includes("fonts.googleapis.com") || url.includes("fonts.gstatic.com")
        || url.includes("/app/fonts.css") || url.includes("/landing/v8/fonts/")) {
        r.abort().catch(() => { });
      } else {
        r.continue().catch(() => { });
      }
    });

    // Inject Inter BEFORE navigation so it is present at first paint. A
    // serverless container has no system fonts and Chromium substitutes
    // silently — a headless render of this page embedded only Segoe UI before
    // this existed.
    await page.evaluateOnNewDocument((css) => {
      window.addEventListener("DOMContentLoaded", () => {
        const el = document.createElement("style");
        el.textContent = css;
        document.head.appendChild(el);
      });
    }, INTER_EMBED_CSS);

    // domcontentloaded, not networkidle0: the sheet is server-rendered, so the
    // markup is final here and networkidle0 would just add its 500ms quiet window.
    const resp = await page.goto(target, { waitUntil: "domcontentloaded", timeout: 30000 });
    mark.nav = Date.now() - t0;
    // A signed-out or expired session lands on /login; never hand that page
    // back as if it were the document. Same for an error status.
    const landed = new URL(page.url());
    if (landed.pathname !== new URL(target).pathname) throw new Error(`redirected to ${landed.pathname}`);
    if (resp && resp.status() >= 400) throw new Error(`page answered ${resp.status()}`);
    if (opts.ready) {
      await page.waitForSelector(opts.ready, { visible: true, timeout: 20000 });
      mark.ready = Date.now() - t0;
    }

    // Wait for exactly what layout depends on: the fonts and any logo image.
    await page.evaluate(async () => {
      await Promise.all([
        document.fonts.load("400 14px Inter"),
        document.fonts.load("600 14px Inter"),
        document.fonts.load("700 24px Inter"),
        // the proposal's figures, Inter Tight Medium and Bold (PrintSheet.jsx inlines lib/monoEmbed.js); resolve at once where unused
        document.fonts.load("500 12px 'Inter Tight'"),
        document.fonts.load("700 12px 'Inter Tight'"),
      ]);
      await document.fonts.ready;
      await Promise.all([...document.images].map((i) =>
        i.complete ? null : i.decode().catch(() => { })));
    });
    mark.fonts = Date.now() - t0;
    if (opts.fit) mark.fit = await page.evaluate(fitPagesInPage, opts.fit).catch(() => null);
    await addWatermark(page, opts.watermark);

    const pdf = await page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,      // honour @page{size:A4;margin:14mm}
      displayHeaderFooter: false,   // no Chrome header, no leaked URL
    });
    mark.pdf = Date.now() - t0;
    return { pdf: Buffer.from(pdf), timings: mark };
  } finally {
    // Close the PAGE, keep the BROWSER: the next warm invocation reuses it.
    try { await page?.close(); } catch { }
  }
}

/**
 * The origin the caller is actually on. A page rendered with the caller's
 * session cookies must be fetched from the same host the cookies belong to:
 * NEXT_PUBLIC_APP_URL can name another host (app. vs the apex, a preview URL),
 * where those cookies mean nothing and the render lands on the login page.
 */
export function requestOrigin(req) {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  const proto = h.get("x-forwarded-proto") || (host && /^(localhost|127\.|\[::1\])/.test(host) ? "http" : "https");
  if (host) return `${proto}://${host}`;
  return new URL(req.url).origin;
}

/** Convenience wrapper for the public client proposal. */
export function renderProposalPdf(code, base, opts = {}) {
  // auto=0 suppresses AutoPrint: window.print() inside headless Chromium blocks
  // rather than returning, and we drive printing through CDP instead.
  return renderPdf(`${base}/p/${code}?print=1&auto=0`, { ready: ".pv-top", fit: {}, watermark: opts.watermark });
}

/**
 * Render a self-contained HTML string to a clean A4 PDF — no browser header or
 * footer. The Studio documents render their content live on the client and post
 * it here: window.print() would stamp every page with Chrome's title/URL/date,
 * this does not. The caller strips <script> and inline handlers, every external
 * request is blocked, and Inter is injected as base64 — so this is a purely
 * static layout render of trusted-shape markup.
 *
 * opts.pullTail: a paper whose last page would carry only its closing lines is
 * set a touch smaller and ends with the page before (lib/pdfTail.js).
 */
export async function renderHtmlPdf(html, opts = {}) {
  const browser = await getBrowser();
  let page;
  try {
    page = await browser.newPage();
    await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
    // The document is supplied inline; block every network fetch (fonts are
    // injected below as base64; any image must already be a data: URI).
    await page.setRequestInterception(true);
    // Only the page itself and data: URIs: a frame (<iframe src="http://127.0.0.1/...">) counts as a
    // "document" too, and was let through, so the server's own browser fetched whatever address the
    // markup named and drew the answer into the PDF.
    page.on("request", (r) => {
      const u = r.url();
      if (u === "about:blank" || u.startsWith("data:")) r.continue().catch(() => { });
      else r.abort().catch(() => { });
    });
    await page.setContent(html, { waitUntil: "domcontentloaded", timeout: 20000 });
    await page.addStyleTag({ content: INTER_EMBED_CSS });
    await page.evaluate(async () => {
      try {
        await Promise.all([
          document.fonts.load("400 13px Inter"),
          document.fonts.load("600 13px Inter"),
          document.fonts.load("700 20px Inter"),
        ]);
        await document.fonts.ready;
      } catch { /* fonts are a nicety — never block the render */ }
    });
    await addWatermark(page, opts.watermark);
    const print = () => page.pdf({
      format: "A4",
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: false,
    });
    const pdf = await print();
    if (!opts.pullTail) return Buffer.from(pdf);
    const at = async (zoom) => { await page.evaluate((z) => { document.body.style.zoom = String(z); }, zoom); return print(); };
    return Buffer.from((await pullTail(pdf, at)).pdf);
  } finally {
    try { await page?.close(); } catch { }
  }
}
