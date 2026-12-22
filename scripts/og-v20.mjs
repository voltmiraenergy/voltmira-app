// scripts/og-v20.mjs: the link cards of the site in the v20 homepage's look (2026-12-22), one per page and language, 1200 x 630:
//   public/landing/v20/og/og-<lang>.jpg        the homepage (lib/landing.js, design v20)
//   public/landing/v20/og/<page>-<lang>.jpg    discover, verify, sun, insights, faq, methodology, about, sitemap (lib/sitePages.js ogCard)
//
//   CHROME_PATH=/path/to/chrome node scripts/og-v20.mjs
//
// Self-contained: the fonts and the photograph are read from public/ and put inside the card, so no server has to run. Each card says what
// its page says: the headline is the page's own <h1> as rendered in that language, the small line above it is the page's own kicker, so a
// card cannot drift from its page. Cream ground, the logo, the headline in Inter Tight 600, and the homepage's photograph ("Houses with
// Solar Panels on Roofs" and "Solar Panels during Dusk" are on Pexels' free licence, listed on /credits). Re-run when a headline changes.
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

const OUT = path.join(ROOT, "public", "landing", "v20", "og");
const LANGS = ["ro", "en", "ru"];
const b64 = (rel) => fs.readFileSync(path.join(ROOT, "public", rel)).toString("base64");
const FACES = [["Inter", "inter", "400 700"], ["Inter Tight", "inter-tight", "500 800"]];
const FONT_FACES = FACES.flatMap(([family, file, weight]) => ["latin", "ro", "cyrillic"].map((sub) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${b64(`landing/v8/fonts/${file}-${sub}.woff2`)}) format('woff2')}`)).join("\n");
const PHOTO = `data:image/webp;base64,${b64("landing/v8/photo/roofs-dusk-1000.webp")}`;
const DOORS = { ro: "Studio și My VoltMira", en: "Studio and My VoltMira", ru: "Studio и My VoltMira" };
const SITE_LINE = { ro: "Consultantul tău independent în energie", en: "Your independent energy advisor", ru: "Ваш независимый консультант по энергии" };

const plain = (s) => String(s || "").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const firstOf = (html, re) => plain((re.exec(html) || [])[1]);

function chromePath() {
  const found = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean).find((p) => fs.existsSync(p));
  if (!found) throw new Error("No Chrome found. Set CHROME_PATH.");
  return found;
}

function card(lang, kicker, title, badge) {
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><style>${FONT_FACES}
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;overflow:hidden;background:#F6F3EB;font-family:Inter,sans-serif;color:#25342D}
.c{position:relative;display:grid;grid-template-columns:640px 1fr;gap:40px;height:100%;padding:56px 56px 52px 64px}
.c::before{content:"";position:absolute;left:-200px;top:-260px;width:820px;height:820px;border-radius:50%;background:radial-gradient(circle,rgba(232,139,66,.16),transparent 62%)}
.l{position:relative;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:14px;font:700 34px/1 'Inter Tight';letter-spacing:-.02em;color:#173D32}
.k{display:flex;align-items:center;gap:12px;margin-top:auto;font:600 24px/1.3 Inter;color:#2E6B50}
.k::before{content:"";width:28px;height:3px;border-radius:2px;background:#E88B42}
h1{margin-top:18px;font:600 var(--s,72px)/1.04 'Inter Tight';letter-spacing:-.022em;color:#173D32;text-wrap:balance}
.u{margin-top:auto;padding-top:26px;font:500 22px/1 Inter;color:#5D6B63}
.r{position:relative;border-radius:30px;overflow:hidden;box-shadow:0 30px 60px -34px rgba(23,61,50,.55)}
.r img{width:100%;height:100%;object-fit:cover;object-position:62% 50%}
.r b{position:absolute;left:18px;right:18px;bottom:18px;padding:14px 16px;border-radius:16px;background:rgba(255,255,255,.94);font:600 18px/1.3 Inter;color:#173D32}
</style></head><body><div class="c"><div class="l">
<div class="brand"><svg width="48" height="48" viewBox="0 0 34 34"><rect width="34" height="34" rx="8" fill="#173D32"/><path d="M8 25 L14 12" stroke="#C4543B" stroke-width="2.8" stroke-linecap="round"/><path d="M14.5 25 L20.5 9" stroke="#E88B42" stroke-width="2.8" stroke-linecap="round"/><path d="M21 25 L27 6.5" stroke="#3FAE6A" stroke-width="2.8" stroke-linecap="round"/></svg>VoltMira</div>
<p class="k">${esc(kicker)}</p><h1 id="h">${esc(title)}</h1><p class="u">voltmira.com</p></div>
<div class="r"><img src="${PHOTO}" alt=""><b>${esc(badge || SITE_LINE[lang])}</b></div></div>
<script>const h=document.getElementById("h");let s=72;while(h.scrollHeight>300&&s>40){s-=2;h.style.setProperty("--s",s+"px")}</script></body></html>`;
}

const pages = [];
for (const lang of LANGS) {
  const home = renderLanding(lang, "v20", {});
  pages.push({ file: `og-${lang}.jpg`, lang, kicker: SITE_LINE[lang], badge: DOORS[lang], title: firstOf(home, /<h1[^>]*>([\s\S]*?)<\/h1>/) });
  for (const name of [...SITE_PAGE_NAMES, "verify"]) {
    const html = name === "verify" ? renderVerify(lang, {}) : renderSitePage(name, lang, {});
    const kicker = firstOf(html, /<p class="(?:kicker|vx-kicker|ph-k)[^"]*"[^>]*>([\s\S]*?)<\/p>/) || "VoltMira Studio";
    pages.push({ file: `${name}-${lang}.jpg`, lang, kicker, title: firstOf(html, /<h1[^>]*>([\s\S]*?)<\/h1>/) });
  }
}

fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: chromePath(), args: ["--no-sandbox", "--font-render-hinting=none"], headless: true });
const page = await browser.newPage();
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
for (const p of pages) {
  await page.setContent(card(p.lang, p.kicker, p.title, p.badge), { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, p.file), type: "jpeg", quality: 86 });
  console.log(p.file, "|", p.kicker, "|", p.title);
}
await browser.close();
