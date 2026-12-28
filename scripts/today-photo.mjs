// scripts/today-photo.mjs: builds the homepage's "VoltMira today" pictures (public/landing/v20/today/): one phone per picture, standing
// free on a transparent ground (2026-12-24, after the user's example of two phones). Both lean the same way and are seen from between
// them, so the left one shows its right edge and the right one its left. Every screen is a real capture of this site; only the phone's
// own hardware, status bar and home line are drawn, rounded as phones are.
//   today-account-<lang>  My VoltMira's new account with example input (shown where accounts work: MY_ON in landing-v20.html)
//   today-label-<lang>    the offer check's sample label (shown where they do not: MY_OFF)
//   today-studio          VoltMira Studio's dashboard in its demo workspace, its own "Demo" tag in view: the names and the amounts on it are
//                         the demo's examples, and the page says so under the picture. Romanian for all three languages: a workspace has one
//
//   node scripts/today-photo.mjs <folder>
//     <folder>/my-signup-<ro|en|ru>.png, <folder>/label-<ro|en|ru>.png, <folder>/studio.png
//     <folder>/<same name>.json   optional, { "rects": [{ "x", "y", "w", "h" }] } in css px of that screen: what to blur past reading
//   Each screen has a phone's own shape under its status bar, 390 x 786, at 3x (1170 x 2358): a phone 438 px wide is captured at 438 x 883
//   and 2.67x. It is taken from the top of the page and ends in clear space: no line of text or button may be cut or meet the home line.
//
// The status bar (time, signal, battery) is drawn above each screen in the colour of the screen's top edge, as on a phone with the site
// added to its home screen. The time is an afternoon one, since the dashboard says "Bună ziua". The shadows fade out inside the
// picture: no edge of it may show on the page (lib/landingV20.test.js).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(path.join(ROOT, "package.json"));
const sharp = require("sharp");
const puppeteer = require("puppeteer-core");

export const TODAY_DIR = "public/landing/v20/today";
export const TODAY_WIDTHS = [480, 800, 1200];
export const TODAY_NAMES = ["account-ro", "account-en", "account-ru", "label-ro", "label-en", "label-ru", "studio"];
// a picture's own size in css px (rendered at 3x): all share it, so the page reserves the same box
export const TODAY_SIZE = { w: 600, h: 1000 };

const SCREEN = { w: 390, h: 786, bar: 58, scale: 3 };
// the body around the screen: a 3.5 px metal rim and 10.5 px of black glass; as deep as a phone of this size is
const BODY = 14, DEPTH = 44;
const W = SCREEN.w + BODY * 2, H = SCREEN.h + SCREEN.bar + BODY * 2;
// how each stands: both lean clockwise; the left one is turned to show its right edge, the right one its left. x, y: the middle of its glass
const POSE = {
  left: { x: 294, y: 478, z: 8, rx: 4, ry: -15, lit: 0.8 },
  right: { x: 292, y: 478, z: 8, rx: 4, ry: 15, lit: 1 },
};
const TIME = "16:41";

/** Which way a picture's phone is turned: Studio's stands on the right, the homeowner's on the left. */
export const sideOf = (name) => (name === "studio" ? "right" : "left");
const SOURCE = (dir, name) => path.join(dir, name.startsWith("account-") ? `my-signup-${name.slice(8)}` : name);

/** A screen with every listed rectangle blurred past reading (sharp, on the 3x pixels). */
async function screenOf(dir, name) {
  const base = SOURCE(dir, name), file = base + ".png";
  if (!fs.existsSync(file)) throw new Error(`no ${path.basename(file)} in ${dir}`);
  const png = fs.readFileSync(file), meta = await sharp(png).metadata();
  if (meta.width !== SCREEN.w * SCREEN.scale || meta.height !== SCREEN.h * SCREEN.scale) throw new Error(`${file}: ${meta.width} x ${meta.height}, not ${SCREEN.w * SCREEN.scale} x ${SCREEN.h * SCREEN.scale}`);
  const rects = fs.existsSync(base + ".json") ? JSON.parse(fs.readFileSync(base + ".json", "utf8")).rects || [] : [];
  const layers = [];
  for (const r of rects) {
    const sigma = Math.max(9, r.h * SCREEN.scale * 0.24), pad = Math.ceil(sigma * 2.6);
    const px = (v) => Math.round(v * SCREEN.scale);
    const left = Math.max(0, px(r.x) - pad), top = Math.max(0, px(r.y) - Math.round(pad / 2));
    const width = Math.min(meta.width - left, px(r.w) + pad * 2), height = Math.min(meta.height - top, px(r.h) + pad);
    if (width < 4 || height < 4) continue;
    layers.push({ input: await sharp(png).extract({ left, top, width, height }).blur(sigma).toBuffer(), left, top });
  }
  return layers.length ? sharp(png).composite(layers).png().toBuffer() : png;
}

