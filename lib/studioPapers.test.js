// lib/studioPapers.test.js: the Atelier's papers (annex, handover certificate, report, invoice, bank document) say only what the job and the
// company know. In December 2026 they printed another company's name, a licence number, "measured" values and warranty years for everybody;
// those examples belong to the demo. What nobody filled in is written as missing. Figures are written the reader's way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = fileURLToPath(new URL("../app/(app)/studio/", import.meta.url));
const code = (s) => s.replace(/\r\n/g, "\n").replace(/\{\/\*[\s\S]*?\*\/\}/g, "").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const all = readdirSync(DIR, { recursive: true, withFileTypes: true }).filter((d) => d.isFile() && /\.jsx$/.test(d.name))
  .map((d) => join(d.parentPath ?? d.path, d.name)).map((f) => [f.slice(DIR.length).replace(/\\/g, "/"), code(readFileSync(f, "utf8"))]);
const src = Object.fromEntries(all);

test("no paper names a company, a licence or a number nobody entered", () => {
  for (const [f, s] of all) {
    for (const bad of ["SolarTech SRL", "VoltMira SRL", "VM-2026"]) assert.ok(!s.includes(bad), `${f} prints ${bad}`);
    // the demo's own invoice number and licence stay behind the demo
    for (const m of s.matchAll(/"(FF-2026-\d+|ANRE[^"]*PV-0148)"/g)) assert.match(s.slice(Math.max(0, m.index - 160), m.index), /demo/, `${f}: ${m[1]} outside the demo`);
  }
});

test("each paper is headed by the company that sends it, and never by VoltMira", () => {
  for (const f of ["jobs/[id]/configure/GridConnectionStep.jsx", "jobs/[id]/configure/InstallationStep.jsx", "jobs/[id]/configure/MonitoringStep.jsx", "bankability/page.jsx"]) {
    assert.match(src[f], /className="doc-co">\{company\.legal \? company\.legal \+ ", " : ""\}/, f);
    assert.doesNotMatch(src[f], /company\.legal \|\| "VoltMira"/, f);
  }
});

test("the Atelier makes no invoice of its own: it opens the one of the job's quote", () => {
  const pay = src["payments/page.jsx"];
  assert.doesNotMatch(pay, /BNM|invNet|61800/);
  assert.match(pay, /T\(TX\.invOpen\)/);
});

test("figures in the Atelier are written the reader's way: no toFixed in what the page shows, a space before the unit", () => {
  // where a point is right: the coordinates of a drawn line, the bank's spreadsheet file, a stored number, a whole percent
  const right = {
    "studio-kit.jsx": [/^export const PCT = /, /\(i \? "L" : "M"\)/, /value=\{\+money\.toLocal/],
    "bankability/page.jsx": [/\(i \? "L" : "M"\)/, /^\s*(\.\.\.PLEVELS|\.\.\.model\.sched|\["(Discount rate|IRR|LCOE))/, /r\.yoyPct\.toFixed\(0\)/],
    "jobs/[id]/configure/FinancialsStep.jsx": [/^\s*const (path|area) = /],
    "jobs/[id]/configure/InstallationStep.jsx": [/kw: \+kw\.toFixed\(1\)/],
    "jobs/[id]/configure/EquipmentStep.jsx": [/patch\(\{ batteryKwh: \+/],
  };
  for (const [f, s] of all) {
    for (const line of s.split("\n")) {
      if (/\.toFixed\(/.test(line)) assert.ok((right[f] || []).some((re) => re.test(line)), `${f}: ${line.trim().slice(0, 140)}`);
    }
    assert.doesNotMatch(s, /\$\{v\}(W|V|kW|kWh|%)`/, f + " glues a raw value to its unit");
  }
  assert.match(src["jobs/[id]/configure/EquipmentStep.jsx"], /const TYPE = \(v\) => localSpec\(v, lang\);/, "the inverter's kind in the reader's words");
});

test("the annex can only be sent to an operator of the job's own country", () => {
  const grid = src["jobs/[id]/configure/GridConnectionStep.jsx"];
  assert.match(grid, /\{filingsOf\(market\)\.map\(\(f\) => <option/);
  assert.doesNotMatch(grid, /<optgroup/);
});
