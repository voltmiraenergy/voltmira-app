// Journey 1: a new person: landing -> a new account (e-mail, password, the confirmation link opened in another tab) -> empty dashboard -> add a property ->
// its page -> sign out -> a wrong password, then the right one, straight back to the property;
// then, where MY_GOOGLE=on, a fresh browser signs in with "Continue with Google" (the look-alike's chooser page stands in for Google's) and cancels once.
import { launch, newPage, BASE, sleep, nextMailLink, mailCount, TEST_PASSWORD, shot, click, type, ok, text, waitText, cspViolations, noOverflow, settled } from "./lib.mjs";

const email = `journey1.${Date.now() % 100000}@example.test`;
const browser = await launch();
const page = await newPage(browser);
try {
  // 1. the homepage offers My VoltMira: the header's "My account" menu (since 2026-12-08) asks which sign-in, Studio or My VoltMira
  await page.goto(BASE + "/en", { waitUntil: "networkidle2", timeout: 90000 });
  // (since 2026-12-23 every sign-in link opens in the language being read: /my/login?lang=en here)
  // (since 2026-12-20 the header carries My VoltMira itself, at the top of every page; the "My account" menu then stays hidden on a computer)
  ok("landing: My VoltMira in the account menu", (await page.$$eval("#nvAcct a.nav-account", (a) => a.map((x) => x.getAttribute("href")))).join(",") === "/my/login?lang=en");
  ok("landing: My VoltMira at the top of the page", (await page.$eval("#siteNav a.nv-me", (a) => a.getAttribute("href"))) === "/my/login?lang=en");
  ok("landing: no horizontal overflow", await noOverflow(page));
  await shot(page, "j1_landing_my", false);

  // 2. a new account: an e-mail and a password, confirmed once by an e-mailed link (since 2026-12-24; the e-mailed codes are off)
  await click(page, "#siteNav a.nv-me");
  await page.waitForFunction(() => location.pathname === "/my/login", { timeout: 30000 });
  await settled(page);
  await page.waitForSelector("input[type=email]", { visible: true });
  ok("login page is in English (the cookie followed the click)", /Welcome home/.test(await text(page, ".si-h1")), (await text(page, ".si-h1")) || "");
  await shot(page, "j1_login", false);
  await click(page, "#si-tab-up");
  ok("login: the New account tab asks for an e-mail and a password", /Create your account/.test(await text(page, ".si-h1")) && !!(await page.$("#si-pw")));
  const seen = mailCount(email, "signup");
  await type(page, "#si-email", email);
  await type(page, "#si-pw", "short");
  await click(page, "form .si-go");
  const shortMsg = await waitText(page, "#login-msg", /at least 8 characters/);
  ok("a password under 8 characters is refused in words, before anything is sent", !!shortMsg && mailCount(email, "signup") === seen, shortMsg || "");
  await type(page, "#si-pw", TEST_PASSWORD);
  await click(page, "form .si-go");
  await page.waitForSelector(".si-check", { visible: true, timeout: 30000 });
  ok("sign-up: check your email, with the address on the card", /Check your email/.test(await text(page, ".si-check .si-h1")) && ((await text(page, ".si-sent")) || "").includes(email));
  const link = await nextMailLink(email, "signup", seen);
  ok("a confirmation link was e-mailed", /type=signup/.test(link), link);
  await shot(page, "j1_login_check", false);
  const second = await browser.newPage();   // the link is opened elsewhere: another tab with no state, as from a mail app
  await second.goto(BASE + link, { waitUntil: "networkidle2" });
  ok("the link's page asks for one press, and says what it does", /Confirm your account/.test(await text(second, "h1")));
  ok("the link shows a button and does not sign anyone in by itself", !!(await second.$("form[action='/api/my/auth/confirm'] button")) && !(await second.evaluate(() => document.cookie.includes("vm_my=1"))));
  await second.click("form[action='/api/my/auth/confirm'] button");
  await second.waitForFunction(() => location.pathname === "/my", { timeout: 30000 });
  await second.close();
  await page.bringToFront();
  // the first tab notices by itself (it asks for the session every 4 s while it waits)
  await page.waitForFunction(() => location.pathname === "/my", { timeout: 30000 });
  await settled(page);
  await page.waitForSelector("h1", { visible: true });
  ok("signed in: the dashboard", /Welcome to VoltMira/.test(await text(page, "h1")));
  ok("the dashboard is the empty state with the two real actions", !!(await page.$(".hero-empty")) && (await page.$$eval(".hero-empty a.btn", (a) => a.map((x) => x.getAttribute("href")))).join(",") === "/en/discover,/en/verify");
  ok("the empty dashboard invents no numbers (any figure it shows is 0)", (await page.$$eval(".kpi-n", (n) => n.map((x) => x.textContent.trim()))).every((v) => v === "0"));
  ok("session cookie is not readable by script, the marker is", !(await page.evaluate(() => document.cookie.includes("vm-my-auth"))) && (await page.evaluate(() => document.cookie.includes("vm_my=1"))));
  await shot(page, "j1_dashboard_empty");

  // 3. add a property
  await click(page, "a[href='/my/properties']");
  await page.waitForFunction(() => location.pathname === "/my/properties", { timeout: 30000 });
  await settled(page);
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
  await settled(page);
  await page.waitForSelector("h1", { visible: true });
  ok("property page: its name and type", (await text(page, "h1")) === "Casa mea" && /Residential/.test(await text(page, ".eyebrow")));
  ok("property page: the yearly use is shown with where it came from", /4,200 kWh a year, entered by you/.test((await page.$eval("main", (m) => m.textContent)) || ""));
  ok("property page: a link to analyze it carries only the opaque id", (await page.$eval("a.btn-amber", (a) => a.getAttribute("href"))).match(/^\/en\/discover\?property=[0-9a-f-]{36}$/) !== null);
  await shot(page, "j1_property_page");
  const propertyUrl = page.url();

  // 4. sign out, and back in with the LINK
  await click(page, ".acct > summary");
  await click(page, ".acct-menu form button");
  await page.waitForFunction(() => location.pathname === "/my/login", { timeout: 30000 });
  await settled(page);
  ok("signed out: the login page", !!(await page.waitForSelector("input[type=email]", { visible: true, timeout: 15000 }).catch(() => null)));
  await page.goto(propertyUrl, { waitUntil: "networkidle2" });
  ok("a private page sends a signed-out visitor to sign in, remembering where they were going", page.url().includes("/my/login?next=%2Fmy%2Fproperties%2F"), page.url().replace(BASE, ""));
  ok("signed out: the sign-in page shows the form, not the earlier \"check your email\"", !!(await page.$("#si-pw")) && !(await page.$(".si-check")));
  await type(page, "#si-email", email);
  await type(page, "#si-pw", "not-the-password");
  await click(page, "form .si-go");
  const wrong = await waitText(page, "#login-msg", /not right/);
  ok("a wrong password is refused in words (the same words as for an unknown address)", !!wrong, wrong || (await text(page, "#login-msg")) || "");
  await type(page, "#si-pw", TEST_PASSWORD);
  await click(page, "form .si-go");
  await page.waitForFunction(() => location.pathname.startsWith("/my/properties/"), { timeout: 30000 }).catch(() => {});
  await settled(page);
  ok("the password signs in and returns to where the person was going", page.url().endsWith(new URL(propertyUrl).pathname), page.url().replace(BASE, ""));

  const csp = await cspViolations(page);
  ok("no CSP violation", csp.length === 0, csp.join(" | "));
  // two answers are expected because the test provokes them on purpose: the 400 for the empty property form (to see the field named) and the
  // 401 for the wrong password (to see it refused in words). The browser logs both as "Failed to load resource"; nothing else is excused.
  const expected = /http 400: POST \/api\/my\/properties|http 401: POST \/api\/my\/auth\/signin|Failed to load resource: the server responded with a status of 400 \(Bad Request\) @https?:\/\/[^/]+\/api\/my\/properties|Failed to load resource: the server responded with a status of 401 \(Unauthorized\) @https?:\/\/[^/]+\/api\/my\/auth\/signin/;
  const real = page.problems.filter((p) => !/favicon/.test(p) && !expected.test(p));
  ok("no console error, page error or failed request", real.length === 0, real.slice(0, 5).join(" | "));

  // 5. "Continue with Google", only where MY_GOOGLE=on. Against the sign-in look-alike, its own local page stands in for Google's account
  //    chooser: this proves the app's half (the button, the PKCE round trip, the cookies, the way back), never Google itself.
  const gctx = await browser.createBrowserContext();   // a fresh browser: signed out, no cookies
  const g = await newPage(gctx);
  await g.setCookie({ name: "voltmira_lang", value: "en", url: BASE });
  await g.goto(BASE + "/my/login?next=%2Fmy%2Freports", { waitUntil: "networkidle2" });
  if (!(await g.$("a.si-google"))) {
    console.log("SKIP Continue with Google: MY_GOOGLE is not on in this app");
  } else {
    const gEmail = `g${Date.now() % 1e7}@example.com`;
    ok("Google: the button sits under the field, with Google's G and its words", /Continue with Google/.test((await text(g, "a.si-google")) || "") && !!(await g.$("a.si-google svg")));
    // its words must be readable: dark on white (a page-wide link colour once made them white on white)
    const gLook = await g.$eval("a.si-google", (a) => { const s = getComputedStyle(a); const lum = (c) => { const [r, gg, b] = c.match(/\d+/g).map(Number); return 0.2126 * r + 0.7152 * gg + 0.0722 * b; }; const row = document.querySelector("form .si-go").getBoundingClientRect(); const me = a.getBoundingClientRect(); return { fg: lum(s.color), bg: lum(s.backgroundColor), w: Math.round(me.width), rowW: Math.round(row.width) }; });
    ok("Google: its words are dark on its white face", gLook.bg > 240 && gLook.fg < 80, JSON.stringify(gLook));
    ok("Google: as wide as the sign-in button above it", Math.abs(gLook.w - gLook.rowW) <= 1, JSON.stringify(gLook));
    ok("Google: the sign-in button stays the key action (amber), Google's is the quiet one", !!(await g.$("form .si-go.btn-amber")) && !(await g.$(".si-alt .btn-amber")));
    ok("Google: no sideways scroll with the button", await noOverflow(g));
    await shot(g, "j1_google_button", false);
    await click(g, "a.si-google");
    await g.waitForSelector("form[action='/auth/v1/fake-google/choose']", { timeout: 30000 });
    ok("Google: the browser went on to the sign-in service's account chooser", /Simulated Google sign-in/.test((await text(g, "h1")) || ""));
    await type(g, "#email", gEmail);
    await g.click("button.go");
    await g.waitForFunction(() => location.pathname === "/my/reports", { timeout: 30000 });
    await settled(g);
    ok("Google: signed in, on the page the person was heading to", new URL(g.url()).pathname === "/my/reports", g.url().replace(BASE, ""));
    const shown = await waitText(g, ".acct summary span", new RegExp(gEmail.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    ok("Google: the account menu shows the Google address", shown === gEmail, shown || "(no account menu)");
    ok("Google: the session cookie is not readable by script, the marker is", !(await g.evaluate(() => document.cookie.includes("vm-my-auth"))) && (await g.evaluate(() => document.cookie.includes("vm_my=1"))));
    ok("Google: the one-time check is gone once used", !(await g.cookies()).some((c) => c.name === "vm-my-auth-code-verifier"));
    await shot(g, "j1_google_signed_in", false);
    // sign out, then say no at Google
    await click(g, ".acct > summary");
    await click(g, ".acct-menu form button");
    await g.waitForFunction(() => location.pathname === "/my/login", { timeout: 30000 });
    await settled(g);
    await click(g, "a.si-google");
    await g.waitForSelector("form[action='/auth/v1/fake-google/choose']", { timeout: 30000 });
    await g.click("button[name=cancel]");
    await g.waitForFunction(() => location.pathname === "/my/login" && location.search.includes("error=google"), { timeout: 30000 });
    const gmsg = await waitText(g, "#login-msg", /did not finish/);
    ok("Google: cancelling comes back to the sign-in page, says so in words, signed out", !!gmsg && !(await g.evaluate(() => document.cookie.includes("vm_my=1"))), gmsg || "");
    await shot(g, "j1_google_cancelled", false);
    const gcsp = await cspViolations(g);
    ok("Google: no CSP violation", gcsp.length === 0, gcsp.join(" | "));
    const greal = g.problems.filter((p) => !/favicon/.test(p));
    ok("Google: no console error, page error or failed request", greal.length === 0, greal.slice(0, 5).join(" | "));
  }
  await gctx.close();
} catch (e) {
  console.log("ERROR " + e.message);
  await shot(page, "j1_error", false).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
}
