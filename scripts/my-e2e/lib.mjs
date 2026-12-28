// scripts/my-e2e/lib.mjs: shared helpers for the My VoltMira browser journeys (puppeteer-core driving a real Chrome against a running app).
//
// These are end-to-end checks of the whole product in a real browser. They need three things running (scripts/my-e2e/README.md):
//   1. a Supabase look-alike or a STAGING project for the consumer data (scripts/my-fake-supabase.mjs is the look-alike),
//   2. the app, started with CONSUMER_SUPABASE_URL / CONSUMER_SUPABASE_ANON_KEY / ANALYSIS_SIGNING_SECRET set,
//   3. a way to read the sign-in code that was "e-mailed": the look-alike prints it to its output, which must be saved to E2E_FAKE_LOG.
// Nothing here is imported by the application, and nothing here reads or prints a real key.
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, "..", "..");
export const OUT = process.env.E2E_OUT || path.join(os.tmpdir(), "voltmira-my-e2e");
export const SHOTS = path.join(OUT, "shots");
export const FAKE_LOG = process.env.E2E_FAKE_LOG || path.join(OUT, "fake_supabase.log");
export const FIXTURE_CSV = path.join(HERE, "fixtures", "offer_test.csv");
export const DEMO_DATA = path.join(REPO, "app", "_verify", "demoData.json");
fs.mkdirSync(SHOTS, { recursive: true });

const require = createRequire(path.join(REPO, "package.json"));
export const puppeteer = require("puppeteer-core");
export const BASE = process.env.BASE || "http://localhost:3000";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function chromePath() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) throw new Error("No Chrome found. Set CHROME_PATH to a Chrome or Chromium executable.");
  return found;
}

export async function launch() {
  return puppeteer.launch({ executablePath: chromePath(), headless: true, args: ["--no-sandbox"] });
}

/** A made-up client address per page: the app counts sign-in requests per address (x-forwarded-for), so journeys run one after another do not share a limit. */
export const fakeIp = () => `10.${Math.floor(Math.random() * 200) + 20}.${Math.floor(Math.random() * 250) + 1}.${Math.floor(Math.random() * 250) + 1}`;

/** A request the browser itself dropped because the page navigated away while Next.js was prefetching a link's data (production mode only): not a failure. */
const abortedPrefetch = (r) => /[?&]_rsc=/.test(r.url()) && r.failure() && r.failure().errorText === "net::ERR_ABORTED";

/** A page that records console errors, page errors, failed requests and CSP violations. */
export async function newPage(browser, { width = 1280, height = 900 } = {}) {
  const page = await browser.newPage();
  await page.setViewport({ width, height });
  await page.setExtraHTTPHeaders({ "x-forwarded-for": process.env.E2E_IP || fakeIp() });
  const problems = [];
  page.on("console", (m) => { if (m.type() === "error" && !/_vercel\/insights/.test(m.text() + (m.location() && m.location().url || ""))) problems.push("console: " + m.text().slice(0, 200) + " @" + ((m.location() && m.location().url) || "").slice(0, 100)); });
  page.on("response", (r) => { if (r.status() >= 400 && !/_vercel|favicon/.test(r.url())) problems.push("http " + r.status() + ": " + r.request().method() + " " + r.url().replace(/^https?:\/\/[^/]+/, "").slice(0, 120)); });
  page.on("pageerror", (e) => problems.push("pageerror: " + String(e.message).slice(0, 240)));
  page.on("requestfailed", (r) => { const u = r.url(); if (!/_vercel|plausible|favicon/.test(u) && !abortedPrefetch(r)) problems.push("requestfailed: " + u.slice(0, 140) + " " + (r.failure() && r.failure().errorText)); });
  await page.evaluateOnNewDocument(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", (e) => window.__csp.push(e.violatedDirective + " " + e.blockedURI));
  });
  page.problems = problems;
  return page;
}
export const cspViolations = (page) => page.evaluate(() => window.__csp || []).catch(() => []);

function mailLines(email, kind = null) {
  if (!fs.existsSync(FAKE_LOG)) throw new Error(`The sign-in look-alike's output is not at ${FAKE_LOG}. Start it with: node scripts/my-fake-supabase.mjs > "${FAKE_LOG}"`);
  return fs.readFileSync(FAKE_LOG, "utf8").split("\n").filter((l) => l.startsWith("[mail]") && l.includes(" " + email + " ") && (!kind || l.includes(" kind " + kind + " ")));
}
/** The newest sign-in code the look-alike "e-mailed" to an address, read from its output (the codes are off unless MY_EMAIL_CODE=on). */
export function mailCode(email) {
  const last = mailLines(email).pop();
  const m = last && /code (\d+)/.exec(last);
  return m ? m[1] : null;
}
/** The newest link of an e-mail to an address; `kind` picks one kind: "signup" (confirm a new account), "recovery" (a new password), "otp". */
export function mailLink(email, kind = null) {
  const last = mailLines(email, kind).pop();
  const m = last && /link (\S+)/.exec(last);
  return m ? m[1] : null;
}

