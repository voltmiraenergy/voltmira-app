// lib/singleLineDiagram.test.js: the single-line drawing (components/SingleLineDiagram.jsx) is a paper an electrician reads. In December 2026
// it stood the two-way meter before the house's board, broke the wire with the surge arresters, joined separate inverter inputs into one
// line, named a 63 A breaker for a 50 kW inverter and drew four strings of 58 panels for 100 kW. What it draws now is held here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { designCheck, designCheckRows, stringInputs } from "./designCheck.js";
import { acBreakerA, dcBreakerA } from "./bosEstimate.js";

const require = createRequire(import.meta.url);
const built = require("esbuild").buildSync({
  entryPoints: [fileURLToPath(new URL("../components/SingleLineDiagram.jsx", import.meta.url))],
  bundle: true, write: false, platform: "node", format: "cjs", jsx: "automatic", external: ["react", "react/jsx-runtime"], logLevel: "error",
});
const mod = { exports: {} };
new Function("require", "module", "exports", built.outputFiles[0].text)(require, mod, mod.exports);
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const draw = (props) => renderToStaticMarkup(createElement(mod.exports.default, { lang: "ro", market: "MD", ...props }));
const texts = (html) => [...html.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map((m) => ({ x: Number(/\bx="([\d.]+)"/.exec(m[1])[1]), y: Number(/\by="([\d.]+)"/.exec(m[1])[1]), w: m[2] }));
const at = (list, w) => list.find((t) => t.w === w);

const JINKO = (qty) => ({ kind: "panel", brand: "Jinko Solar", model: "JKM435N-54HL4R", spec: "435 W", qty });
const DEYE10 = (qty = 1) => ({ kind: "inverter", brand: "Deye", model: "SUN-10K-SG04LP3-EU", spec: "10 kW", qty });

test("the order is the real one: inverter, breaker, board, two-way meter, grid", () => {
  const list = texts(draw({ kw: 9.57, bom: [JINKO(22), DEYE10()] }));
  const order = ["sep. CC", "sep. CA", "RCD", "Tablou", "Contor", "Rețea"].map((w) => at(list, w).x);
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test("each input of the inverter has its own line, breaker, arrester and terminal; one switch opens them together", () => {
  const html = draw({ kw: 9.57, bom: [JINKO(22), DEYE10()] }), list = texts(html);
  const a = at(list, "A"), b = at(list, "B");
  assert.ok(a && b && a.x === b.x && b.y > a.y, "the inverter's terminals A and B");
  assert.equal(list.filter((t) => /^\d+ A$/.test(t.w)).length, 3, "a breaker per input and the one on the AC side");
  assert.equal(list.filter((t) => t.w === "SPD").length, 3);
  // no upright wire joins the two lines (a dashed one links the switch's blades)
  const upright = [...html.matchAll(/<line ([^>]*)>/g)].map((m) => Object.fromEntries([...m[1].matchAll(/([\w-]+)="([^"]*)"/g)].map((x) => [x[1], x[2]])))
    .filter((l) => l.x1 === l.x2 && !l["stroke-dasharray"]);
  for (const l of upright) assert.ok(!(Math.min(l.y1, l.y2) <= a.y && Math.max(l.y1, l.y2) >= b.y), "inputs A and B are joined");
});

test("two inverters: each has its own breaker, sized for one", () => {
  const list = texts(draw({ kw: 19.6, bom: [JINKO(45), DEYE10(2)] }));
  assert.ok(at(list, "20 A ×2"), list.map((t) => t.w).join(" | "));
  assert.ok(list.some((t) => /^2 × Deye/.test(t.w)));
});

test("inverters of different models are drawn as such, with the power of each and a word to draw them one by one", () => {
  const html = draw({ kw: 24.36, bom: [JINKO(56), { kind: "inverter", brand: "Deye", model: "SUN-12K-SG04LP3-EU", spec: "12 kW", qty: 1 }, DEYE10(2)] }), list = texts(html);
  assert.ok(at(list, "Invertoare diferite") && at(list, "12 + 2 × 10 kW"), list.map((t) => t.w).join(" | "));
  assert.ok(at(list, "? A ×3"), "a breaker each, sized one by one");
  assert.match(html, /Fă câte o schiță pentru fiecare invertor/);
  assert.doesNotMatch(html, /Devizul nu are încă|3 × Deye|reprezentativ/);
});

test("an inverter the register does not hold keeps its name, and the drawing says what is assumed; nothing chosen is called representative", () => {
  const other = draw({ kw: 9.57, bom: [JINKO(22), { kind: "inverter", brand: "Victron", model: "MultiPlus-II", spec: "", qty: 1 }] });
  assert.ok(texts(other).some((t) => t.w === "Victron MultiPlus-II"));
  assert.match(other, /Victron MultiPlus-II nu este în registrul de echipamente VoltMira/);
  assert.ok(at(texts(other), "? A"), "no rating in its line: its breaker is left to be sized");
  const none = draw({ kw: 9.57, bom: [] });
  assert.match(none, /Devizul nu are încă panouri și invertor/);
  assert.doesNotMatch(none, /LONGi|Jinko|Deye/, "an example product is not named as if it were chosen");
});

test("many strings are grouped, so the drawing stays on a page", () => {
  for (const kw of [100, 250, 600]) {
    const [, , w, h] = /viewBox="([\d.]+) ([\d.]+) ([\d.]+) ([\d.]+)"/.exec(draw({ kw, bom: [] })).slice(1).map(Number);
    assert.ok(h < w, `${kw} kW: ${w} by ${h}`);
  }
  assert.ok(texts(draw({ kw: 100, bom: [] })).some((t) => /^Intrările A–/.test(t.w)));
});

test("an inverter nobody chose has the inputs its panels need: never a warning about an assumption", () => {
  for (const market of ["MD", "RO"]) {
    for (const phases of [undefined, 1, 3]) {
      for (const kw of [1, 3, 6, 12, 25, 30, 40, 50, 75, 100, 250, 600]) {
        const d = designCheck({ bom: [], kw, market, phases });
        assert.equal(d.vWarn, false, `${market} ${kw} kW: ${Math.round(d.vString)} V of ${d.maxDcV}`);
        assert.ok(designCheckRows(d, { lang: "ro" }).every((r) => r.ok !== false), `${market} ${kw} kW`);
        const rows = stringInputs(d);
        assert.equal(rows.flatMap((r) => r.lengths).reduce((a, n) => a + n, 0), d.modules, "every panel is on a string");
        assert.equal(new Set(rows.map((r) => r.label)).size, rows.length, "every input has its own name");
      }
    }
  }
  // a house's system is split as before
  assert.deepEqual([6, 12, 20].map((kw) => { const d = designCheck({ bom: [], kw, market: "MD" }); return [d.strings, d.perString, d.mppt]; }), [[2, 7, 2], [3, 10, 2], [4, 12, 2]]);
});

test("a breaker is never smaller than the current it carries", () => {
  for (let kw = 1; kw <= 340; kw++) {
    const a = acBreakerA(kw, 3);
    assert.ok(a >= 1.25 * (kw * 1000) / (Math.sqrt(3) * 400), `${kw} kW: ${a} A`);
  }
  assert.equal(acBreakerA(50, 3), 100);
  assert.equal(acBreakerA(5000, 3), null, "past the biggest size none is named");
  assert.equal(dcBreakerA(4 * 13.9), 80);
});
