// Journey 7: the sun on the homepage (design v11). The sun is where it really is in Moldova at the visitor's moment (whatever their own time zone), and it moves when
// it is dragged, with the keyboard, with the date chips and the slider; the instrument's numbers are the real PVGIS table's; an estimate switches everything to the
// visitor's own roof; at night the page says so; with reduced motion nothing animates; with JavaScript off the question still appears by itself; nothing jumps while
// the first screen loads; and nothing logs an error. The clock is set with a Date override, so the same checks run at midsummer noon, in the night and in winter.
import { launch, newPage, BASE, sleep, click, ok, text } from "./lib.mjs";

const browser = await launch();
const mins = (t) => { const m = /(\d+):(\d+)/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };
const num = (t) => parseFloat(String(t || "").replace(",", "."));

/** A page whose clock is set to an instant (UTC) before any script runs. */
async function pageAt(iso, size = { width: 1440, height: 900 }, opts = {}) {
  const page = await newPage(browser, size);
  if (opts.reducedMotion) await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  await page.evaluateOnNewDocument((isoStr) => {
    const Real = Date, fixed = new Real(isoStr).getTime(), t0 = Real.now();
    const nowFake = () => fixed + (Real.now() - t0);
    class FakeDate extends Real { constructor(...a) { if (a.length === 0) super(nowFake()); else super(...a); } static now() { return nowFake(); } }
    window.Date = FakeDate;
    // layout shifts of the first screen
    window.__cls = 0;
    try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; }).observe({ type: "layout-shift", buffered: true }); } catch (err) { /* ignore */ }
  }, iso);
  return page;
}
const open = async (page, path) => { await page.goto(BASE + path, { waitUntil: "networkidle2", timeout: 90000 }); await sleep(2600); };

