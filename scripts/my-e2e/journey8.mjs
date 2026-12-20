// Journey 8: the home after the check (lib/my/home.js), in a real browser against the local look-alike. A property with a saved estimate and a
// saved offer check; a bill typed into the form and more months sent as the form would; production readings beside the offer's promise, with
// the month's sun looked up; the home file filled from the checked offer and an entry changed; the installer's questions marked and answered;
// a second check of the same offer compared with the first; the dashboard's "coming up". Then every page in three languages at three widths.
import fs from "node:fs";
import { launch, newPage, BASE, sleep, mailCode, shot, click, type, ok, text, waitText, cspViolations, noOverflow, DEMO_DATA, settled } from "./lib.mjs";

const demos = JSON.parse(fs.readFileSync(DEMO_DATA, "utf8"));
const demo = demos.find((x) => x.id === "home");
const email = `journey8.${Date.now() % 100000}@example.test`;
const browser = await launch();
const page = await newPage(browser, { width: 1440, height: 900 });

/** Click the first visible, enabled element matching `sel` whose text matches `re`. */
async function clickText(sel, re) {
  await page.waitForFunction((s, src) => [...document.querySelectorAll(s)].some((n) => new RegExp(src).test(n.textContent) && !n.disabled && n.getClientRects().length > 0), { timeout: 30000 }, sel, re.source);
  await page.$$eval(sel, (nodes, src) => { const n = nodes.find((x) => new RegExp(src).test(x.textContent) && !x.disabled && x.getClientRects().length > 0); n.click(); }, re.source);
}
const count = (sel) => page.$$eval(sel, (n) => n.length).catch(() => 0);
const go = async (path) => { await page.goto(BASE + path, { waitUntil: "networkidle2", timeout: 90000 }); await settled(page); };
const setLang = (l) => page.evaluate(async (x) => { await fetch("/api/my/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: x }) }); }, l);
const inDays = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

try {
  await go("/my/login?next=%2Fmy");
  await type(page, "input[type=email]", email);
  await click(page, "form button[type=submit]");
  await page.waitForSelector("input[name=code]", { visible: true, timeout: 30000 });
  await sleep(700);
  await type(page, "input[name=code]", mailCode(email));
  await click(page, "form button[type=submit]");
  await page.waitForFunction(() => location.pathname === "/my", { timeout: 30000 });
  await settled(page);
  await setLang("en");

  // A signed estimate, when the app's signing secret is given (E2E_SIGNING_SECRET): the same shape the estimate route answers with, signed here,
  // so the run does not call /api/estimate (which reads the installer database's sun cache and nearby systems). Without the secret, the real route.
  let fixture = null;
  if (process.env.E2E_SIGNING_SECRET) {
    const { attest } = await import("../../lib/my/attest.js");
    const result = {
      location: "Bulevardul Ștefan cel Mare 1, Chișinău", market: "MD", currency: "MDL", recommendedKw: 5.5, annualConsKwh: 7000, prodKwh: 7060,
      monthlyKwh: [215, 330, 555, 740, 880, 925, 960, 880, 650, 465, 260, 200], lat: 47.0245, lon: 28.8323,
      cost: { local: 114345, eur: 5775 }, annualSavings: { local: 17300, eur: 874 }, payback: { pess: 7.4, expc: 6.6, opti: 5.9 }, confidence: { level: "fair", points: 3 },
      evidence: { asOf: "2026-12-20", sun: { source: "PVGIS", api: "5.2", db: "PVGIS-SARAH3", years: "2005-2023" }, tariff: { scheme: "Net billing", retail: 2.7, export: 2.51, currency: "MDL" }, selfUse: { pct: 36 }, model: { name: "flows", calc: "2026-11-05.1" }, bands: {}, cost: {}, consumption: {} },
    };
    const inputs = { address: result.location, kwh: 580, country: "MD", angle: 35, aspect: 0 };
    fixture = { attest: attest({ kind: "discover", inputs, result, method: { econ: "2026-11-05.1", asOf: "2026-12-20" } }, { secret: process.env.E2E_SIGNING_SECRET }), result };
  }
  // a property, its Discover estimate and its offer check, saved as the pages save them (the engine's own signed answers)
  const made = await page.evaluate(async (d, fx) => {
    const post = (u, b) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json() }));
    const p = await post("/api/my/properties", { name: "Casa din Chișinău", category: "residential", location: d.check.address, annualKwh: "7000", roofAngle: "35", roofAspect: "0", operator: "premier" });
    let est = fx;
    if (!est) { const e = await (await fetch("/api/estimate?address=" + encodeURIComponent(d.check.address) + "&kwh=580&country=MD&angle=35&aspect=0")).json(); const { attest, ...result } = e; est = { attest, result }; }
    const s1 = await post("/api/my/analyses", { attest: est.attest, result: est.result, propertyId: p.j.id });
    const v0 = await post("/api/offer-assess", { offer: d.offer, site: { market: "MD", operator: d.check.operator, kind: d.check.kind, address: d.check.address, aspect: Number(d.check.dir), angle: Number(d.check.tilt) }, use: { kwhYear: d.check.use }, lang: "en" });
    const v = await post("/api/my/analyses", { attest: v0.j.attest, result: { assessment: v0.j.assessment, notices: v0.j.notices }, propertyId: p.j.id });
    return { p: p.j.id, d: s1.j.id, v: v.j.id, st: [p.s, s1.s, v0.s, v.s], q: (v0.j.assessment && v0.j.assessment.questions || []).length };
  }, demo, fixture);
  console.log("ESTIMATE", fixture ? "signed fixture (E2E_SIGNING_SECRET)" : "the real /api/estimate");
  ok("a property, its estimate and its offer check were saved", made.st.join(",") === "201,201,200,201", JSON.stringify(made));

  // 5a. a bill through the form (the month field already holds last month)
  await go(`/my/properties/${made.p}`);
  ok("the property page has the bills, the production and the home file", (await count("#hb-h")) + (await count("#pp-h")) + (await count("#hf-h")) === 3);
  await type(page, "#hb-kwh", "412,5");
  await type(page, "#hb-amount", "1 113,75");
  await click(page, "section[aria-labelledby=hb-h] button[type=submit]");
  ok("the bill is saved", !!(await waitText(page, "section[aria-labelledby=hb-h] .msg", /Saved/)));
  await page.waitForSelector("section[aria-labelledby=hb-h] tbody tr", { timeout: 20000 });
  ok("the bill shows with its own price (2.70 MDL per kWh)", /2\.70 MDL/.test(await text(page, "section[aria-labelledby=hb-h] tbody tr")), await text(page, "section[aria-labelledby=hb-h] tbody tr"));
  // a bill with a bad figure is named by its field (the server's 400 for it is expected; nothing else may go wrong)
  const before = page.problems.length;
  await type(page, "#hb-kwh", "-5");
  await type(page, "#hb-amount", "abc");
  await click(page, "section[aria-labelledby=hb-h] button[type=submit]");
  ok("a bad bill is refused field by field", !!(await waitText(page, "#hb-kwh-e", /.+/)) && !!(await waitText(page, "#hb-amount-e", /.+/)));
  const refused = page.problems.splice(before);
  ok("the refused bill caused only its own 400", refused.length > 0 && refused.every((p) => /\/bills\b/.test(p) && /400/.test(p)), refused.join(" | "));

  // more months, sent as the form sends them; production readings for the same months
  const sent = await page.evaluate(async (pid) => {
    const post = (u, b) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.status);
    const out = [];
    for (const [m, kwh, amount] of [["2026-07", 520, 1404], ["2026-08", 560, 1512], ["2026-09", 470, 1269], ["2026-10", 500, 1350]]) out.push(await post(`/api/my/properties/${pid}/bills`, { month: m, kwh, amount, currency: "MDL" }));
    for (const [m, kwh] of [["2026-06", 1010], ["2026-07", 1080], ["2026-08", 990], ["2026-09", 720], ["2026-10", 480], ["2026-11", 250]]) out.push(await post(`/api/my/properties/${pid}/readings`, { month: m, kwh }));
    return out;
  }, made.p);
  ok("four more bills and six readings were saved", sent.every((s) => s === 201), sent.join(","));
  await go(`/my/properties/${made.p}`);
  ok("five bills in the table", (await count("section[aria-labelledby=hb-h] tbody tr")) === 5);
  ok("the bills are summed in one currency", /Months with a bill: 5/.test(await text(page, "section[aria-labelledby=hb-h] .home-sum")), await text(page, "section[aria-labelledby=hb-h] .home-sum"));
  const solar = await text(page, "section[aria-labelledby=hb-h] .home-note");
  ok("what the saved estimate's panels would have covered, said to be an estimate", /Going by the estimate/.test(solar || "") && /not a measurement/.test(solar || ""), solar);

  // 5b. the readings beside the promise; the month's sun looked up after the page drew
  const pp = await text(page, "section[aria-labelledby=pp-h]");
  ok("the offer's promise is stated (8,300 kWh a year)", /promises 8,300 kWh a year/.test(pp || ""));
  ok("six months in the production table", (await count("section[aria-labelledby=pp-h] tbody tr")) === 6);
  const sunNote = await waitText(page, "section[aria-labelledby=pp-h] .home-notes", /NASA POWER measured|could not be fetched|do not know where/, 60000);
  ok("the month's sun is looked up, or the page says why not", !!sunNote, sunNote);
  const sunCells = await page.$$eval("section[aria-labelledby=pp-h] tbody tr td:nth-child(4)", (n) => n.map((x) => x.textContent.trim()));
  console.log("SUN", sunNote && sunNote.slice(0, 90), "|", sunCells.join(" ; "));
  const gaps = await page.$$eval("section[aria-labelledby=pp-h] tbody tr td:nth-child(6)", (n) => n.map((x) => x.textContent.trim()));
  ok("each month's difference is said in words, never as a fault", gaps.every((g) => /in line with the promise|% below|% above/.test(g)), gaps.join(" ; "));
  await shot(page, "h8_property_en_1440");

  // 5c. the home file from the checked offer, then one entry given a serial and a warranty ending in 40 days
  await clickText("section[aria-labelledby=hf-h] button", /Take the equipment from the checked offer/);
  ok("the offer's equipment is added", !!(await waitText(page, "section[aria-labelledby=hf-h] > .msg", /equipment was added/, 30000)));
  await page.waitForFunction(() => document.querySelectorAll(".home-item").length >= 3, { timeout: 20000 }).catch(() => {});
  const nItems = await count(".home-item");
  ok("the file holds the offer's panels, inverter, battery and mounting", nItems >= 3, String(nItems));
  await clickText(".home-item:first-child button", /^Edit$/);
  await page.waitForSelector(".home-item:first-child form", { visible: true });
  await page.$eval(".home-item:first-child input[name=serial]", (n) => { n.value = "JA2306141234"; });
  await page.$eval(".home-item:first-child input[name=warrantyUntil]", (n, d) => { n.value = d; }, inDays(40));
  await page.$eval(".home-item:first-child input[name=installedOn]", (n) => { n.value = "2026-04-10"; });
  await click(page, ".home-item:first-child form button[type=submit]");
  await page.waitForFunction(() => !document.querySelector(".home-item:first-child form"), { timeout: 20000 }).catch(() => {});
  const due = await waitText(page, ".home-item:first-child .home-due", /The warranty ends on/, 20000);
  ok("the entry shows its warranty ending soon", !!due, due);
  ok("the serial number is kept", /JA2306141234/.test(await text(page, ".home-item:first-child") || ""));

  // 5d. the questions of the check: mark one asked, then answered with a note; it is still so after a reload
  await go(`/my/analyses/${made.v}`);
  await page.waitForSelector("#iq-h", { timeout: 30000 });
  const nq = await count(".iq-q");
  ok("the check's questions are listed once each", nq > 0 && nq <= made.q, `${nq} of ${made.q}`);
  await clickText(".iq-q:first-child label.iq-st", /^Asked$/);
  ok("asked is saved", !!(await waitText(page, ".iq-q:first-child .msg", /Saved/)));
  await page.waitForFunction(() => { const i = document.querySelector(".iq-q:first-child input[value=asked]"); return i && i.checked && !i.closest("fieldset").disabled; }, { timeout: 20000 }).catch(() => {});
  await clickText(".iq-q:first-child label.iq-st", /^Answered$/);
  await page.waitForSelector(".iq-q:first-child textarea", { visible: true, timeout: 20000 });
  await type(page, ".iq-q:first-child textarea", "12 years on the inverter, 25 on the panels, in writing.");
  await clickText(".iq-q:first-child .iq-ans button", /Save the answer/);
  await page.waitForFunction(() => /Saved/.test((document.querySelector(".iq-q:first-child .msg") || {}).textContent || ""), { timeout: 20000 }).catch(() => {});
  await sleep(800);
  await go(`/my/analyses/${made.v}`);
  await page.waitForSelector("#iq-h", { timeout: 30000 });
  const kept = await page.evaluate(() => ({ answered: !!document.querySelector(".iq-q:first-child input[value=answered]:checked"), note: (document.querySelector(".iq-q:first-child textarea") || {}).value || "", tally: (document.querySelector("section[aria-labelledby=iq-h] .home-sum") || {}).textContent || "" }));
  ok("after a reload the question is answered, with the note", kept.answered && /12 years on the inverter/.test(kept.note), JSON.stringify(kept));
  ok("the tally counts it", /Answered: 1/.test(kept.tally), kept.tally);
  await shot(page, "h8_check_en_1440");

  // a second check of the same offer, its price corrected: the new check says what changed since the first
  const second = await page.evaluate(async (d, pid) => {
    const post = (u, b) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json() }));
    const offer = JSON.parse(JSON.stringify(d.offer));
    if (offer.stated && offer.stated.priceTotal) offer.stated.priceTotal.value = Math.round(Number(offer.stated.priceTotal.value) * 0.94);
    const v0 = await post("/api/offer-assess", { offer, site: { market: "MD", operator: d.check.operator, kind: d.check.kind, address: d.check.address, aspect: Number(d.check.dir), angle: Number(d.check.tilt) }, use: { kwhYear: d.check.use }, lang: "en" });
    const v = await post("/api/my/analyses", { attest: v0.j.attest, result: { assessment: v0.j.assessment, notices: v0.j.notices }, propertyId: pid });
    return { id: v.j.id, st: [v0.s, v.s] };
  }, demo, made.p);
  ok("the corrected offer was checked and saved", second.st.join(",") === "200,201", JSON.stringify(second));
  await go(`/my/analyses/${second.id}`);
  const changes = await waitText(page, "section[aria-labelledby=dc-h]", /What changed since the previous check/, 20000);
  ok("the second check says what changed since the first", !!changes && /was .*now/.test(changes), changes && changes.slice(0, 200));
  ok("the earlier check is one click away", (await count(`section[aria-labelledby=dc-h] a[href="/my/analyses/${made.v}"]`)) === 1);
  ok("the second check's questions start fresh", (await count(".iq-q input[value=answered]:checked")) === 0);

  // the dashboard: what is coming up
  await go("/my");
  const cu = await waitText(page, "section[aria-labelledby=cu-h]", /Coming up/, 20000);
  ok("the dashboard shows the warranty ending", /The warranty ends on/.test(cu || ""), cu);
  ok("the dashboard shows the questions still open", /Questions still open with the installer: \d+/.test(cu || ""));
  ok("the dashboard shows the last bill (November 2026)", /Last bill: November 2026/.test(cu || ""));
  await shot(page, "h8_dash_en_1440");

  // every page in three languages, at three widths: no overflow; screenshots
  const results = [];
  for (const lang of ["en", "ro", "ru"]) {
    await setLang(lang);
    for (const [path, label, wait] of [[`/my/properties/${made.p}`, "property", "#hf-h"], [`/my/analyses/${made.v}`, "check", "#iq-h"], ["/my", "dash", "#cu-h"]]) {
      for (const w of [320, 390, 1440]) {
        await page.setViewport({ width: w, height: 900 });
        await go(path);
        await page.waitForSelector(wait, { timeout: 30000 }).catch(() => {});
        await sleep(400);
        const fit = await noOverflow(page);
        const wide = await page.evaluate(() => { const bad = []; for (const n of document.querySelectorAll("body *")) { const r = n.getBoundingClientRect(); if (r.right > window.innerWidth + 1 && r.width > 0 && getComputedStyle(n).position !== "fixed" && !n.closest(".tbl-wrap, .my-nav, pre, code, .mini-wrap, .states, .viewer-wrap")) bad.push(n.tagName + "." + String(n.className).slice(0, 30)); } return bad.slice(0, 3); });
        results.push([`${label}_${lang}`, w, fit && !wide.length, wide.join(",")]);
        if (w !== 320) await shot(page, `h8_${label}_${lang}_${w}`);
      }
    }
  }
  const bad = results.filter((r) => !r[2]);
  console.log(`checked ${results.length} page views`);
  ok("no page overflows at 320, 390 or 1440 px, in any language", bad.length === 0, bad.map((r) => `${r[0]}@${r[1]} ${r[3]}`).join(" | "));
  const csp = await cspViolations(page);
  ok("no CSP violation", csp.length === 0, csp.join(" | "));
  const real = page.problems.filter((p) => !/favicon/.test(p));
  ok("no console error, page error or failed request", real.length === 0, real.slice(0, 8).join(" | "));
  console.log("IDS", JSON.stringify({ ...made, second: second.id }), email);
} catch (e) {
  console.log("ERROR " + e.message);
  process.exitCode = 1;
  await shot(page, "h8_error").catch(() => {});
} finally {
  await browser.close();
}
