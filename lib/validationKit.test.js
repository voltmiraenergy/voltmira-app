// lib/validationKit.test.js: the pilot's working documents (A7, 2026-12-15) keep their promises. No log in docs/validation has a column
// that would hold a name, an e-mail, a phone number or an address; every question of the session script is written in Romanian and in
// Russian; the session log's columns are the ones the script explains; and every file the pilot plan and the counting design point to
// exists, and the counting design says it is built and locked.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => fs.readFileSync(new URL(p, ROOT), "utf8");
const exists = (p) => fs.existsSync(new URL(p, ROOT));
const header = (p) => read(p).split(/\r?\n/)[0].split(",");

test("no pilot or offer log has a column for a name, an e-mail, a phone number, an address or an account", () => {
  for (const f of ["docs/validation/free-pilot-log.csv", "docs/validation/pilot-log.csv", "docs/validation/offer-log.csv"]) {
    const cols = header(f);
    assert.ok(cols.length > 10, `${f}: the header was read`);
    // by word: "date_first_contact" is a date, not a contact
    const PERSONAL = new Set(["name", "email", "mail", "phone", "tel", "telephone", "address", "contact", "iban", "idnp", "account", "user"]);
    const bad = cols.filter((c) => !c.startsWith("date_") && c.toLowerCase().split("_").some((w) => PERSONAL.has(w)));
    assert.deepEqual(bad, [], `${f}: columns that could hold personal data`);
  }
});

test("every question of the session script is written in Romanian and in Russian, numbered 1 to 14", () => {
  const s = read("docs/validation/pilot-session-script.md");
  const blocks = s.split(/\n(?=\*\*Q\d+\.\*\*)/).slice(1);
  assert.deepEqual(blocks.map((b) => Number(/^\*\*Q(\d+)\./.exec(b)[1])), Array.from({ length: 14 }, (_, i) => i + 1));
  for (const b of blocks) {
    const n = /^\*\*Q(\d+)/.exec(b)[1];
    assert.match(b, /\nro: „[^”]+”/, `Q${n}: Romanian`);
    assert.match(b, /\nru: «[^\n]+»/, `Q${n}: Russian`);
  }
  assert.ok(!s.includes("—"), "no em dash");
  assert.doesNotMatch(s, /\b\d+\s?MDL\b|\bpreț(ul)? de\b/i, "the free pilot asks no price question");
});

test("the session log's columns are the ones the script explains", () => {
  const cols = header("docs/validation/free-pilot-log.csv");
  const table = read("docs/validation/pilot-session-script.md").split("## After each session")[1].split("\n## ")[0];
  const explained = new Set([...table.matchAll(/`([a-z0-9_]+)`/g)].map((m) => m[1]));
  assert.deepEqual(cols.filter((c) => !explained.has(c)), [], "columns with no explanation");
  assert.deepEqual([...explained].filter((c) => !cols.includes(c)), [], "explained columns missing from the log");
});

test("every file the pilot plan and the counting design point to exists, and the counting design says it is built but locked", () => {
  for (const doc of ["docs/verify/pilot-readiness.md", "docs/verify/funnel-counts.md", "docs/validation/pilot-session-script.md"]) {
    const paths = [...read(doc).matchAll(/`((?:docs|lib|supabase|scripts|app|eval)\/[^`\s]+?\.(?:md|js|mjs|sql|csv|json|jsx))`/g)].map((m) => m[1]);
    if (!doc.endsWith("pilot-session-script.md")) assert.ok(paths.length > 3, `${doc}: paths were read`);
    for (const p of paths) assert.ok(exists(p), `${doc}: ${p} does not exist`);
  }
  // the design must not say "not built" any more, and must say what keeps it off (lib/funnelCount.js PRIVACY_COVERS_COUNTS)
  const design = read("docs/verify/funnel-counts.md");
  assert.doesNotMatch(design, /It is \*\*not built\*\*/);
  assert.match(design, /PRIVACY_COVERS_COUNTS/);
});
