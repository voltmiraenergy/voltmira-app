// Journey 3: Verify a (mock-read) offer and save it signed in; view it saved with the shared renderer; then the SIGNED-OUT path: run Discover with no account, sign in
// from the save panel, and have the analysis saved by the same page.
import { launch, newPage, BASE, sleep, signUp, nextMailLink, mailCount, TEST_PASSWORD, shot, click, type, ok, text, waitText, cspViolations, noOverflow, FIXTURE_CSV, fakeIp, settled } from "./lib.mjs";

// How the offer gets into Verify. "mock" (default): the development-only simulated reader (OFFER_READ=mock, refused in production by design) reads a small file.
// "manual": the offer is entered by hand, which works in every mode, including `next start`. Set E2E_READER=manual for a production-mode run.
const READER = process.env.E2E_READER === "manual" ? "manual" : "mock";
const browser = await launch();
const email = `journey3.${Date.now() % 100000}@example.test`;
const page = await newPage(browser);
let ctxB = null;   // (a second tab would put the first in the background, where headless Chrome stops animation frames and waits time out)
try {
  // ---------------- signed in
  await signUp(page, email);   // a new account: e-mail, password, the confirmation link (since 2026-12-24)

  await page.goto(BASE + "/en/verify", { waitUntil: "networkidle2" });
  if (READER === "manual") {
    // the main numbers typed in the quick form ("Type the numbers"), which goes straight to "Your home"
    console.log("(reader mode: manual entry. The simulated reader is development-only, so this run does not exercise file reading.)");
    await click(page, "#typeBtn");
    await page.waitForSelector("#qPrice", { visible: true, timeout: 20000 });
    await type(page, "#qPrice", "72967");
    await type(page, "#qKwp", "6.6");
    await type(page, "#qKwh", "8300");
    await click(page, "#qGo");
  } else {
    // (development reading is a simulation: any small file goes through the whole preview, consent, read and review steps and the mock invents the offer)
    await page.waitForSelector("#fileIn", { timeout: 20000 });
    await (await page.$("#fileIn")).uploadFile(FIXTURE_CSV);
    await page.waitForSelector("#pvConsent", { visible: true, timeout: 30000 });
    await click(page, "#pvConsent");
    await click(page, "#pvGo");
    await page.waitForSelector("#rvConfirm", { visible: true, timeout: 60000 });
    await click(page, "#rvConfirm");
    await click(page, "#rvDone");
  }
  // "Your home" follows the numbers directly (the step between was removed). Since Verify Phase 7 (2026-12-14) it asks one question at a
  // time, only what the documents do not give (lib/clarify.js): this offer names no place, so the place, the use and the supplier
  await page.waitForSelector("#ckForm", { visible: true, timeout: 20000 });
  await page.waitForSelector("#ckAsk", { visible: true, timeout: 20000 });
  ok("Verify: step 3 asks one question at a time, three in all", /\b3\b/.test(await text(page, "#askN")), await text(page, "#askN"));
  await type(page, "#ckAddr", "Strada Alexandru cel Bun 1, Chisinau");
  await click(page, "#askNext");
  await type(page, "#ckUse", "7000");
  await click(page, "#askNext");
  await page.$eval('fieldset[data-for="ckOp"] input[value="premier"]', (x) => x.click());
  await click(page, "#askNext");
  await page.waitForSelector("#ckResult .rs", { visible: true, timeout: 90000 });
  const groupsShown = await page.$$eval("#ckResult .rgrp-h h3", (h) => h.map((x) => x.textContent.trim()));
  ok("Verify: the seven areas are shown", groupsShown.length === 7, groupsShown.join(" | "));
  const pillsShown = await page.$$eval("#ckResult .rgrp-h .verdict", (p) => p.map((x) => x.textContent.trim()));
  // (an empty list would make the saved-page comparison below pass without comparing anything)
  ok("Verify: every part has its verdict in words", pillsShown.length === groupsShown.length && pillsShown.every(Boolean), pillsShown.join(" | "));
  await page.waitForSelector("#ckResult .vms-box button.vms-btn", { visible: true, timeout: 20000 });
  ok("Verify: 'Save this analysis' appears after the result", /Save this analysis/.test(await text(page, "#ckResult .vms-h")));
  await page.evaluate(() => document.querySelector("#ckResult .vms-box").scrollIntoView({ block: "center" }));
  await shot(page, "j3_verify_save", false);
  await click(page, "#ckResult .vms-box button.vms-btn");
  await waitText(page, "#ckResult .vms-ok", /saved/i, 30000);
  const vUrl = await page.$eval("#ckResult .vms-done a.vms-btn", (a) => a.getAttribute("href"));
  ok("Verify: saved, with a link", /^\/my\/analyses\/[0-9a-f-]{36}$/.test(vUrl), vUrl);

  // ---------------- the saved Verify analysis, rendered by the shared code
  await page.goto(BASE + vUrl, { waitUntil: "networkidle2" });
  await page.waitForSelector("#vm-viewer .rs", { visible: true, timeout: 20000 });
  const groupsSaved = await page.$$eval("#vm-viewer .rgrp-h h3", (h) => h.map((x) => x.textContent.trim()));
  const pillsSaved = await page.$$eval("#vm-viewer .rgrp-h .verdict", (p) => p.map((x) => x.textContent.trim()));
  ok("saved Verify page: the same seven areas as when it was run", JSON.stringify(groupsSaved) === JSON.stringify(groupsShown), groupsSaved.join(" | "));
  ok("saved Verify page: the same verdicts, word for word", JSON.stringify(pillsSaved) === JSON.stringify(pillsShown), pillsSaved.join(" | "));
  ok("saved Verify page: evidence chains, the questions for the installer and what is not covered are there", (await page.$$("#vm-viewer details")).length > 3 && !!(await page.$("#vm-viewer .qlist")) && !!(await page.$("#vm-viewer .rs-panel")));
  ok("saved Verify page: no 'check again' button (nothing to re-run on a saved result)", !(await page.$$eval("#vm-viewer .rs-actions button", (b) => b.map((x) => x.textContent)).then((t) => t.some((s) => /another|again/i.test(s)))));
  ok("saved Verify page: the frozen note and the method line", /never recalculated/.test(await text(page, ".frozen")) && /financial model/.test(await text(page, ".ad-head .fine")));
  ok("saved Verify page: no horizontal overflow", await noOverflow(page));
  await shot(page, "j3_verify_saved");
  // renaming and linking: the snapshot itself is not touched
  await type(page, ".ad-edit input[name=title]", "Oferta de la Energo Test");
  await click(page, ".ad-edit button[type=submit]");
  await waitText(page, ".ad-edit .msg", /Saved/, 20000);
  await page.reload({ waitUntil: "networkidle2" });
  ok("renamed analysis keeps its new name", (await text(page, "h1")) === "Oferta de la Energo Test");
  await page.waitForSelector("#vm-viewer .rs", { visible: true });
  ok("and its result is unchanged", JSON.stringify(await page.$$eval("#vm-viewer .rgrp-h .verdict", (p) => p.map((x) => x.textContent.trim()))) === JSON.stringify(pillsShown));

  // the dashboard and the list know about it
  await page.goto(BASE + "/my", { waitUntil: "networkidle2" });
  // (the December dashboard: the label of the last offer checked, and what happened recently; no counters)
  ok("dashboard: the label of the last offer checked, with a link to its saved result", !!(await page.$("#lbl-h")) && !!(await page.$(`.dash-label a[href="${vUrl}"]`)));
  ok("dashboard: the recent list names the renamed analysis", /Oferta de la Energo Test/.test((await text(page, "ul.act")) || ""), (await text(page, "ul.act")) || "");
  await shot(page, "j3_dashboard_with_data");
  await page.goto(BASE + "/my/analyses", { waitUntil: "networkidle2" });
  ok("analyses list: the saved analysis with its summary line", /Oferta de la Energo Test/.test(await text(page, ".rows")) && /Most important finding/.test(await text(page, ".rows")));
  await shot(page, "j3_analyses_list");
  await page.goto(BASE + "/my/reports", { waitUntil: "networkidle2" });
  // everything is free since 2026-12-05: no prices, nothing for sale
  ok("reports: an honest 'come later', every plan free, nothing for sale", /come later/i.test(await text(page, ".empty h2")) && /Free/.test(await text(page, "main")) && !/\d\s?MDL/.test(await text(page, "main")) && !(await page.$("main button.btn-amber")), (await text(page, ".empty h2")) || "");
  await shot(page, "j3_reports");

  // ---------------- the SIGNED-OUT path in a clean browsing context
  ctxB = await browser.createBrowserContext();
  const anon = await ctxB.newPage();
  await anon.setViewport({ width: 1280, height: 900 });
  await anon.setExtraHTTPHeaders({ "x-forwarded-for": process.env.E2E_IP_ANON || fakeIp() });   // its own limiter bucket, like the signed-in page
  const anonProblems = [];
  anon.on("pageerror", (e) => anonProblems.push(String(e.message)));
  await anon.evaluateOnNewDocument(() => { window.__csp = []; document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI)); });
  await anon.goto(BASE + "/en/discover", { waitUntil: "networkidle2", timeout: 90000 });
  // the "My account" menu offers My VoltMira, which leads to its sign-in while nobody is signed in
  const accHref = () => anon.$$eval("a.nav-account", (a) => [...new Set(a.map((x) => x.getAttribute("href")))].join(","));
  // (since 2026-12-23 every sign-in link opens in the language being read: /my/login?lang=en here)
  ok("signed out: My VoltMira in the account menu leads to its sign-in", (await accHref()) === "/my/login?lang=en", await accHref());
  await click(anon, "#ckRun");
  await anon.waitForFunction(() => document.querySelector("#shTag") && document.querySelector("#shTag").classList.contains("live"), { timeout: 90000 });
  await anon.waitForSelector("#saveBox .vms-box button.vms-btn", { visible: true, timeout: 20000 });
  ok("signed out: the result needed no account, and the panel offers to save it", /Save the analysis/.test(await text(anon, "#saveBox button.vms-btn")));
  await anon.evaluate(() => document.querySelector("#saveBox").scrollIntoView({ block: "center" }));
  await click(anon, "#saveBox button.vms-btn");
  const email2 = `journey3b.${Date.now() % 100000}@example.test`;
  // the panel's account form (since 2026-12-24): "Sign in" or "New account", an e-mail and a password
  ok("signed out: the panel asks for an e-mail and a password, never a code", !!(await anon.$("#saveBox #vms-email")) && !!(await anon.$("#saveBox #vms-pw")) && !(await anon.$("#saveBox input[name=code]")));
  await click(anon, "#saveBox .vms-tabs button:nth-child(2)");
  await type(anon, "#saveBox #vms-email", email2);
  await type(anon, "#saveBox #vms-pw", TEST_PASSWORD);
  await shot(anon, "j3_signed_out_panel", false);
  const seen2 = mailCount(email2, "signup");
  await click(anon, "#saveBox form button[type=submit]");
  const sent2 = await waitText(anon, "#saveBox .vms-sent", /sent a link/i, 30000);
  ok("signed out: a new account from the panel, and the link is on its way", !!sent2 && sent2.includes(email2), sent2 || "");
  // the link pressed in THIS browser (a second tab of the same context): the first page notices the session and saves
  const link2 = await nextMailLink(email2, "signup", seen2);
  const tab2 = await ctxB.newPage();
  await tab2.goto(BASE + link2, { waitUntil: "networkidle2" });
  await click(tab2, "form button[type=submit]");
  await tab2.waitForFunction(() => location.pathname === "/my", { timeout: 30000 });
  await tab2.close();
  await anon.bringToFront();
  await waitText(anon, "#saveBox .vms-ok", /saved/i, 40000);
  ok("signed out: after the link was pressed in this browser the SAME page saved the analysis", /saved/i.test((await text(anon, "#saveBox .vms-ok")) || ""), (await text(anon, "#saveBox .vms-ok")) || "");
  const href = await anon.$eval("#saveBox a.vms-btn", (a) => a.getAttribute("href"));
  await anon.goto(BASE + href, { waitUntil: "networkidle2" });
  ok("signed out then signed in: the saved analysis opens in that browser", /Discover/.test((await text(anon, ".ad-head .chip-green")) || ""), href);
  await anon.goto(BASE + "/en", { waitUntil: "domcontentloaded" }); await sleep(800);
  ok("signed in: My VoltMira in the homepage's account menu now leads to the workspace", (await accHref()) === "/my", await accHref());
  const csp = await cspViolations(anon);
  ok("no CSP violation on the signed-out path", csp.length === 0, csp.join(" | "));
  ok("no page error on the signed-out path", anonProblems.length === 0, anonProblems.join(" | "));

  const csp1 = await cspViolations(page);
  ok("no CSP violation signed in", csp1.length === 0, csp1.join(" | "));
  const real = page.problems.filter((p) => !/favicon/.test(p));
  ok("no console error, page error or failed request signed in", real.length === 0, real.slice(0, 5).join(" | "));
} catch (e) {
  console.log("ERROR " + e.message);
  await shot(page, "j3_error", false).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