export async function shot(page, name, full = true) {
  await page.screenshot({ path: path.join(SHOTS, name + ".png"), fullPage: full });
}
export const noOverflow = (page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
export const text = (page, sel) => page.$eval(sel, (n) => n.textContent.trim()).catch(() => null);

/** Click the first VISIBLE element that matches (a hidden twin earlier in the page, such as a closed menu, is not the one meant). */
export async function click(page, sel) {
  await page.waitForSelector(sel, { visible: true, timeout: 20000 });
  // visible AND enabled (a form is inert until the page is interactive)
  await page.waitForFunction((s) => [...document.querySelectorAll(s)].some((n) => !n.disabled && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden"), { timeout: 30000 }, sel);
  await page.$$eval(sel, (nodes) => {
    const v = nodes.find((n) => !n.disabled && n.getClientRects().length > 0 && getComputedStyle(n).visibility !== "hidden");
    if (!v) throw new Error("no visible enabled element");
    v.click();
  });
}
/** After the address changed: wait until My VoltMira's loading screen (app/my/loading.jsx) has given way to the page itself. */
export async function settled(page, timeout = 30000) {
  await page.waitForFunction(() => !document.querySelector(".my-loading"), { timeout }).catch(() => {});
}
/** Type into the first visible match, replacing what it holds. */
export async function type(page, sel, value) {
  await page.waitForSelector(sel, { visible: true, timeout: 20000 });
  await page.$$eval(sel, (nodes) => {
    const v = nodes.find((n) => n.getClientRects().length > 0);
    v.focus();
    if ("select" in v) v.select();
  });
  await page.keyboard.press("Backspace");
  await page.keyboard.type(value, { delay: 5 });
}
/** The password every journey account gets. The accounts live only in the local stand-in's memory. */
export const TEST_PASSWORD = "Soare-pe-acoperis-2026";

/** Waits for an e-mail of one kind to an address that is newer than the `seen` ones before it; returns its link. */
export async function nextMailLink(email, kind, seen = 0, timeout = 15000) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    const lines = mailLines(email, kind);
    if (lines.length > seen) { const m = /link (\S+)/.exec(lines[lines.length - 1]); if (m) return m[1]; }
    await sleep(250);
  }
  throw new Error(`no new ${kind} e-mail for ${email}`);
}
export const mailCount = (email, kind) => mailLines(email, kind).length;

/**
 * A new My VoltMira account, made as a person makes one (since 2026-12-24): "New account" on the sign-in page, an e-mail and a password, then the
 * confirmation link from the stand-in's e-mail, pressed in this tab. Ends on the page the link goes on to (`next`, the dashboard by default).
 */
export async function signUp(page, email, { password = TEST_PASSWORD, next = "/my" } = {}) {
  const seen = mailCount(email, "signup");
  await page.goto(`${BASE}/my/login?mode=signup&next=${encodeURIComponent(next)}`, { waitUntil: "networkidle2" });
  await type(page, "#si-email", email);
  await type(page, "#si-pw", password);
  await click(page, "form .si-go");
  await page.waitForSelector(".si-check", { visible: true, timeout: 30000 });
  const link = await nextMailLink(email, "signup", seen);
  await page.goto(BASE + link, { waitUntil: "networkidle2" });
  await click(page, "form button[type=submit]");
  await page.waitForFunction((p) => location.pathname === p, { timeout: 30000 }, next.split("?")[0]);
  await settled(page);
}

/** An existing account signs in with its password on the sign-in page; ends on `next`. */
export async function signIn(page, email, { password = TEST_PASSWORD, next = "/my" } = {}) {
  await page.goto(`${BASE}/my/login?next=${encodeURIComponent(next)}`, { waitUntil: "networkidle2" });
  await type(page, "#si-email", email);
  await type(page, "#si-pw", password);
  await click(page, "form .si-go");
  await page.waitForFunction((p) => location.pathname === p, { timeout: 30000 }, next.split("?")[0]);
  await settled(page);
}
/** Wait until an element's text matches a pattern; returns the text, or null on timeout. */
export async function waitText(page, sel, re, timeout = 20000) {
  try {
    await page.waitForFunction((s, src) => { const n = document.querySelector(s); return !!n && new RegExp(src).test(n.textContent); }, { timeout }, sel, re.source);
    return await text(page, sel);
  } catch {
    return null;
  }
}
export const ok = (label, cond, extra = "") => { console.log((cond ? "PASS " : "FAIL ") + label + (extra ? "  " + extra : "")); if (!cond) process.exitCode = 1; return !!cond; };
