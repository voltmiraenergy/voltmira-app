// Journey 4: every page at 320, 390, 768, 1024, 1440 and 1920 px: no horizontal overflow, no console error, no CSP violation; and the workspace in Romanian and Russian.
import fs from "node:fs";
import { launch, newPage, BASE, sleep, mailCode, shot, click, type, ok, text, waitText, cspViolations, noOverflow, DEMO_DATA, settled } from "./lib.mjs";

const demos = JSON.parse(fs.readFileSync(DEMO_DATA, "utf8"));
const email = `journey4.${Date.now() % 100000}@example.test`;
const browser = await launch();
const page = await newPage(browser);
const WIDTHS = [320, 390, 768, 1024, 1440, 1920];
const results = [];
async function visit(path, label, { wait = null, widths = WIDTHS, shotAt = [320, 390, 1440] } = {}) {
  for (const w of widths) {
    await page.setViewport({ width: w, height: 900 });
    await page.goto(BASE + path, { waitUntil: "networkidle2", timeout: 90000 });
    if (wait) await page.waitForSelector(wait, { visible: true, timeout: 30000 }).catch(() => {});
    await sleep(350);
    const fit = await noOverflow(page);
    const wide = await page.evaluate(() => { const bad = []; for (const n of document.querySelectorAll("body *")) { const r = n.getBoundingClientRect(); if (r.right > window.innerWidth + 1 && r.width > 0 && getComputedStyle(n).position !== "fixed") { const p = n.closest(".tbl-wrap, .my-nav, pre, code, .mini-wrap, .states"); if (!p) bad.push(n.tagName + "." + String(n.className).slice(0, 30)); } } return bad.slice(0, 3); });
    results.push([label, w, fit, wide.join(",")]);
    if (shotAt.includes(w)) await shot(page, `r_${label}_${w}`);
  }
}
try {
  // signed out: the sign-in page and the homepage section
  await visit("/my/login", "login", { wait: "input[type=email]" });
  await visit("/en", "landing_en", { widths: [320, 390, 768, 1440], shotAt: [390] });
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(BASE + "/my/login?next=%2Fmy", { waitUntil: "networkidle2" });
  await type(page, "input[type=email]", email);
  await click(page, "form button[type=submit]");
  await page.waitForSelector("input[name=code]", { visible: true, timeout: 30000 });
  await sleep(700);
  await type(page, "input[name=code]", mailCode(email));
  await click(page, "form button[type=submit]");
  await page.waitForFunction(() => location.pathname === "/my", { timeout: 30000 });
  await settled(page);

  // data: a property, a Discover result and a Verify result, saved as the pages would (the engine's own signed answers)
  const made = await page.evaluate(async (demo) => {
    const post = (u, b) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json() }));
    const p = await post("/api/my/properties", { name: "Casa mea", category: "residential", location: "Bulevardul Stefan cel Mare 1, Chisinau", annualKwh: "4200", roofAngle: "35", roofAspect: "0", operator: "premier", daytimeUse: "mixed", solarKwp: "0", evCharger: "on" });
    const e = await (await fetch("/api/estimate?address=" + encodeURIComponent("Bulevardul Stefan cel Mare 1, Chisinau") + "&kwh=350&country=MD&angle=35&aspect=0")).json();
    const { attest, ...result } = e;
    const d = await post("/api/my/analyses", { attest, result, propertyId: p.j.id });
    const v0 = await post("/api/offer-assess", { offer: demo.offer, site: { market: "MD", operator: demo.check.operator, kind: demo.check.kind, address: demo.check.address, aspect: Number(demo.check.dir), angle: Number(demo.check.tilt) }, use: { kwhYear: demo.check.use }, lang: "en" });
    const v = await post("/api/my/analyses", { attest: v0.j.attest, result: { assessment: v0.j.assessment, notices: v0.j.notices } });
    const f = await post("/api/my/properties", { name: "Ferma de la Orhei", category: "farm", location: "Orhei" });
    return { p: p.j.id, d: d.j.id, v: v.j.id, f: f.j.id, st: [p.s, d.s, v.s, f.s] };
  }, demos.find((x) => x.id === "business"));
  ok("test data was saved", made.st.join(",") === "201,201,201,201", JSON.stringify(made));

  for (const lang of ["en", "ro", "ru"]) {
    await page.evaluate(async (l) => { await fetch("/api/my/settings", { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang: l }) }); }, lang);
    const widths = lang === "en" ? WIDTHS : [390, 1440];
    const shots = lang === "en" ? [320, 390, 1440] : [390, 1440];
    await visit("/my", `dash_${lang}`, { widths, shotAt: shots });
    await visit("/my/properties", `props_${lang}`, { widths, shotAt: lang === "en" ? [390] : [] });
    await visit(`/my/properties/${made.p}`, `prop_${lang}`, { widths, shotAt: lang === "en" ? [390] : [] });
    await visit("/my/properties/new", `propnew_${lang}`, { widths, shotAt: lang === "en" ? [390] : [] });
    await visit("/my/analyses", `analyses_${lang}`, { widths, shotAt: lang === "en" ? [390] : [] });
    await visit(`/my/analyses/${made.d}`, `discover_${lang}`, { widths, shotAt: lang === "en" ? [390, 1440] : [390], wait: ".pay" });
    await visit(`/my/analyses/${made.v}`, `verify_${lang}`, { widths, shotAt: lang === "en" ? [390] : [390], wait: "#vm-viewer .rs" });
    await visit("/my/reports", `reports_${lang}`, { widths, shotAt: lang === "en" ? [390] : [] });
    await visit("/my/settings", `settings_${lang}`, { widths, shotAt: lang === "en" ? [390, 1440] : [390] });
  }
  const bad = results.filter((r) => !r[2]);
  console.log(`checked ${results.length} page views`);
  ok("no page overflows horizontally at any width, in any language", bad.length === 0, bad.map((r) => `${r[0]}@${r[1]} ${r[3]}`).join(" | "));
  const csp = await cspViolations(page);
  ok("no CSP violation", csp.length === 0, csp.join(" | "));
  const real = page.problems.filter((p) => !/favicon/.test(p));
  ok("no console error, page error or failed request", real.length === 0, real.slice(0, 6).join(" | "));
  console.log("IDS", JSON.stringify(made), email);
} catch (e) {
  console.log("ERROR " + e.message);
  await shot(page, "j4_error", false).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