try {
  // ================================================== midsummer noon
  const page = await pageAt("2026-06-21T10:00:00Z");
  await open(page, "/en");
  const t0 = await text(page, "#rdTime");
  ok("the hero shows the time in Moldova (13:00 at midsummer noon, whatever the visitor's own time zone)", t0 === "13:00", t0);
  const el0 = await text(page, "#rdEl");
  ok("the sun stands about 66 degrees high at midsummer noon in Chișinău", /6[5-6]°/.test(el0), el0);
  ok("nothing jumped while the first screen loaded", (await page.evaluate(() => window.__cls)) < 0.02, `cumulative ${(await page.evaluate(() => window.__cls)).toFixed(3)}`);

  const box = await page.$eval("#stageSun", (e) => { const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  await page.mouse.move(box.x, box.y); await page.mouse.down(); await page.mouse.move(box.x - 260, box.y + 60, { steps: 8 }); await page.mouse.up();
  await sleep(300);
  const t1 = await text(page, "#rdTime");
  ok("dragging the sun toward the east makes it earlier in the day", mins(t1) < mins(t0) - 60, `${t0} -> ${t1}`);
  await page.focus("#stageSun");
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await sleep(250);
  const t2 = await text(page, "#rdTime");
  ok("three presses of the right arrow move the sun 30 minutes later", Math.abs(mins(t2) - mins(t1) - 30) <= 2, `${t1} -> ${t2}`);
  await page.keyboard.press("Home"); await sleep(250);
  ok("Home puts the sun at sunrise, before 05:30 at midsummer", mins(await text(page, "#rdTime")) < 330);
  ok("at sunrise the page says the sun is on the horizon (not below it), in the readout and for a screen reader", /On the horizon/.test(await text(page, "#rdEl")) && /On the horizon/.test(await page.$eval("#stageSun", (e) => e.getAttribute("aria-valuetext"))), `${await text(page, "#rdTime")}, ${await text(page, "#rdEl")}`);
  await page.keyboard.press("End"); await sleep(250);
  ok("End puts the sun at sunset, after 20:45, and it is on the horizon there too", mins(await text(page, "#rdTime")) > 20 * 60 + 45 && /On the horizon/.test(await text(page, "#rdEl")), `${await text(page, "#rdTime")}, ${await text(page, "#rdEl")}`);
  await page.keyboard.press("Home"); await sleep(250);
  const aria = await page.$eval("#stageSun", (e) => ({ role: e.getAttribute("role"), text: e.getAttribute("aria-valuetext"), label: e.getAttribute("aria-label") }));
  ok("the sun is a slider with a name and its value in words, for a screen reader", aria.role === "slider" && /\d+:\d\d/.test(aria.text) && (aria.label || "").length > 10, JSON.stringify(aria));

  // ---- the instrument
  await page.evaluate(() => document.querySelector("#sun").scrollIntoView());
  await sleep(900);
  const lenJun = await text(page, "#dlLen");
  await page.evaluate(() => [...document.querySelectorAll("#dialChips button")].find((b) => b.dataset.id === "dec").click());
  await sleep(500);
  const lenDec = await text(page, "#dlLen"), riseDec = await text(page, "#dlRise");
  ok("21 December: a day of about 8.5 hours with sunrise after 07:00", mins(lenDec) > 500 && mins(lenDec) < 530 && mins(riseDec) > 420, `${lenJun} -> ${lenDec}, sunrise ${riseDec}`);
  const dayDec = num(await text(page, "#dlDay"));
  await page.evaluate(() => [...document.querySelectorAll("#dialChips button")].find((b) => b.dataset.id === "jun").click());
  await sleep(500);
  const dayJun = num(await text(page, "#dlDay"));
  ok("a June day makes about 3.5 times what a December day makes, per kWp", dayJun / dayDec > 3.3 && dayJun / dayDec < 4.3, `${dayDec} kWh vs ${dayJun} kWh, ratio ${(dayJun / dayDec).toFixed(2)}`);
  await page.$eval("#dialT", (s) => { s.value = String((+s.min + +s.max) / 2); s.dispatchEvent(new Event("input", { bubbles: true })); });
  await sleep(300);
  const nowKw = num(await text(page, "#dlNow"));
  ok("at solar noon in June 1 kWp averages between 0.5 and 0.9 kW (16 years of real weather)", nowKw > 0.5 && nowKw < 0.9, String(nowKw));
  const bars = await page.$$eval("#dialMonths .mb", (b) => b.map((x) => [x.classList.contains("on"), x.querySelector("b").textContent]));
  ok("twelve months, the selected one marked, with PVGIS's own June figure (141) and December's (40)", bars.length === 12 && bars[5][0] && /141/.test(bars[5][1]) && /40/.test(bars[11][1]), JSON.stringify([bars[5], bars[11]]));
  const eu = await page.$$eval("#euBars .eu-row", (r) => r.map((x) => [x.classList.contains("md"), x.querySelector(".eu-v").textContent.replace(/\D/g, "")]));
  ok("the Europe bars show Chișinău at 1214 and Berlin at 1056, with three Moldovan towns marked", eu.length === 12 && eu.filter((r) => r[0]).length === 3 && eu.some((r) => r[1] === "1214") && eu.some((r) => r[1] === "1056"), JSON.stringify(eu.slice(0, 4)));

  // ---- the X-ray
  await page.evaluate(() => document.querySelector("#xray").scrollIntoView());
  const walked = await page.waitForFunction(() => document.querySelectorAll(".xr-note.on").length === 1, { timeout: 8000 }).then(() => true, () => false);
  ok("scrolled into view, the X-ray walks through its notes by itself (one note lit at a time)", walked);
  await page.hover('.xr-note[data-f="2"]'); await sleep(350);
  const on = await page.$$eval(".xr-line.on dt", (d) => d.map((x) => x.textContent.trim()));
  ok("pointing at note 2 lights the line it is about (the promised production)", on.length === 1 && /production/i.test(on[0]), JSON.stringify(on));

  // ---- an estimate switches everything to the visitor's own roof
  const setChisinau = await text(page, "#dlSet");            // 21 June, Chișinău: the instrument is still on its default place
  await page.evaluate(() => window.scrollTo(0, 0)); await sleep(500);
  await page.evaluate(() => { const i = document.querySelector("#ckAddr"); i.focus(); i.select(); });
  await page.type("#ckAddr", "Strada Mihai Eminescu 12, Bălți");
  await click(page, "#ckRun");
  await page.waitForFunction(() => document.querySelector("#shTag") && document.querySelector("#shTag").classList.contains("live"), { timeout: 90000 });
  await sleep(900);
  ok("the hero says it is showing the visitor's address, not Chișinău", /your address/i.test(await text(page, "#rdPlace")), await text(page, "#rdPlace"));
  ok("the instrument says its curve is scaled to the visitor's own roof", /your own roof/i.test(await text(page, "#dialNote")));
  await page.evaluate(() => document.querySelector("#sun").scrollIntoView()); await sleep(700);
  const setBalti = await text(page, "#dlSet");
  const later = mins(setBalti) - mins(setChisinau);
  ok("sunset is for Bălți's own coordinates: 3 to 12 minutes after Chișinău's on the same day (further north and west)", later >= 3 && later <= 12, `${setChisinau} in Chișinău, ${setBalti} in Bălți`);
  const real = page.problems.filter((p) => !/favicon/.test(p));
  ok("no console error, page error or failed request", real.length === 0, real.slice(0, 4).join(" | "));
  await page.close();

  // ================================================== night, in Romanian
  const night = await pageAt("2026-11-09T01:30:00Z");       // 03:30 in Moldova
  await open(night, "/");
  const nt = await text(night, "#rdEl");
  const riseAt = mins((/(\d{1,2}:\d\d)/.exec(nt) || [])[1]);
  ok("at night the page says so, in Romanian, and when the sun rises (about 07:00 in Chișinău on 9 November)", /noapte/i.test(nt) && riseAt > 6 * 60 + 40 && riseAt < 7 * 60 + 20, nt);
  const waits = mins(await text(night, "#rdTime"));
  ok("the sun waits a little above the horizon after sunrise, not at some default", Math.abs(waits - riseAt - 28) <= 1, `sunrise ${nt}, the sun waits at ${await text(night, "#rdTime")}`);
  await night.evaluate(() => document.querySelector("#sun").scrollIntoView()); await sleep(800);
  const chips = await night.$$eval("#dialChips button", (b) => b.map((x) => x.textContent.trim()));
  ok("the date chips are written in Romanian (Azi, 21 decembrie, 21 iunie)", chips[0] === "Azi" && chips.some((c) => /decembrie/.test(c)) && chips.some((c) => /iunie/.test(c)), chips.join(" | "));
  const months = await night.$$eval("#dialMonths .mb span", (s) => s.map((x) => x.textContent.trim().toLowerCase()));
  ok("the months are Romanian", months[0].startsWith("ian") && months[5].startsWith("iun"), months.join(","));
  ok("the winter arc is lower and the November day is short (about 9 hours), as it really is", mins(await text(night, "#dlLen")) < 10 * 60, await text(night, "#dlLen"));
  const nreal = night.problems.filter((p) => !/favicon/.test(p));
  ok("no console error at night either", nreal.length === 0, nreal.slice(0, 3).join(" | "));
  await night.close();

  // ================================================== reduced motion: nothing animates, everything is where it belongs
  const calm = await pageAt("2026-06-21T10:00:00Z", { width: 1440, height: 900 }, { reducedMotion: true });
  await calm.goto(BASE + "/en", { waitUntil: "networkidle2", timeout: 90000 });
  const readyCalm = await calm.waitForFunction(() => document.querySelector("#discover").classList.contains("ready"), { timeout: 3000 }).then(() => true, () => false);
  ok("with reduced motion the page is ready within 3 seconds, and the sun is already in place", readyCalm && (await text(calm, "#rdTime")) === "13:00");
  const anim = await calm.evaluate(() => [...document.querySelectorAll(".eu-b i, .stage-hint, .xr-note, .xr-line")].every((e) => getComputedStyle(e).transitionDuration.split(",").every((d) => parseFloat(d) === 0)));
  ok("with reduced motion the bars, the hint and the notes do not transition", anim);
  const barsFull = await calm.$$eval(".eu-b i", (b) => b.every((i) => getComputedStyle(i).transform === "none" || /^matrix\(1,/.test(getComputedStyle(i).transform)));
  ok("with reduced motion the Europe bars are drawn at once, not parked at zero length", barsFull);
  await calm.close();

  // ================================================== JavaScript off: the question still appears by itself
  const dead = await newPage(browser, { width: 1440, height: 900 });
  await dead.setJavaScriptEnabled(false);
  await dead.goto(BASE + "/en", { waitUntil: "networkidle2", timeout: 90000 });
  await sleep(2600);
  const vis = await dead.evaluate(() => ({ copy: getComputedStyle(document.querySelector(".stage-in")).visibility, bg: getComputedStyle(document.querySelector(".stage-bg")).opacity, run: !!document.querySelector("#ckRun"), h1: (document.querySelector("h1") || {}).textContent }));
  ok("with JavaScript off the headline and the form appear after a moment on their own, over the photograph", vis.copy === "visible" && +vis.bg === 1 && vis.run && /sun costs nothing/i.test(vis.h1 || ""), JSON.stringify(vis));
  await dead.close();

  // ================================================== a phone
  const phone = await pageAt("2026-06-21T05:30:00Z", { width: 390, height: 844 });
  await open(phone, "/en");
  const btn = await phone.$eval("#ckRun", (b) => Math.round(b.getBoundingClientRect().bottom));
  ok("on a phone the sky, the sun and the estimate button are all on the first screen", btn <= 844 && (await text(phone, "#rdTime")) === "08:30", `button ends at ${btn} of 844`);
  ok("nothing jumped while the phone's first screen loaded", (await phone.evaluate(() => window.__cls)) < 0.02, `cumulative ${(await phone.evaluate(() => window.__cls)).toFixed(3)}`);
  const xrH = await phone.$eval("#xray", (e) => Math.round(e.getBoundingClientRect().height));
  await phone.evaluate(() => document.querySelector("#xray").scrollIntoView());
  const walkedPhone = await phone.waitForFunction(() => document.querySelectorAll(".xr-note.on").length === 1, { timeout: 8000 }).then(() => true, () => false);
  ok("on a phone the X-ray also walks through its notes by itself once it is on screen", walkedPhone, `the X-ray is ${xrH}px tall`);
  await phone.close();
} catch (e) {
  console.log("ERROR " + e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
