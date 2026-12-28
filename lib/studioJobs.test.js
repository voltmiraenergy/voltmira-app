import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CLIENT_PRESETS, pruneUntouchedPresets, blankJob } from "../app/(app)/studio/jobs-data.js";
import { systemFor, findInverter, INVERTERS } from "../app/(app)/studio/catalog-data.js";
import { systemLayout, stringLayout, DCAC_MAX } from "./studioSystem.js";
import { fillWords } from "./plural.js";

test("a real workspace drops only the sample clients nobody touched", () => {
  const untouched = { ...CLIENT_PRESETS[0] };
  const edited = { ...CLIENT_PRESETS[1], kw: 9 };
  const withData = { ...CLIENT_PRESETS[2] };
  const own = blankJob();
  const kept = pruneUntouchedPresets([untouched, edited, withData, own], (id) => id === withData.id);
  assert.deepEqual(kept.map((j) => j.id), [edited.id, withData.id, own.id]);
});

test("a blank job names no client and invents nothing", () => {
  const j = blankJob();
  assert.equal(j.name, "");
  assert.equal(j.address, "");
  assert.match(j.id, /^job-/);
});

test("the annex's string layout adds up to the modules, and its longest string is the one checked for voltage", () => {
  const sys = systemFor(CLIENT_PRESETS[0]);
  for (const inverter of [sys.inverter, ...INVERTERS]) for (const kw of [3, 5, 6.5, 8.5, 10, 12, 20, 180, 300]) {
    const s = systemLayout({ kw }, { ...sys, inverter }), text = stringLayout(s);
    const parts = text.split(" + ").map((p) => p.split(" × ").map(Number));
    assert.equal(parts.reduce((a, [n, m]) => a + n * m, 0), s.modules, `${inverter.model}, ${kw} kW: ${text}`);
    assert.equal(Math.max(...parts.map(([, m]) => m)), s.perString, `${inverter.model}, ${kw} kW`);
  }
  assert.equal(stringLayout({ modules: 15, strings: 2 }), "1 × 8 + 1 × 7");
  assert.equal(stringLayout({ modules: 16, strings: 2 }), "2 × 8");
  const read = (f) => fs.readFileSync(new URL("../app/(app)/studio/jobs/[id]/configure/" + f, import.meta.url), "utf8");
  assert.ok(read("GridConnectionStep.jsx").includes("${stringLayout(eng)} ") && read("InstallationStep.jsx").includes("<b>{stringLayout(layout)} "), "the annex and the handover certificate write it the same way");
});

test("a real company's papers carry no invented measurement, crew member or stock", () => {
  const read = (f) => fs.readFileSync(new URL("../app/(app)/studio/jobs/[id]/configure/" + f, import.meta.url), "utf8");
  const install = read("InstallationStep.jsx");
  assert.ok(install.includes("r.ok == null ? tx({ ro: \"nemăsurat\""), "a value nobody measured says so");
  assert.ok(install.includes("const crews = demo && !ownCrews.length ? SAMPLE_CREWS : ownCrews;"), "the example crews are the demo's");
  assert.ok(install.includes("readJSON(WEEK_KEY, demo ? SAMPLE_WEEK : [])"), "the example week is the demo's");
  assert.ok(!/allReady|pe stoc|in stock/.test(install.replace(/^\s*\/\/.*$/gm, "")), "no line claims a distributor's stock");
  assert.ok(read("MonitoringStep.jsx").includes('{demo && <button type="button" onClick={loadSample}'), "example readings never reach a real client's report");
});

test("the annex names the chosen inverter at its own power, and enough of them for the modules", () => {
  const { panel } = systemFor(CLIENT_PRESETS[0]);
  for (const inverter of INVERTERS) for (const kw of [3, 5.2, 10, 48, 139, 300, 620]) {
    const s = systemLayout({ kw }, { panel, inverter });
    assert.equal(s.acKw, s.inverters * inverter.kw, `${inverter.model}: its own power`);
    assert.ok(s.dcac <= DCAC_MAX + 1e-9, `${kw} kWp on ${s.inverters} x ${inverter.model}`);
  }
});

test("a job nobody has set up starts from a system that fits its connection", () => {
  const blank = blankJob();
  assert.equal(blank.phases, 1);
  assert.equal(findInverter(blank.inverterId).phases, 1, "a single-phase job gets a single-phase inverter");
  assert.equal(systemFor({ phases: 1 }).inverter.id, blank.inverterId);
  assert.equal(systemFor({ phases: 3 }).inverter.phases, 3);
  assert.equal(systemFor({ phases: 1, inverterId: "sofar-hyd20ktl-3ph" }).inverter.id, "sofar-hyd20ktl-3ph", "what the installer picked stays");
});

test("removing the last job of a real workspace leaves a blank one, not the demo's client; an empty job's papers have no loose comma", () => {
  const read = (f) => fs.readFileSync(new URL("../app/(app)/studio/" + f, import.meta.url), "utf8");
  assert.ok(read("studio-kit.jsx").includes("const left = next.length ? next : [blankJob()];"));
  const report = read("jobs/[id]/configure/MonitoringStep.jsx"), install = read("jobs/[id]/configure/InstallationStep.jsx");
  assert.ok(!/\{job\.name\}, \{/.test(report), "the report's subtitle joins only what the job has");
  assert.ok(!install.includes("VM-2026"), "no invented certificate number");
  for (const f of ["GridConnectionStep.jsx", "InstallationStep.jsx"]) assert.ok(read("jobs/[id]/configure/" + f).includes("<EquipmentNote job={job} lang={lang} />"), f + " says when the equipment is not chosen");
});

test("the workshop's summary counts one job as one", () => {
  const page = fs.readFileSync(new URL("../app/(app)/studio/page.jsx", import.meta.url), "utf8");
  const line = (lang) => page.match(/  summary: \{([\s\S]*?)\n  \},/)[1].match(new RegExp(`${lang}: "([^"]+)"`))[1];
  const say = (n, lang) => fillWords(line(lang), { n, owed: "0 €" }, lang);
  assert.match(say(1, "ro"), /^1 lucrare, /);
  assert.match(say(4, "ro"), /^4 lucrări, /);
  assert.match(say(23, "ro"), /^23 de lucrări, /);
  assert.match(say(1, "en"), /^1 job, /);
  assert.match(say(4, "ru"), /^Объектов: 4, /);
});
