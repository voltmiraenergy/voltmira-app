// Journey 6: the homepage. The first screen shows the whole job (the headline, the form and its button) without scrolling; both tools work from the page; the
// navigation, language menu and phone menu work; every reveal opens, every image loads; and at six widths in three languages nothing overflows, nothing is
// blocked by the page's security policy and nothing logs an error.
import { launch, newPage, BASE, sleep, shot, click, ok, text, cspViolations, noOverflow } from "./lib.mjs";

const PATH = { ro: "/", en: "/en", ru: "/ru" };
const WIDTHS = [320, 390, 768, 1024, 1440, 1920];
const browser = await launch();
const page = await newPage(browser, { width: 1440, height: 900 });

// Text cut off by the box that holds it: a card with overflow hidden hides what does not fit and the page still "has no horizontal overflow".
// Every visible text run is measured against its nearest clipping ancestor (and the window); a field's own scrolling text and an
// intentional ellipsis are left alone.
async function clippedText() {
  return page.evaluate(() => {
    const out = [];
    const clipOf = (el) => { for (let a = el; a && a !== document.documentElement; a = a.parentElement) { const cs = getComputedStyle(a); if (cs.overflowX !== "visible" || cs.overflowY !== "visible") return a; } return null; };
    const walker = document.createTreeWalker(document.querySelector("main") || document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.nodeValue.replace(/s+/g, " ").trim();
      if (!t) continue;
      const p = n.parentElement;
      if (!p || p.closest("script,style,noscript,option,select,textarea,input,svg,[hidden],.sr,.sr-only,.skip")) continue;
      const cs = getComputedStyle(p);
      if (cs.visibility === "hidden" || cs.display === "none" || cs.textOverflow === "ellipsis") continue;
      const clip = clipOf(p);
      if (clip) { const cr = clip.getBoundingClientRect(); if (cr.width <= 2 || cr.height <= 2 || getComputedStyle(clip).textOverflow === "ellipsis") continue; }
      const range = document.createRange(); range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (r.width < 1 || r.height < 1) continue;
        const box = clip ? clip.getBoundingClientRect() : { left: 0, right: window.innerWidth };
        const left = Math.max(box.left, 0), right = Math.min(box.right, window.innerWidth);
        if (r.right > right + 1.5 || r.left < left - 1.5) { out.push(`${p.tagName.toLowerCase()}.${String(p.className).slice(0, 20)} "${t.slice(0, 28)}" ${Math.round(r.left)}-${Math.round(r.right)} in ${Math.round(left)}-${Math.round(right)}`); break; }
      }
      if (out.length >= 6) break;
    }
    // a label wider than its own button or pill spills out of it, with nothing to clip it
    for (const b of document.querySelectorAll("main .btn, main .pill, main .chk, header .btn, footer .btn")) {
      if (b.getClientRects().length && b.scrollWidth > b.clientWidth + 1.5) out.push(`${b.tagName.toLowerCase()}.${String(b.className).slice(0, 20)} "${b.textContent.replace(/\s+/g, " ").trim().slice(0, 28)}" content ${b.scrollWidth} in ${b.clientWidth}`);
    }
    return out;
  });
}

// A smooth scroll down a long page takes a couple of seconds: wait until the page has stopped moving (three equal readings in a row), not for a fixed time and not
// for "close enough", which is only the first frame that crosses the limit.
async function settled() {
  await page.evaluate(() => new Promise((done) => {
    let last = -1, same = 0;
    const tick = () => { const y = Math.round(window.scrollY); same = y === last ? same + 1 : 0; last = y; if (same >= 3) done(); else setTimeout(tick, 180); };
    setTimeout(tick, 250);
    setTimeout(done, 9000);
  }));
}

async function scrollThrough() {
  const total = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < total; y += 450) { await page.evaluate((yy) => window.scrollTo(0, yy), y); await sleep(40); }
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(250);
}

