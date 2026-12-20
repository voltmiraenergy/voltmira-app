// Journey 5: Settings. Language switch (ro, ru, en), delete saved data (account stays), delete account (typed e-mail, confirm, signed out, nothing left,
// the old ids find nothing, signing in again with the same address starts empty).
import fs from "node:fs";
import { launch, newPage, BASE, sleep, mailCode, shot, click, type, ok, text, waitText, cspViolations, noOverflow, DEMO_DATA, settled } from "./lib.mjs";

const demos = JSON.parse(fs.readFileSync(DEMO_DATA, "utf8"));
const email = `journey5.${Date.now() % 100000}@example.test`;
const browser = await launch();
const page = await newPage(browser);

async function clickText(sel, re, root = "document") {
  await page.waitForFunction((s, src) => [...document.querySelectorAll(s)].some((n) => !n.disabled && n.getClientRects().length > 0 && new RegExp(src, "i").test(n.textContent)), { timeout: 20000 }, sel, re.source);
  await page.$$eval(sel, (nodes, src) => { const v = nodes.find((n) => !n.disabled && n.getClientRects().length > 0 && new RegExp(src, "i").test(n.textContent)); v.click(); }, re.source);
}
async function signIn(addr) {
  await page.goto(BASE + "/my/login?next=%2Fmy%2Fsettings", { waitUntil: "networkidle2" });
  await type(page, "input[type=email]", addr);
  await click(page, "form button[type=submit]");
  await page.waitForSelector("input[name=code]", { visible: true, timeout: 30000 });
  await sleep(700);
  await type(page, "input[name=code]", mailCode(addr));
  await click(page, "form button[type=submit]");
  await page.waitForFunction(() => location.pathname === "/my/settings", { timeout: 30000 });
  await settled(page);
  await page.waitForSelector("h1", { visible: true });   // the address changes before the new page has streamed in
}
const api = (method, url, body) => page.evaluate(async (m, u, b) => {
  const r = await fetch(u, { method: m, headers: { "content-type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j };
}, method, url, body);

try {
  await signIn(email);
  ok("signed in and sent to the page that was asked for (settings)", new URL(page.url()).pathname === "/my/settings");
  ok("settings: the e-mail address is shown, and it is the one signed in with", (await text(page, ".facts dd")) .includes(email));

  // data to delete
  const made = await page.evaluate(async (demo) => {
    const post = (u, b) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then(async (r) => ({ s: r.status, j: await r.json() }));
    const p = await post("/api/my/properties", { name: "Casa de sters", category: "residential", location: "Chisinau", annualKwh: "3600" });
    const e = await (await fetch("/api/estimate?address=" + encodeURIComponent("Strada Alexandru cel Bun 1, Chisinau") + "&kwh=300&country=MD&angle=35&aspect=0")).json();
    const { attest, ...result } = e;
    const d = await post("/api/my/analyses", { attest, result, propertyId: p.j.id });
    const v0 = await post("/api/offer-assess", { offer: demo.offer, site: { market: "MD", operator: demo.check.operator, kind: demo.check.kind, address: demo.check.address, aspect: Number(demo.check.dir), angle: Number(demo.check.tilt) }, use: { kwhYear: demo.check.use }, lang: "en" });
    const v = await post("/api/my/analyses", { attest: v0.j.attest, result: { assessment: v0.j.assessment, notices: v0.j.notices } });
    return { p: p.j.id, d: d.j.id, v: v.j.id, st: [p.s, d.s, v.s] };
  }, demos.find((x) => x.id === "business"));
  ok("data to delete was saved", made.st.join(",") === "201,201,201", JSON.stringify(made));

  // ---------------- language
  for (const [code, heading, htmlLang] of [["ro", /Setări/, "ro"], ["ru", /Настройки/, "ru"], ["en", /Settings/, "en"]]) {
    await page.goto(BASE + "/my/settings", { waitUntil: "networkidle2" });
    await page.waitForSelector("#st-lang", { visible: true });
    await page.select("#st-lang", code);
    await page.waitForFunction((re) => new RegExp(re).test(document.querySelector("h1")?.textContent || ""), { timeout: 20000 }, heading.source);
    const lang = await page.evaluate(() => (document.querySelector(".my")?.getAttribute("lang") || document.documentElement.lang));
    ok(`language ${code}: the page switches and says so`, lang === htmlLang, `h1=${await text(page, "h1")} lang=${lang}`);
    // it is remembered on the next visit (saved on the account, not just in this tab)
    await page.goto(BASE + "/my", { waitUntil: "networkidle2" });
    const h = await text(page, "h1");
    ok(`language ${code}: remembered on the dashboard`, !!h && (code === "ro" ? /Bine ai venit/.test(h) : code === "ru" ? /Добро пожаловать/.test(h) : /Welcome to VoltMira/.test(h)), h);
  }

  // ---------------- delete saved data (the account stays)
  await page.goto(BASE + "/my/settings", { waitUntil: "networkidle2" });
  await page.waitForSelector("#st-lang", { visible: true });
  await page.evaluate(() => document.querySelector("#del-h").scrollIntoView({ block: "start" }));
  await clickText("button.btn-danger", /Delete data|Delete my saved data/);
  await page.waitForSelector("dialog[open]", { timeout: 10000 });
  ok("delete data: asks first, in a dialog, naming what goes", /properties, analyses and reports/i.test(await text(page, "dialog[open] .muted")) || /properties/i.test(await text(page, "dialog[open]")), await text(page, "dialog[open] .muted"));
  await shot(page, "j5_delete_data_dialog", false);
  // cancel first: nothing is deleted
  await clickText("dialog[open] button", /^Cancel$/);
  await sleep(400);
  let list = await api("GET", "/api/my/properties");
  ok("delete data: Cancel deletes nothing", list.s === 200 && list.j.properties.length === 1, JSON.stringify(list.j).slice(0, 120));
  await clickText("button.btn-danger", /Delete data|Delete my saved data/);
  await page.waitForSelector("dialog[open]", { timeout: 10000 });
  await clickText("dialog[open] .btn-danger-solid", /./);
  await waitText(page, ".msg-ok", /deleted|removed/i, 20000);
  list = await api("GET", "/api/my/properties");
  ok("delete data: the properties are gone", list.s === 200 && list.j.properties.length === 0, JSON.stringify(list.j).slice(0, 120));
  const gone = await api("GET", `/api/my/properties/${made.p}`);
  ok("delete data: the old property id finds nothing", gone.s === 404, String(gone.s));
  const goneA = await api("PATCH", `/api/my/analyses/${made.d}`, { title: "x" });
  ok("delete data: the old analysis id finds nothing", goneA.s === 404, String(goneA.s));
  await page.goto(BASE + "/my", { waitUntil: "networkidle2" });
  ok("delete data: the account is still signed in, and the dashboard is empty and honest", new URL(page.url()).pathname === "/my" && !!(await page.$(".hero-empty, .empty")), page.url());
  await shot(page, "j5_dashboard_after_delete_data", false);
  await page.goto(BASE + "/my/analyses/" + made.d, { waitUntil: "networkidle2" });
  const st404 = await page.evaluate(() => document.body.innerText.slice(0, 200));
  ok("delete data: the page of a deleted analysis is the workspace's own not-found page (with its header), not the installer app's", /We could not find this page/.test(st404) && !!(await page.$(".my-head")) && !/roof/i.test(st404), st404.replace(/\s+/g, " ").slice(0, 100));
  await shot(page, "j5_not_found", false);
  await page.goto(BASE + "/my/no-such-page", { waitUntil: "networkidle2" });
  ok("an unknown address under /my gets the same page", /We could not find this page/.test(await page.evaluate(() => document.body.innerText)));

  // ---------------- delete the account
  await page.goto(BASE + "/my/settings", { waitUntil: "networkidle2" });
  await page.waitForSelector("#st-lang", { visible: true });
  await page.evaluate(() => document.querySelector("#del-h").scrollIntoView({ block: "start" }));
  const accBtn = async () => page.$$eval("button.btn-danger", (b) => { const x = b.find((n) => /Delete account/i.test(n.textContent)); return x ? x.disabled : null; });
  ok("delete account: the button is off until the address is typed", (await accBtn()) === true);
  await type(page, "input[type=email][autocomplete=off]", "someone.else@example.test");
  ok("delete account: a different address does not turn it on", (await accBtn()) === true);
  await type(page, "input[type=email][autocomplete=off]", email);
  ok("delete account: the right address turns it on", (await accBtn()) === false);
  await shot(page, "j5_delete_account_ready", false);
  await clickText("button.btn-danger", /Delete account/i);
  await page.waitForSelector("dialog[open]", { timeout: 10000 });
  await clickText("dialog[open] .btn-danger-solid", /./);
  await page.waitForFunction(() => location.pathname === "/my/login", { timeout: 30000 });
  await settled(page);
  ok("delete account: signed out and sent to the sign-in page", new URL(page.url()).pathname === "/my/login");
  const me = await api("GET", "/api/my/session");
  ok("delete account: the session is gone", me.s === 200 && me.j.signedIn === false, JSON.stringify(me.j).slice(0, 160));
  await page.goto(BASE + "/my/settings", { waitUntil: "networkidle2" });
  ok("delete account: a private page now leads to sign-in", new URL(page.url()).pathname === "/my/login", page.url());
  // the same address starts from nothing
  await signIn(email);
  const again = await api("GET", "/api/my/properties");
  ok("delete account: signing in again with the same address starts empty", again.s === 200 && again.j.properties.length === 0, JSON.stringify(again.j).slice(0, 100));
  const old = await api("PATCH", `/api/my/analyses/${made.v}`, { title: "x" });
  ok("delete account: the old Verify analysis is not reachable", old.s === 404, String(old.s));

  const csp = await cspViolations(page);
  ok("no CSP violation", csp.length === 0, csp.join(" | "));
  const real = page.problems.filter((p) => !/favicon/.test(p) && !/\b404\b/.test(p));
  ok("no console error, page error or failed request (the expected not-found answers aside)", real.length === 0, real.slice(0, 6).join(" | "));
} catch (e) {
  console.log("ERROR " + e.message);
  await shot(page, "j5_error", false).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
