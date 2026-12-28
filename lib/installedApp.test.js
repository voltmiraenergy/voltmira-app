// The site added to a phone's home screen (the installed app). 2026-12-21, the user: pressing back in the installed
// app "gets me stuck and it doesnt let me leave the studio login page". Cause: every public page's head script sent
// the installed app to /dashboard, which (signed out) is the Studio sign-in, so the sign-in page's own "back to the
// site" link, the back button and every public link bounced straight back to it.
//
// Now: sub-pages never redirect; the homepage redirects only on a fresh launch of the app at "/" (an iPhone icon added
// from the homepage, which would otherwise not open on the Studio). Arriving at the homepage from inside the app, by a
// link or the back button, shows the homepage. The script is run here, not just searched for.
import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync, readdirSync } from "node:fs";
import { renderLanding } from "./landing.js";

const headScript = (html) => [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1])
  .find((s) => s.includes('classList.add("js")')) || null;

function run(code, { standalone = false, iosStandalone = false, historyLength = 1, referrer = "" } = {}) {
  let replaced = null;
  const classes = new Set();
  vm.runInNewContext(code, {
    window: { matchMedia: () => ({ matches: standalone }), navigator: { standalone: iosStandalone } },
    history: { length: historyLength },
    document: { referrer, documentElement: { classList: { add: (c) => classes.add(c) } } },
    location: { replace: (u) => { replaced = u; } },
  });
  return { replaced, js: classes.has("js") };
}

const home = headScript(renderLanding("ro"));

test("the homepage opens the Studio only on a fresh launch of the installed app", () => {
  assert.ok(home, "the homepage has its head script");
  assert.equal(run(home, { standalone: true }).replaced, "/dashboard");
  assert.equal(run(home, { iosStandalone: true }).replaced, "/dashboard", "older iPhones report it through navigator.standalone");
});

test("inside the installed app, reaching the homepage by a link or the back button shows the homepage", () => {
  // the Studio sign-in page's "back to the site" link
  const fromLogin = run(home, { standalone: true, historyLength: 2, referrer: "https://voltmira.com/login" });
  assert.equal(fromLogin.replaced, null);
  assert.equal(fromLogin.js, true);
  // the back button (no referrer, but not the first page of the visit)
  assert.equal(run(home, { standalone: true, historyLength: 3 }).replaced, null);
  // a link that sends no referrer
  assert.equal(run(home, { standalone: true, historyLength: 2 }).replaced, null);
});

test("in a normal browser tab the homepage never redirects", () => {
  const r = run(home, { standalone: false });
  assert.equal(r.replaced, null);
  assert.equal(r.js, true);
});

test("no other public page sends the installed app anywhere", () => {
  const dir = new URL("../app/_landing/", import.meta.url);
  const head = readFileSync(new URL("partial-head.html", dir), "utf8");
  const sub = headScript(head);
  assert.ok(sub, "the shared head still marks the page as scripted");
  assert.equal(run(sub, { standalone: true }).replaced, null);
  assert.doesNotMatch(head, /location\.replace/);
  for (const f of readdirSync(dir).filter((n) => /^page-.*\.html$/.test(n))) {
    assert.doesNotMatch(readFileSync(new URL(f, dir), "utf8"), /location\.replace\("\/dashboard"\)/, f);
  }
});
