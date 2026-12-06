// scripts/og-v17.mjs: the link cards of the site in the homepage's look (2026-12-06), one per page and language, 1200 x 630:
//   public/landing/v17/og/og-<lang>.jpg        the homepage (lib/landing.js, design v17)
//   public/landing/v17/og/<page>-<lang>.jpg    discover, verify, sun, insights, faq, methodology, about (lib/sitePages.js, lib/toolPage.js)
//
//   node scripts/og-v17.mjs            needs the app running on BASE (default http://localhost:3000) for the photo and the fonts
//
// Each card says what its page says: the headline is read from the page as it is rendered in that language (its <h1>), with the page's own
// small line above it and one short line under it, so a card cannot drift from its page. The photograph is the homepage's (Molgreen, Wikimedia
// Commons, CC BY-SA 3.0) and its credit stays on the card, as the licence asks. Re-run it when a headline changes, and commit the JPEGs.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
process.chdir(ROOT);
const require = createRequire(path.join(ROOT, "package.json"));
const puppeteer = require("puppeteer-core");
const { renderLanding } = await import("../lib/landing.js");
const { renderSitePage, SITE_PAGE_NAMES } = await import("../lib/sitePages.js");
const { renderVerify } = await import("../lib/toolPage.js");

const BASE = process.env.BASE || "http://localhost:3000";
const OUT = path.join(ROOT, "public", "landing", "v17", "og");
const LANGS = ["ro", "en", "ru"];
const CREDIT = { ro: "Foto: Molgreen, CC BY-SA 3.0", en: "Photo: Molgreen, CC BY-SA 3.0", ru: "Фото: Molgreen, CC BY-SA 3.0" };
// the site's own two faces (public/landing/v8/fonts), declared here so no stylesheet of the site can reach into the card
const FACES = [["Inter", "inter", "400 700"], ["Inter Tight", "inter-tight", "500 800"]];
const RANGES = { latin: "U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2212", cyrillic: "U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116", ro: "U+0102-0103, U+0218-021B" };
const FONT_FACES = FACES.flatMap(([family, file, weight]) => Object.entries(RANGES).map(([sub, range]) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(/landing/v8/fonts/${file}-${sub}.woff2) format('woff2');unicode-range:${range}}`)).join("\n");
const FOUNDED ={ ro: "Fondat de Bogdan Toctarov", en: "Founded by Bogdan Toctarov", ru: "Основатель: Bogdan Toctarov" };

function chromePath() {
  const candidates = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No Chrome found. Set CHROME_PATH.");
  return found;
}

const plain = (s) => String(s || "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** the first sentence of a lead, if it is short enough for a card */
function firstSentence(s) {
  const t = plain(s);
  const m = /^(.+?[.!?])(\s|$)/.exec(t);
  const one = m ? m[1] : t;
  return one.length <= 118 ? one : "";
}

/** What a card says, read from its page. */
function wordsOf(name, lang) {
  if (name === "home") {
    const html = renderLanding(lang);
    const h1 = (/<h1 id="h1"[^>]*>([\s\S]*?)<\/h1>/.exec(html) || [])[1] || "";
    const lines = [...h1.matchAll(/<span class="h17-l">([\s\S]*?)<\/span>/g)].map((m) => plain(m[1]));
    const sub = plain((/<span class="h17-d">([\s\S]*?)<\/span>/.exec(h1) || [])[1]);
    return { kicker: "", head: lines.join(" "), sub };
  }
  const html = name === "verify" ? renderVerify(lang) : renderSitePage(name, lang);
  const main = html.slice(html.indexOf("<main"));
  const h1m = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(main);
  const before = main.slice(0, h1m ? h1m.index : 0);
  const after = main.slice(h1m ? h1m.index + h1m[0].length : 0);
  const kicker = plain(([...before.matchAll(/<p class="kicker"[^>]*>([\s\S]*?)<\/p>/g)].pop() || [])[1]);
  const lead = (/<p class="(?:lead|vlead|vtext)[^"]*"[^>]*>([\s\S]*?)<\/p>/.exec(after) || [])[1];
  return { kicker, head: plain(h1m && h1m[1]), sub: name === "about" ? FOUNDED[lang] : firstSentence(lead) };
}

function cardHtml({ kicker, head, sub }, lang) {
  const size = head.length > 46 ? 58 : head.length > 34 ? 66 : 74;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><base href="${BASE}/">
<style>
${FONT_FACES}
  html,body{margin:0;width:1200px;height:630px;overflow:hidden;background:#0d2118}
  .card{position:relative;width:1200px;height:630px;overflow:hidden;font-family:'Inter',system-ui,sans-serif}
  /* the photo is 4:3: anchored at its foot, the card shows the four turbines and the panel rows under them */
  .ph{position:absolute;left:0;top:0;width:1200px;height:630px;max-width:none;object-fit:cover;object-position:50% 100%}
  .shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(9,26,18,.88) 0%,rgba(9,26,18,.7) 40%,rgba(9,26,18,.12) 74%,rgba(9,26,18,0) 100%),linear-gradient(0deg,rgba(9,26,18,.72) 0%,rgba(9,26,18,0) 40%)}
  .plate{position:absolute;left:56px;top:48px;display:inline-flex;align-items:center;gap:12px;padding:10px 16px 10px 12px;background:#fff;border-radius:8px}
  .plate b,.plate i{font-family:'Inter Tight','Inter',sans-serif;font-size:27px;font-weight:700;letter-spacing:-.02em;font-style:normal}
  .plate b{color:#10281D}.plate i{color:#1E6B4E}
  .copy{position:absolute;left:56px;bottom:84px;width:760px}
  .k{margin:0 0 16px;font-size:24px;font-weight:600;color:#F2B544}
  h1{margin:0;font-family:'Inter Tight','Inter',sans-serif;font-weight:700;font-size:${size}px;line-height:1.04;letter-spacing:-.035em;color:#fff;text-wrap:balance}
  .s{margin:20px 0 0;font-size:27px;line-height:1.35;color:rgba(255,255,255,.88);max-width:700px;text-wrap:pretty}
  .foot{position:absolute;left:56px;right:56px;bottom:32px;display:flex;justify-content:space-between;align-items:baseline;font-size:17px;color:rgba(255,255,255,.72)}
  .foot .site{font-size:21px;font-weight:600;color:#fff}
</style></head><body><div class="card">
<img class="ph" src="/landing/v17/photo/fields-1800.webp" alt="">
<div class="shade"></div>
<div class="plate"><svg width="40" height="40" viewBox="0 0 34 34" fill="none" aria-hidden="true"><rect width="34" height="34" rx="8" fill="#142A21"/><path d="M8 25 L14 12" stroke="#C4543B" stroke-width="2.6" stroke-linecap="round"/><path d="M14.5 25 L20.5 9" stroke="#E89B2D" stroke-width="2.6" stroke-linecap="round"/><path d="M21 25 L27 6.5" stroke="#3FAE6A" stroke-width="2.6" stroke-linecap="round"/><circle cx="20.5" cy="9" r="2.1" fill="#E89B2D"/></svg><span><b>Volt</b><i>Mira</i></span></div>
<div class="copy">${kicker ? `<p class="k">${esc(kicker)}</p>` : ""}<h1>${esc(head)}</h1>${sub ? `<p class="s">${esc(sub)}</p>` : ""}</div>
<div class="foot"><span class="site">voltmira.com</span><span>${esc(CREDIT[lang])}</span></div>
</div></body></html>`;
}

fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox"] });
const made = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  // the card is written into a page of the site itself, so its fonts are same-origin (a blank page's fonts from BASE are refused as cross-origin)
  await page.goto(`${BASE}/robots.txt`, { waitUntil: "load" });
  for (const name of ["home", "verify", ...SITE_PAGE_NAMES]) {
    for (const lang of LANGS) {
      const words = wordsOf(name, lang);
      if (!words.head) throw new Error(`${name} ${lang}: no headline found`);
      await page.setContent(cardHtml(words, lang), { waitUntil: "load", timeout: 90000 });
      await page.evaluate(async () => { await document.fonts.ready; const i = document.querySelector(".ph"); if (!i.complete) await new Promise((r) => { i.onload = r; i.onerror = r; }); });
      const ok = await page.evaluate(() => document.querySelector(".ph").naturalWidth > 0 && [...document.fonts].some((f) => f.family.includes("Inter Tight") && f.status === "loaded"));
      if (!ok) throw new Error(`${name} ${lang}: the photo or the font did not load from ${BASE}`);
      const file = path.join(OUT, `${name === "home" ? "og" : name}-${lang}.jpg`);
      await page.screenshot({ path: file, type: "jpeg", quality: 84 });
      made.push(`${path.relative(ROOT, file)}  ${Math.round(fs.statSync(file).size / 1024)} KB  "${words.head}"`);
    }
  }
} finally { await browser.close(); }
console.log(made.join("\n"));
