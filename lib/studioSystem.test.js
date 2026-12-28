import { test } from "node:test";
import assert from "node:assert/strict";
import { systemLayout } from "./studioSystem.js";
import { findPanel, findInverter, DEFAULT_IDS } from "./supplierCatalog.js";

const panel = findPanel(DEFAULT_IDS.panel);
const sys = (id) => ({ panel, inverter: findInverter(id) });

test("a usual house fits its inverter, cold morning included", () => {
  const l = systemLayout({ kw: 6.5, phases: 3, market: "MD" }, sys("deye-sun6k-sg04lp3"));
  assert.deepEqual(l.issues, []);
  assert.equal(l.modules, 15);
  assert.equal(l.coldT, -25);
  assert.ok(l.vocCold <= 800 && l.vocCold > l.perString * panel.voc);
});

test("parts that do not go together are said", () => {
  assert.ok(systemLayout({ kw: 5, phases: 3, market: "MD" }, sys("huawei-sun2000-100ktl")).issues.includes("large"));
  assert.ok(systemLayout({ kw: 6, phases: 3, market: "MD" }, sys("growatt-min6000tl-xh")).issues.includes("phases"));
  assert.ok(systemLayout({ kw: 1, phases: 3, market: "MD" }, sys("deye-sun6k-sg04lp3")).issues.includes("short"));
});

test("a large plant gets as many inverters as it needs", () => {
  const l = systemLayout({ kw: 300, phases: 3, market: "MD" }, sys("huawei-sun2000-100ktl"));
  assert.equal(l.inverters, 3);
  assert.ok(l.strings >= 3 && l.vocCold <= 1100);
});
