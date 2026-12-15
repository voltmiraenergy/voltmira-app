// Journey 1: a new person: landing -> sign in with a code -> empty dashboard -> add a property -> its page -> sign out -> sign in again with the e-mailed link.
import { launch, newPage, BASE, sleep, mailCode, mailLink, shot, click, type, ok, text, waitText, cspViolations, noOverflow } from "./lib.mjs";

const email = `journey1.${Date.now() % 100000}@example.test`;
const browser = await launch();
const page = await newPage(browser);
try {
  // 1. the homepage offers My VoltMira
  await page.goto(BASE + "/en", { waitUntil: "networkidle2", timeout: 90000 });
  ok("landing: account entry in the navigation", !!(await page.$("a.nav-signin.nav-account")), (await text(page, "a.nav-signin.nav-account")) || "");
  ok("landing: the My VoltMira section is there and says Available", (await text(page, "#my .my-chip-on")) === "Available");
  ok("landing: the section offers the way in (Open My VoltMira)", (await page.$$eval("#my a.btn-amber.nav-account", (a) => a.map((x) => x.getAttribute("href")))).join(",") === "/my/login");
  ok("landing: no horizontal overflow", await noOverflow(page));
  await page.evaluate(() => document.querySelector("#my").scrollIntoView());
  await sleep(600);
  await shot(page, "j1_landing_my", false);

  // 2. sign in with a code
  await click(page, "a.nav-signin.nav-account");
  await page.waitForFunction(() => location.pathname === "/my/login", { timeout: 30000 });
  await page.waitForSelector("input[type=email]", { visible: true });
  ok("login page is in English (the cookie followed the click)", /Welcome to My VoltMira/.test(await text(page, "h1")));
  await shot(page, "j1_login", false);
  await type(page, "input[type=email]", email);
  await click(page, "button[type=submit]");
  await page.waitForSelector("input[name=code]", { visible: true, timeout: 30000 });
  ok("login: asks for the code, under its own heading", /Check your email/.test(await text(page, "h1")));
  await sleep(700);
  const code = mailCode(email);
  ok("a code was e-mailed", /^\d{6}$/.test(code || ""), code || "");
  await shot(page, "j1_login_code", false);
  // wrong code first
  await type(page, "input[name=code]", "000000");
  await click(page, "button[type=submit]");
  const wrongMsg = await waitText(page, "#login-msg", /not valid or has expired/);
  ok("a wrong code is refused in words", !!wrongMsg, wrongMsg || (await text(page, "#login-msg")) || "");
  await type(page, "input[name=code]", code);
  await click(page, "button[type=submit]");
  await page.waitForFunction(() => location.pathname === "/my", { timeout: 30000 });
  await page.waitForSelector("h1", { visible: true });
  ok("signed in: the dashboard", /Welcome to VoltMira/.test(await text(page, "h1")));
  ok("the dashboard is the empty state with the two real actions", !!(await page.$(".hero-empty")) && (await page.$$eval(".hero-empty a.btn", (a) => a.map((x) => x.getAttribute("href")))).join(",") === "/en#discover,/en/verify");
  ok("the four cards show zeros, not invented numbers", (await page.$$eval(".kpi-n", (n) => n.map((x) => x.textContent))).join(",") === "0,0,0");
  ok("session cookie is not readable by script, the marker is", !(await page.evaluate(() => document.cookie.includes("vm-my-auth"))) && (await page.evaluate(() => document.cookie.includes("vm_my=1"))));
  await shot(page, "j1_dashboard_empty");

  // 3. add a property
  await click(page, "a[href='/my/properties']");
  await page.waitForFunction(() => location.pathname === "/my/properties", { timeout: 30000 });
  ok("properties: empty state", !!(await page.$(".empty")));
  await shot(page, "j1_properties_empty");
  await click(page, "a[href='/my/properties/new']");
  await page.waitForSelector("#pf-name", { visible: true });
  // an invalid submit names the field
  await click(page, "main form button[type=submit]");
  const reqMsg = await waitText(page, "#pf-name-e", /Required/);
  ok("an empty name is refused beside the field", !!reqMsg, reqMsg || "");
  await type(page, "#pf-name", "Casa mea");
  await page.select("#pf-category", "residential");
  await type(page, "#pf-location", "Bulevardul Stefan cel Mare 1, Chisinau");
  await type(page, "#pf-kwh", "4 200");
  await page.select("#pf-tilt", "35");
  await page.select("#pf-dir", "0");
  await page.select("#pf-operator", "premier");
  await page.select("#pf-daytime", "mixed");
  await type(page, "#pf-solar", "0");
  await shot(page, "j1_property_form");
  await click(page, "main form button[type=submit]");
  await page.waitForFunction(() => /^\/my\/properties\/[0-9a-f-]{36}$/.test(location.pathname), { timeout: 30000 });
  await page.waitForSelector("h1", { visible: true });
  ok("property page: its name and type", (await text(page, "h1")) === "Casa mea" && /Residential/.test(await text(page, ".eyebrow")));
  ok("property page: the yearly use is shown with where it came from", /4,200 kWh a year, entered by you/.test((await page.$eval("main", (m) => m.textContent)) || ""));
  ok("property page: a link to analyze it carries only the opaque id", (await page.$eval("a.btn-amber", (a) => a.getAttribute("href"))).match(/^\/en\?property=[0-9a-f-]{36}#discover$/) !== null);
  await shot(page, "j1_property_page");
  const propertyUrl = page.url();

  // 4. sign out, and back in with the LINK
  await click(page, ".acct > summary");
  await click(page, ".acct-menu form button");
  await page.waitForFunction(() => location.pathname === "/my/login", { timeout: 30000 });
  ok("signed out: the login page", !!(await page.$("input[type=email]")));
  await page.goto(propertyUrl, { waitUntil: "networkidle2" });
  ok("a private page sends a signed-out visitor to sign in, remembering where they were going", page.url().includes("/my/login?next=%2Fmy%2Fproperties%2F"), page.url().replace(BASE, ""));
  await type(page, "input[type=email]", email);
  await click(page, "button[type=submit]");
  await page.waitForSelector("input[name=code]", { visible: true, timeout: 30000 });
  await sleep(700);
  const link = mailLink(email);
  ok("a link was e-mailed, carrying where the person was going", /^\/my\/auth\/confirm\?next=%2Fmy%2Fproperties%2F[0-9a-f-]{36}&token_hash=/.test(link || ""), link || "");
  const second = await browser.newPage();   // the link is opened elsewhere: another tab with no state
  await second.goto(BASE + link, { waitUntil: "networkidle2" });
  ok("the link shows a button and does not sign anyone in by itself", !!(await second.$("form[action='/api/my/auth/confirm'] button")) && !(await second.evaluate(() => document.cookie.includes("vm_my=1"))));
  await second.click("form[action='/api/my/auth/confirm'] button");
  await second.waitForFunction(() => location.pathname.startsWith("/my") && !location.pathname.startsWith("/my/auth"), { timeout: 30000 });
  ok("pressing it signs in and returns to where the person was going", second.url().endsWith(new URL(propertyUrl).pathname), second.url().replace(BASE, ""));
  await second.close();
  // the first tab notices by itself (it polls the session while it waits)
  await page.waitForFunction(() => location.pathname.startsWith("/my/properties/"), { timeout: 20000 }).catch(() => {});
  ok("the waiting tab noticed the session and carried on", page.url().includes("/my/properties/"), page.url().replace(BASE, ""));

  const csp = await cspViolations(page);
  ok("no CSP violation", csp.length === 0, csp.join(" | "));
  // two answers are expected because the test provokes them on purpose: the 400 for the empty property form (to see the field named) and the
  // 401 for the wrong sign-in code (to see it refused in words). The browser logs both as "Failed to load resource"; nothing else is excused.
  const expected = /http 400: POST \/api\/my\/properties|http 401: POST \/api\/my\/auth\/verify|Failed to load resource: the server responded with a status of 400 \(Bad Request\) @https?:\/\/[^/]+\/api\/my\/properties|Failed to load resource: the server responded with a status of 401 \(Unauthorized\) @https?:\/\/[^/]+\/api\/my\/auth\/verify/;
  const real = page.problems.filter((p) => !/favicon/.test(p) && !expected.test(p));
  ok("no console error, page error or failed request", real.length === 0, real.slice(0, 5).join(" | "));
} catch (e) {
  console.log("ERROR " + e.message);
  await shot(page, "j1_error", false).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
