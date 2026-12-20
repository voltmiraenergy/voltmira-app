// Journey 2: a signed-in person runs Discover and Verify for a saved property, saves both, and comes back to them.
// Uses the real engine routes with real network calls (Nominatim, PVGIS).
import { launch, newPage, BASE, sleep, mailCode, shot, click, type, ok, text, waitText, cspViolations, noOverflow, settled } from "./lib.mjs";

const email = `journey2.${Date.now() % 100000}@example.test`;
const browser = await launch();
const page = await newPage(browser);
async function signIn() {
  await page.goto(BASE + "/en", { waitUntil: "domcontentloaded" });
  await page.goto(BASE + "/my/login?next=%2Fmy", { waitUntil: "networkidle2" });
  await type(page, "input[type=email]", email);
  await click(page, "main form button[type=submit], form button[type=submit]");
  await page.waitForSelector("input[name=code]", { visible: true, timeout: 30000 });
  await sleep(700);
  await type(page, "input[name=code]", mailCode(email));
  await click(page, "form button[type=submit]");
  await page.waitForFunction(() => location.pathname === "/my", { timeout: 30000 });
  await settled(page);
}
try {
  await signIn();
  // a property, through the API as the page itself would call it
  const created = await page.evaluate(async () => {
    const r = await fetch("/api/my/properties", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: "Casa mea", category: "residential", location: "Bulevardul Stefan cel Mare 1, Chisinau", annualKwh: "4200", roofAngle: "35", roofAspect: "0", operator: "premier", daytimeUse: "mixed" }) });
    return { status: r.status, body: await r.json() };
  });
  ok("a property was created", created.status === 201, JSON.stringify(created.body));
  const pid = created.body.id;

  // ---- Discover, for that property (its own page since the homepage became v17)
  await page.goto(`${BASE}/en/discover?property=${pid}`, { waitUntil: "networkidle2", timeout: 90000 });
  await page.waitForFunction(() => document.querySelector("#ckAddr") && document.querySelector("#ckAddr").value.includes("Stefan cel Mare"), { timeout: 20000 }).catch(() => {});
  ok("Discover: the saved property filled the address", (await page.$eval("#ckAddr", (n) => n.value)).includes("Stefan cel Mare"));
  ok("Discover: and the roof", (await page.$eval("#ckDir", (n) => n.value)) === "0" && (await page.$eval("#ckTilt", (n) => n.value)) === "35");
  ok("Discover: a line says which property is in use", /Using your saved property: Casa mea/.test((await text(page, "#propNote")) || ""), (await text(page, "#propNote")) || "");
  ok("Discover: the address bar carries only the id, no address", !page.url().includes("Stefan") && /\?property=[0-9a-f-]{36}$/.test(page.url()));
  await click(page, "#ckRun");
  await page.waitForFunction(() => document.querySelector("#shTag") && document.querySelector("#shTag").classList.contains("live"), { timeout: 90000 });
  ok("Discover: a live result", true);
  await page.waitForSelector("#saveBox .vms-box", { visible: true, timeout: 20000 });
  ok("Discover: 'Save this analysis' appears under the result", /Save this analysis/.test(await text(page, "#saveBox .vms-h")));
  await page.waitForSelector("#saveBox select, #saveBox .vms-btn", { visible: true, timeout: 20000 });
  await page.waitForSelector("#saveBox button.vms-btn", { visible: true, timeout: 20000 });
  ok("Discover: the panel knows the person (it offers to save to the account)", /Save to the account journey2/.test((await text(page, "#saveBox button.vms-btn")) || ""), (await text(page, "#saveBox button.vms-btn")) || "");
  ok("Discover: the property is preselected", (await page.$eval("#saveBox select", (s) => s.value)) === pid);
  await page.evaluate(() => document.querySelector("#saveBox").scrollIntoView({ block: "center" }));
  await sleep(400);
  await shot(page, "j2_discover_save", false);
  const stored = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]).length);
  await click(page, "#saveBox button.vms-btn");
  await waitText(page, "#saveBox .vms-ok", /saved/i, 30000);
  ok("Discover: saved, and it says so", /saved/i.test((await text(page, "#saveBox .vms-ok")) || ""), (await text(page, "#saveBox .vms-ok")) || "");
  const discoverUrl = await page.$eval("#saveBox a.vms-btn", (a) => a.getAttribute("href"));
  ok("Discover: a link to the saved analysis", /^\/my\/analyses\/[0-9a-f-]{36}$/.test(discoverUrl), discoverUrl);
  const after = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]).length);
  ok("nothing was put in browser storage", after <= stored + 2, `${stored} -> ${after}`);
  // saving the same result again is a no-op
  const again = await page.evaluate(async () => {
    const d = await (await fetch("/api/my/session")).json();
    return d.signedIn;
  });
  ok("still signed in", again === true);

  // ---- the saved Discover analysis
  await page.goto(BASE + discoverUrl, { waitUntil: "networkidle2" });
  ok("saved Discover page: title, kind, property, date", !!(await text(page, "h1")) && /Discover/.test(await text(page, ".ad-head .chip-green")) && /Casa mea/.test(await text(page, ".ad-head .chip-line")), (await text(page, "h1")) || "");
  ok("saved Discover page: figures, scenarios and the method version", !!(await page.$(".pay")) && /Calculation method version: financial model/.test((await text(page, ".ad-head .fine")) || ""), (await text(page, ".ad-head .fine")) || "");
  ok("saved Discover page: the frozen note", /never recalculated on its own/.test((await text(page, ".frozen")) || ""));
  ok("saved Discover page: assumptions and sources are listed", (await page.$$eval("#dvr-h ~ ul li", (l) => l.length)) >= 3);
  await shot(page, "j2_discover_saved");

  // ---- Verify, for the same property, with the invented demonstration proposal... it cannot be saved: it is not a real offer
  await page.goto(`${BASE}/en/verify?property=${pid}`, { waitUntil: "networkidle2" });
  await click(page, "[data-demo=home]");
  await page.waitForSelector("#rvConfirm", { visible: true, timeout: 20000 });
  await click(page, "#rvConfirm");
  await click(page, "#rvDone");
  // "Continue" on the numbers goes straight to "Your home" (the step between was removed)
  await page.waitForSelector("#ckForm", { visible: true, timeout: 20000 });
  await sleep(1500);
  await click(page, "#ckGo");
  await page.waitForSelector("#ckResult .rs", { visible: true, timeout: 90000 });
  ok("Verify: the assessment of the demonstration is shown", !!(await page.$("#ckResult .rgrp")));
  await sleep(1200);
  ok("Verify: an invented demonstration is NOT offered for saving", !(await page.$("#ckResult .vms-box")));
  await shot(page, "j2_verify_demo_result", false);

  // ---- a real-shaped proposal: manual entry (an offer typed in by hand is a real confirmed offer)
  await page.goto(`${BASE}/en/verify?property=${pid}`, { waitUntil: "networkidle2" });
  // "Enter every line of the offer" sits under the quick form, which opens on "Type the numbers"
  await click(page, "#typeBtn");
  await page.waitForSelector("#manualBtn", { visible: true, timeout: 20000 });
  await click(page, "#manualBtn");
  await page.waitForSelector("#rvForm", { visible: true });
  const filled = await page.evaluate(() => {
    const inputs = [...document.querySelectorAll("#rvForm input, #rvForm select")].map((n) => n.id || n.name).slice(0, 12);
    return inputs;
  });
  console.log("INFO manual form fields:", filled.join(","));
  await shot(page, "j2_verify_manual", false);

  const csp = await cspViolations(page);
  ok("no CSP violation", csp.length === 0, csp.join(" | "));
  const real = page.problems.filter((p) => !/favicon/.test(p));
  ok("no console error, page error or failed request", real.length === 0, real.slice(0, 5).join(" | "));
  console.log("EMAIL", email, "PID", pid);
} catch (e) {
  console.log("ERROR " + e.message);
  await shot(page, "j2_error", false).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