/** The colour at the top of a screen, and the ink (dark or light) that reads on it. */
async function topColour(buf) {
  const { data: [r, g, b] } = await sharp(buf).extract({ left: 12, top: 6, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  return { bg: `rgb(${r},${g},${b})`, ink: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55 ? "#0b0b0c" : "#ffffff" };
}

const STATUS_ICONS = (ink) => `
  <svg class="sb-sig" viewBox="0 0 18 12" aria-hidden="true"><rect x="0" y="8" width="3" height="4" rx=".8" fill="${ink}"/><rect x="5" y="5.5" width="3" height="6.5" rx=".8" fill="${ink}"/><rect x="10" y="3" width="3" height="9" rx=".8" fill="${ink}"/><rect x="15" y="0" width="3" height="12" rx=".8" fill="${ink}"/></svg>
  <svg class="sb-wifi" viewBox="0 0 16 12" aria-hidden="true"><path d="M8 11.6 5.6 9.2a3.4 3.4 0 0 1 4.8 0Z" fill="${ink}"/><path d="M3.4 7a6.5 6.5 0 0 1 9.2 0l-1.5 1.5a4.4 4.4 0 0 0-6.2 0Z" fill="${ink}"/><path d="M1.2 4.8a9.6 9.6 0 0 1 13.6 0l-1.5 1.5a7.5 7.5 0 0 0-10.6 0Z" fill="${ink}"/></svg>
  <svg class="sb-bat" viewBox="0 0 27 13" aria-hidden="true"><rect x=".5" y=".5" width="23" height="12" rx="3.6" fill="none" stroke="${ink}" stroke-opacity=".4"/><rect x="2" y="2" width="20" height="9" rx="2.2" fill="${ink}"/><path d="M25 4.4v4.2a2.2 2.2 0 0 0 0-4.2Z" fill="${ink}" fill-opacity=".45"/></svg>`;

/** The body, slice by slice from the back to the front: the metal edge comes out of the pose itself. The light comes from the upper left,
 *  so a right edge is darker than a left one. On the left edge sit the action and volume buttons, on the right one the side button. */
function edge(side) {
  const out = [], keys = side === "left" ? [[226, 98]] : [[148, 31], [204, 60], [277, 60]], at = side === "left" ? "right:-2.6px" : "left:-2.6px";
  for (let z = DEPTH; z >= 1; z -= 1) {
    const t = z / DEPTH; // 1 at the back, 0 at the front
    const lit = POSE[side].lit * (0.72 + 0.5 * Math.pow(Math.sin(Math.PI * (1 - t) * 0.86 + 0.2), 2)); // light runs along the middle of the edge
    out.push(`<i class="sl" style="transform:translateZ(${-z}px);filter:brightness(${lit.toFixed(3)})"></i>`);
    if (z >= 14 && z <= 30) for (const [top, h] of keys) out.push(`<i class="hw" style="${at};top:${top}px;height:${h}px;transform:translateZ(${-z}px);filter:brightness(${(lit * (z === 14 || z === 30 ? 0.7 : 1.08)).toFixed(3)})"></i>`);
  }
  return out.join("");
}

async function phoneHtml(buf, side) {
  const top = await topColour(buf), P = POSE[side];
  const foot = await topColour(await sharp(buf).extract({ left: 0, top: (SCREEN.h - 10) * SCREEN.scale, width: SCREEN.w * SCREEN.scale, height: 10 * SCREEN.scale }).toBuffer());
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;background:transparent}
  body{width:${TODAY_SIZE.w}px;height:${TODAY_SIZE.h}px;position:relative;overflow:hidden;font-family:"Segoe UI",system-ui,sans-serif}
  .at{position:absolute;left:${P.x}px;top:${P.y}px;width:0;height:0}
  .sh{position:absolute;left:${-W / 2}px;top:${-H / 2}px;width:${W}px;height:${H}px;border-radius:70px}
  .sh1{transform:translate(20px,44px) rotate(${P.z}deg) scale(.86,.93);background:rgba(22,46,38,.42);filter:blur(30px)}
  .sh2{transform:translate(9px,17px) rotate(${P.z}deg) scale(.95,.975);background:rgba(16,34,28,.34);filter:blur(12px)}
  .st{position:absolute;left:0;top:0;perspective:2600px}
  .ph{position:absolute;left:${-W / 2}px;top:${-H / 2}px;width:${W}px;height:${H}px;transform-style:preserve-3d;transform:rotateZ(${P.z}deg) rotateX(${P.rx}deg) rotateY(${P.ry}deg)}
  .sl{position:absolute;inset:0;border-radius:66px;background:linear-gradient(176deg,#8f9296 0%,#6d7074 9%,#a9acb0 17%,#74777b 34%,#5d6064 52%,#83868a 70%,#55585c 88%,#7b7e82 100%)}
  .hw{position:absolute;width:7px;border-radius:2px;background:linear-gradient(180deg,#a2a5a9,#7a7d81 30%,#8b8e92 70%,#66696d)}
  .front{position:absolute;inset:0;border-radius:66px;padding:3.5px;box-sizing:border-box;background:linear-gradient(140deg,#d3d5d8 0%,#8b8e92 14%,#606367 38%,#9b9ea2 62%,#5a5d61 84%,#a9acb0 100%)}
  .glass{width:100%;height:100%;border-radius:62.5px;padding:10.5px;box-sizing:border-box;background:#060708;box-shadow:inset 0 0 0 1px #2a2d30}
  .screen{position:relative;width:${SCREEN.w}px;height:${SCREEN.h + SCREEN.bar}px;border-radius:52px;overflow:hidden;background:#fff}
  .screen img{position:absolute;left:0;top:${SCREEN.bar}px;display:block;width:${SCREEN.w}px;height:${SCREEN.h}px}
  .screen::after{content:"";position:absolute;inset:0;background:linear-gradient(112deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,.05) 21%,rgba(255,255,255,0) 21.2%)}
  .sb{position:absolute;left:0;right:0;top:0;height:${SCREEN.bar}px;display:flex;align-items:center;justify-content:space-between;padding:0 30px 2px 46px;box-sizing:border-box}
  .sb b{font-weight:600;font-size:16.5px;letter-spacing:-.01em}
  .sb-r{display:flex;align-items:center;gap:6px}
  .sb-sig{width:18px;height:12px}.sb-wifi{width:16px;height:12px}.sb-bat{width:26px;height:13px}
  .island{position:absolute;left:50%;top:11px;width:118px;height:34px;margin-left:-59px;border-radius:17px;background:#000}
  .home{position:absolute;left:50%;bottom:6px;width:134px;height:4.6px;margin-left:-67px;border-radius:3px;background:${foot.ink}}
  </style></head><body><div class="at"><i class="sh sh1"></i><i class="sh sh2"></i><div class="st"><div class="ph">${edge(side)}
  <div class="front"><div class="glass"><div class="screen">
    <div class="sb" style="background:${top.bg};color:${top.ink}"><b>${TIME}</b><span class="sb-r">${STATUS_ICONS(top.ink)}</span></div>
    <img src="data:image/png;base64,${buf.toString("base64")}" alt=""><i class="island"></i><i class="home"></i>
  </div></div></div></div></div></div></body></html>`;
}

/** One phone as a PNG at 3x on a transparent ground; side: "left" (the homeowner's) or "right" (Studio's). */
export async function phonePng(browser, buf, side) {
  const tab = await browser.newPage();
  await tab.setViewport({ width: TODAY_SIZE.w, height: TODAY_SIZE.h, deviceScaleFactor: 3 });
  await tab.setContent(await phoneHtml(buf, side), { waitUntil: "load" });
  const png = await tab.screenshot({ omitBackground: true, type: "png" });
  await tab.close();
  // the picture's outermost pixels must be clear, or its box would show on the page
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let most = 0;
  for (let x = 0; x < info.width; x++) for (const y of [0, info.height - 1]) most = Math.max(most, data[(y * info.width + x) * 4 + 3]);
  for (let y = 0; y < info.height; y++) for (const x of [0, info.width - 1]) most = Math.max(most, data[(y * info.width + x) * 4 + 3]);
  if (most > 2) throw new Error(`the shadow reaches the picture's edge (alpha ${most})`);
  return png;
}

export async function openChrome() {
  const chrome = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"].find((p) => fs.existsSync(p));
  return puppeteer.launch({ executablePath: process.env.CHROME_PATH || chrome, headless: true, args: ["--no-sandbox"] });
}

async function main() {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: node scripts/today-photo.mjs <folder with the captures>"); process.exit(1); }
  fs.mkdirSync(path.join(ROOT, TODAY_DIR), { recursive: true });
  const browser = await openChrome();
  try {
    await Promise.all(TODAY_NAMES.map(async (name) => {
      const png = await phonePng(browser, await screenOf(dir, name), sideOf(name));
      for (const w of TODAY_WIDTHS) {
        const out = path.join(ROOT, TODAY_DIR, `today-${name}-${w}`), img = sharp(png).resize({ width: w });
        await img.clone().avif({ quality: 62, effort: 5 }).toFile(out + ".avif");
        await img.clone().webp({ quality: 84, alphaQuality: 90, effort: 5 }).toFile(out + ".webp");
      }
      console.log("today-" + name);
    }));
  } finally { await browser.close(); }
}

export { screenOf };
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