try {
  // ---------------- the first screen, at the sizes people really have
  for (const [w, h] of [[1440, 900], [1280, 720], [1024, 768], [768, 1024], [390, 844], [320, 700]]) {
    await page.setViewport({ width: w, height: h });
    await page.goto(BASE + PATH.en, { waitUntil: "networkidle2", timeout: 90000 });
    const box = await page.$eval("#ckRun", (b) => { const r = b.getBoundingClientRect(); return { bottom: r.bottom, h: r.height, w: r.width }; });
    ok(`first screen at ${w}x${h}: the button that starts the estimate is on it, whole`, box.bottom <= h && box.h >= 44, `bottom ${Math.round(box.bottom)} of ${h}`);
    const h1 = await page.$eval("h1", (n) => { const r = n.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(n).lineHeight); return { lines: Math.round(r.height / lh), top: r.top }; });
    ok(`first screen at ${w}x${h}: the headline is there and at most three lines`, h1.lines >= 1 && h1.lines <= 3 && h1.top < h, `${h1.lines} lines`);
  }

  // ---------------- the estimate, from the first screen
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + PATH.en, { waitUntil: "networkidle2", timeout: 90000 });
  ok("the example is shown before anything is typed, and says it is an example", (await text(page, "#shTag")) === "Example roof" && (await text(page, "#pkTag")) === "Example roof" && !(await page.$eval("#esNote", (n) => n.hidden)));
  await page.focus("#ckAddr");
  await sleep(150);
  const sel = await page.$eval("#ckAddr", (i) => [i.selectionStart, i.selectionEnd, i.value.length]);
  ok("focusing the field that still holds the example selects it, so typing replaces it", sel[0] === 0 && sel[1] === sel[2] && sel[2] > 5, sel.join(","));
  await page.$eval("#ckMore", (d) => { d.open = false; });
  await click(page, "#ckMore summary");
  ok("the optional roof details open", await page.$eval("#ckMore", (d) => d.open) && !!(await page.$("#ckDir")) && !!(await page.$("#ckTilt")));
  await click(page, "#ckMore summary");
  await click(page, "#ckRun");
  await page.waitForFunction(() => document.querySelector("#shTag") && document.querySelector("#shTag").classList.contains("live"), { timeout: 90000 });
  ok("the estimate runs on the real engine and the report becomes the person's own", (await text(page, "#shTag")) === "Your roof" && (await text(page, "#pkTag")) === "Your roof");
  ok("the card over the photo shows the same figures as the report", (await text(page, "#pkKw")) === (await text(page, "#shKw")) && (await text(page, "#pkProd")) === (await text(page, "#shProd")) && (await text(page, "#pkPay")) === (await text(page, "#shExp")));
  ok("the 'this is an example' note is gone", await page.$eval("#esNote", (n) => n.hidden));
  await sleep(1200);
  const y = await page.$eval("#estimate", (s) => s.getBoundingClientRect().top);
  ok("the page moved to the answer", y > -120 && y < 160, `report top at ${Math.round(y)}px`);
  ok("the report has its figures, its three scenarios and three sizes", (await page.$$eval(".kpi b", (b) => b.map((x) => x.textContent.trim()).filter(Boolean))).length === 4 && (await page.$$(".scale-dot")).length === 3 && (await page.$$("#shOpts .opt-r:not(.opt-head):not(.opt-none)")).length === 3);
  await shot(page, "j6_estimate_live", false);

  // ---------------- the offer check
  await page.evaluate(() => document.querySelector("#verify").scrollIntoView());
  await sleep(500);
  const chip = await page.$("#vfS_warranty");
  const before = await page.$eval("#vfS_warranty", (c) => c.checked);
  await page.$eval("#vfS_warranty", (c) => c.closest("label").click());
  ok("a chip toggles what the offer states", (await page.$eval("#vfS_warranty", (c) => c.checked)) === !before && !!chip);
  await click(page, "#vfRun");
  await page.waitForFunction(() => document.querySelector("#vfTag") && document.querySelector("#vfTag").classList.contains("live"), { timeout: 90000 });
  ok("the offer check answers on its own four questions, with questions to ask", (await page.$$("#vfCards .vc")).length === 4 && (await page.$$("#vfQ li")).length >= 3);
  ok("each answer carries its verdict", (await page.$$eval("#vfCards .vc .pill", (p) => p.length)) === 4);
  await shot(page, "j6_verify_live", false);

  // ---------------- navigation, language, the phone menu, the reveals, the images
  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + PATH.en, { waitUntil: "networkidle2" });
  await click(page, '.nav-links a[href="#method"]');
  await settled();
  ok("a navigation link scrolls to its section and lands it just under the bar", Math.abs(await page.$eval("#method", (s) => s.getBoundingClientRect().top)) < 140);
  ok("the navigation shows where you are", (await page.$eval('.nav-links a[href="#method"]', (a) => a.getAttribute("aria-current"))) === "true");
  ok("the navigation takes a background once the page has moved", await page.$eval("#siteNav", (n) => n.classList.contains("scrolled")));
  await click(page, "#langBtn");
  await sleep(300);
  ok("the language menu opens with the three languages", (await page.$$eval("#langMenu .lang-opt", (o) => o.map((x) => x.getAttribute("data-lang")))).join(",") === "ro,en,ru");
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), page.$eval('#langMenu .lang-opt[data-lang="ro"]', (o) => o.click())]);
  ok("choosing Romanian opens the Romanian page", new URL(page.url()).pathname === "/" && (await page.evaluate(() => document.documentElement.lang)) === "ro");

  await page.setViewport({ width: 390, height: 844 });
  await page.goto(BASE + PATH.en, { waitUntil: "networkidle2" });
  ok("on a phone the links are behind the menu button", !(await page.$eval("#navLinks", (n) => n.getClientRects().length > 0)));
  await click(page, "#burger");
  await sleep(250);
  ok("the menu button opens them", await page.$eval("#navLinks", (n) => n.getClientRects().length > 0));
  await click(page, '#navLinks a[href="#pricing"]');
  await settled();
  const menuShown = await page.$eval("#navLinks", (n) => n.getClientRects().length > 0), at = await page.$eval("#pricing", (s) => s.getBoundingClientRect().top);
  const navH = await page.$eval("#siteNav", (n) => n.getBoundingClientRect().height);
  ok("choosing one closes the menu and lands the section just under the bar", !menuShown && at >= 0 && at <= navH + 40, `menu ${menuShown ? "still open" : "closed"}, section at ${Math.round(at)}px, bar ${Math.round(navH)}px`);

  await page.setViewport({ width: 1440, height: 900 });
  await page.goto(BASE + PATH.en, { waitUntil: "networkidle2" });
  await scrollThrough();
  const hidden = await page.$$eval(".rv:not(.in)", (n) => n.length);
  ok("every section that fades in has done so after scrolling through the page", hidden === 0, `${hidden} still hidden`);
  const broken = await page.$$eval("img", (imgs) => imgs.filter((i) => i.complete === false || (i.complete && i.naturalWidth === 0)).map((i) => i.getAttribute("src")));
  ok("every image on the page loaded", broken.length === 0, broken.join(", "));

  // nothing jumps while the page loads and is read: the images reserve their space (a lazy image of the wrong shape moved the page by 50px once)
  for (const w of [390, 1440]) {
    await page.setViewport({ width: w, height: 900 });
    await page.evaluateOnNewDocument(() => { window.__cls = 0; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch (e) {} });
    await page.goto(BASE + PATH.en, { waitUntil: "networkidle2" });
    await scrollThrough();
    await sleep(600);
    const cls = await page.evaluate(() => window.__cls || 0);
    ok(`no layout shift while the page loads and is read at ${w}px (cumulative ${cls.toFixed(3)}, limit 0.1)`, cls < 0.1);
  }

  // ---------------- six widths, three languages
  const bad = [], cutOff = [];
  for (const lang of ["ro", "en", "ru"]) {
    for (const w of WIDTHS) {
      await page.setViewport({ width: w, height: 900 });
      await page.goto(BASE + PATH[lang], { waitUntil: "networkidle2", timeout: 90000 });
      await scrollThrough();
      const fits = await noOverflow(page);
      const wide = await page.evaluate(() => { const out = []; for (const n of document.querySelectorAll("main *, header *, footer *")) { const r = n.getBoundingClientRect(); if (r.width > 0 && r.right > window.innerWidth + 1 && getComputedStyle(n).position !== "fixed" && !n.closest(".roof, .final, .lang-menu, .opt-head, svg")) out.push(n.tagName.toLowerCase() + "." + String(n.className).slice(0, 24)); } return out.slice(0, 3); });
      if (!fits || wide.length) bad.push(`${lang}@${w} ${wide.join(",")}`);
      const cut = await clippedText();
      if (cut.length) cutOff.push(`${lang}@${w} ${cut.slice(0, 3).join(" ; ")}`);
    }
  }
  console.log(`checked ${3 * WIDTHS.length} page views`);
  ok("no page overflows horizontally at any width, in any language", bad.length === 0, bad.join(" | "));
  ok("no text is cut off by the box that holds it, at any width, in any language", cutOff.length === 0, cutOff.slice(0, 4).join(" | "));
  const csp = await cspViolations(page);
  ok("no security-policy violation", csp.length === 0, csp.join(" | "));
  const real = page.problems.filter((p) => !/favicon/.test(p));
  ok("no console error, page error or failed request", real.length === 0, real.slice(0, 6).join(" | "));
} catch (e) {
  console.log("ERROR " + e.message);
  await shot(page, "j6_error", false).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
