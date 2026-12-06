// scripts/og-v11.mjs: makes the link-preview cards of homepage v11 (public/landing/v11/og/og-<lang>.jpg, 1200 x 630) from the live page itself.
//
//   node scripts/og-v11.mjs            needs the app running on BASE (default http://localhost:3000)
//
// A card is a screenshot of the real hero in that language: the photograph, the sun on its true path, the readout, the headline and the logo's paper plate. The page
// is shown at midsummer, 10:40 in Moldova (a Date override, set before any script runs), so the sun is high and the arc is whole. Everything else on the first
// screen (the menu, the form, the small print) is hidden for the shot only. The photograph's credit stays in the card: the licence (CC BY-SA 4.0) asks for it.
// Re-run it whenever the hero or its headline changes, and commit the four JPEGs.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const require = createRequire(path.join(ROOT, "package.json"));
const puppeteer = require("puppeteer-core");
const sharp = require("sharp");

const BASE = process.env.BASE || "http://localhost:3000";
const OUT = path.join(ROOT, "public", "landing", "v11", "og");
const PAGES = { ro: "/", en: "/en", ru: "/ru", uk: "/uk" };
const NOW = "2026-06-21T07:40:00Z";       // 10:40 in Moldova (EEST)

function chromePath() {
  const candidates = [process.env.CHROME_PATH, "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No Chrome found. Set CHROME_PATH.");
  return found;
}

// what is hidden for the shot only: the menu, the form, the small print and the hint
const SHOT_CSS = `
  .nav-links,.nav-tools,.burger,.skip,.stage-sub,.stage-copy .eyebrow,.hero-have,.est-card,.stage-hint{display:none !important}
  .nav{position:absolute !important}
  .nav-in{width:auto !important;display:inline-flex !important}
  .stage{min-height:630px !important;height:630px !important}
  html{scroll-behavior:auto !important}
`;

fs.mkdirSync(OUT, { recursive: true });
const browser = await puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox"] });
try {
  for (const [lang, p] of Object.entries(PAGES)) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
    await page.evaluateOnNewDocument((iso) => {
      const Real = Date, fixed = new Real(iso).getTime(), t0 = Real.now();
      const nowFake = () => fixed + (Real.now() - t0);
      class FakeDate extends Real { constructor(...a) { if (a.length === 0) super(nowFake()); else super(...a); } static now() { return nowFake(); } }
      window.Date = FakeDate;
    }, NOW);
    await page.goto(BASE + p, { waitUntil: "networkidle2", timeout: 90000 });
    await page.addStyleTag({ content: SHOT_CSS });
    await page.evaluate(() => { if (window.__vmStage) window.__vmStage.fit(); });
    await new Promise((r) => setTimeout(r, 3200));        // the sun's rise into place, and the photograph's fade-in
    const png = await page.screenshot({ type: "png", clip: { x: 0, y: 0, width: 1200, height: 630 } });
    const file = path.join(OUT, `og-${lang}.jpg`);
    await sharp(png).jpeg({ quality: 86, mozjpeg: true }).toFile(file);
    console.log(lang, "written", Math.round(fs.statSync(file).size / 1024), "KB");
    await page.close();
  }
} finally {
  await browser.close();
}
