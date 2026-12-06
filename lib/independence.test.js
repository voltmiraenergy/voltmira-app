// The independence rule (Batch 7, 2026-12-05), written on /methodology and on the /preview page: VoltMira Studio, the installers'
// app, never changes a homeowner's check. These tests hold it in the code:
//   1. the check of an offer, its label and its headline (lib/assessOffer.js, lib/offerLabel.js, lib/offerHeadline.js) and every
//      file they import are pure: no database, no network, no environment switch, no fee or plan module, so nothing an installer
//      does or pays can reach the verdict;
//   2. the check cannot tell which tool made an offer: nothing in it knows the name VoltMira Studio or the "made with" line an
//      installer's offer carries;
//   3. the homeowners' routes count visitors with the consumer limiter, which never touches the installers' live database.
// The check does read the installer's NAME from an offer, the same way for everyone: it is shown on the label (lib/offerLabel.js) and
// points the homeowner to CNED's public register (lib/assessTerms.js), and its value never changes an outcome (the test below holds
// that). That is why the published rule says "does not know which tool made it", not "who".
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(path.join(ROOT, p), "utf8");
const ENGINE = JSON.parse(read("engine/package.json")).exports;

/** Every file a starting file imports, followed to the end. Bare package names other than the engine are returned as "pkg:<name>". */
function importGraph(starts) {
  const seen = new Set(), queue = [...starts];
  const re = /(?:import|export)\s[^"';]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)|^\s*import\s*["']([^"']+)["']/gm;
  while (queue.length) {
    const f = queue.shift();
    if (seen.has(f)) continue;
    seen.add(f);
    if (f.startsWith("pkg:")) continue;
    for (const m of read(f).matchAll(re)) {
      const spec = m[1] || m[2] || m[3];
      if (spec.startsWith("@voltmira/engine")) {
        const sub = "." + spec.slice("@voltmira/engine".length);
        assert.ok(ENGINE[sub], `${f}: ${spec} is an engine export`);
        queue.push(path.posix.join("engine", ENGINE[sub]));
      } else if (spec.startsWith(".")) {
        let p = path.posix.normalize(path.posix.join(path.posix.dirname(f), spec));
        if (!fs.existsSync(path.join(ROOT, p)) && fs.existsSync(path.join(ROOT, p + ".js"))) p += ".js";
        assert.ok(fs.existsSync(path.join(ROOT, p)), `${f}: ${spec} resolves`);
        queue.push(p);
      } else queue.push("pkg:" + spec);
    }
  }
  return [...seen];
}

const CHECK = importGraph(["lib/assessOffer.js", "lib/offerLabel.js", "lib/offerHeadline.js"]);
const code = (f) => read(f).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");   // comments may name anything

test("the check of an offer is pure: no database, no network, no switch, no fee or plan module anywhere in it", () => {
  assert.ok(CHECK.length >= 15, `the walk found the check's files (${CHECK.length})`);
  assert.deepEqual(CHECK.filter((f) => f.startsWith("pkg:")), [], "no outside package: only VoltMira's own files and engine");
  const forbiddenFiles = /(^|\/)(supabase[^/]*|consumerDb|jobFees[^/]*|packPricing|credits?|creditAccess|billing[^/]*|paddle[^/]*|ratelimit)\.js$/;
  assert.deepEqual(CHECK.filter((f) => forbiddenFiles.test(f)), [], "no database client and no money module");
  const reasons = [];
  for (const f of CHECK) {
    const s = code(f);
    for (const [what, re] of [
      ["the environment", /process\.env/],
      ["the network", /\bfetch\s*\(|XMLHttpRequest|https?:\/\/[^"'`\s]*\/api\//],
      ["a database", /\.from\(\s*["'`]|\.rpc\(|createClient\(/],
      ["paying status", /feePaywallOn|paywallOn|JOB_FEES|PACK_PAYWALL|CREDITS_PAYWALL|paid_at|subscription|plan_tier/],
    ]) if (re.test(s)) reasons.push(`${f}: ${what}`);
  }
  assert.deepEqual(reasons, []);
});

test("the check cannot tell which tool made an offer: nothing in it knows VoltMira Studio or the line an installer's offer carries", () => {
  const knows = CHECK.filter((f) => /VoltMira Studio|\bStudio\b|Montaj\b|powered_by|wg_powered|pv_made|proposal_code|proposalCode/.test(code(f)));
  assert.deepEqual(knows, []);
});

test("the installer's name is shown, never judged: any name, or none, gives the same outcome on every record", async () => {
  const { assessOffer } = await import("./assessOffer.js");
  const { rawGoodOffer, F, SUN, SITE, USE } = await import("./assessFixtures.testutil.js");
  const outcomes = (name) => {
    const r = assessOffer({ offer: { ...rawGoodOffer(), seller: F(name) }, site: SITE, sun: SUN, use: USE, today: "2026-11-05" });
    assert.equal(r.ok, true, r.ok ? "" : r.problems.join("; "));
    return r.assessment.records.map((x) => `${x.id}:${x.status}:${x.outcome}`).join("|");
  };
  const named = outcomes("SolarTech Instal SRL");
  assert.ok(named.includes("evidence.installer:"), "the installer's record is there");
  assert.equal(outcomes("Any Other Name SRL"), named, "another name");
  assert.equal(outcomes(null), named, "no name at all");
});

test("the homeowners' routes count visitors with the consumer limiter, never in the installers' live database", () => {
  for (const r of ["offer-assess", "offer-read", "offer-report", "bill-read"]) {
    const route = read(`app/api/${r}/route.js`);
    assert.match(route, /import \{ consumerLimited \} from "\.\.\/\.\.\/\.\.\/lib\/consumerLimit\.js"/, r);
    assert.match(route, /limited: consumerLimited/, `${r}: the limiter is the one used`);
    assert.ok(!/lib\/supabase(-browser)?\.js|@supabase\//.test(route), `${r}: no installer database in the route`);
  }
  assert.match(read("lib/consumerLimit.js"), /isRateLimited\(key, max, windowMs, \{ \.\.\.deps, allowDb: false \}\)/);
});

test("the rule is written where people read it: /methodology in every language, and the /preview page", async () => {
  const { renderSitePage } = await import("./sitePages.js");
  const { SITE_LANGS } = await import("./sitePaths.js");
  const words = { ro: /VoltMira Studio nu schimbă niciodată/, en: /VoltMira Studio never changes/, ru: /VoltMira Studio никогда не меняет/ };
  for (const l of SITE_LANGS) assert.match(renderSitePage("methodology", l), words[l], `methodology, ${l}`);
  const { renderLanding } = await import("./landing.js");
  assert.match(renderLanding("en", "v17"), /class="m17-rule"[^>]*>One rule: VoltMira Studio never changes a homeowner's check\./);
});
