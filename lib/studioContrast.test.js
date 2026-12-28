// lib/studioContrast.test.js — Studio's words can be read by day and by night (2026-12-25: every page, window and menu measured in both
// themes). Two kinds of fault only showed at night: white words on the light green of the dark theme, and a paper's title written in
// the dark theme's white on the white sheet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (r) => readFileSync(join(ROOT, r), "utf8").replace(/\r\n/g, "\n");
const files = (dir, re) => readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile() && re.test(d.name) && !/\.test\./.test(d.name))
  .map((d) => join(d.parentPath ?? d.path, d.name));
const THEME = read("app/(app)/AppTheme.jsx");

/* ---- the theme's colours as numbers */
const tokens = (block) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{3,6}|rgba\([^)]*\))/g)].map((m) => [m[1], m[2]]));
const DAY = tokens(THEME.match(/\n {2}:root\{([\s\S]*?)\n {2}\}/)[1]);
const NIGHT = { ...DAY, ...tokens(THEME.match(/\n {2}html\[data-theme="dark"\]\{([\s\S]*?)\n {2}\}/)[1]) };
const rgba = (c) => {
  if (c[0] !== "#") { const [r, g, b, a] = c.match(/[\d.]+/g).map(Number); return [r, g, b, a ?? 1]; }
  const h = c.length === 4 ? [...c.slice(1)].map((x) => x + x).join("") : c.slice(1);
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)).concat(1);
};
const over = (top, ground) => [0, 1, 2].map((i) => top[i] * top[3] + ground[i] * (1 - top[3])).concat(1);
const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

test("the theme's words read on the theme's grounds, by day and by night (4.5:1)", () => {
  const pairs = [["ink", "paper"], ["ink", "paper-2"], ["ink-soft", "paper"], ["muted", "paper"], ["muted", "paper-2"], ["green", "paper-2"],
    ["red", "paper-2"], ["blue", "paper-2"], ["amber-ink", "paper-2"], ["on-green", "green"], ["on-amber", "amber"], ["paper-2", "red"], ["paper-2", "ink"],
    ["green", "green-tint"], ["red", "red-tint"], ["blue", "blue-tint"], ["amber-ink", "amber-tint"], ["muted", "green-tint"]];
  for (const [name, T] of [["day", DAY], ["night", NIGHT]]) {
    for (const [word, ground] of pairs) {
      assert.ok(T[word] && T[ground], `${name}: --${word} and --${ground} are in the theme`);
      const g = over(rgba(T[ground]), rgba(T["paper-2"])), got = ratio(over(rgba(T[word]), g), g);
      assert.ok(got >= 4.5, `${name}: --${word} on --${ground} is ${got.toFixed(2)}:1`);
    }
  }
});

test("a filled ground takes its own ink: no fixed white on green, red or amber, which turn light at night", () => {
  const found = [];
  for (const f of [...files("app/(app)", /\.(css|jsx)$/), ...files("components", /\.(css|jsx)$/)]) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/[^{}\n]*\{[^{}]*background(?:-color)?:\s*var\(--(?:green|app-ok|red|app-bad|amber)\)[^{}]*\}/g)) {
      if (/[;{\s]color:\s*(?:#fff(?:fff)?|white)\b/i.test(m[0])) found.push(f.slice(ROOT.length) + " " + m[0].trim().slice(0, 90));
    }
  }
  assert.deepEqual(found, []);
});

test("an ink ground with white words is a raised dark tile at night, never a light patch", () => {
  // --ink turns nearly white at night, so white words on it vanish: each such rule has its night colours, or uses the paper colour
  const night = [...THEME.matchAll(/html\[data-theme="dark"\][^{]*\{[^}]*\}/g)].map((m) => m[0]).join("\n");
  const found = [];
  for (const f of [...files("app/(app)", /\.(css|jsx)$/), ...files("components", /\.(css|jsx)$/)]) {
    const s = readFileSync(f, "utf8");
    for (const m of s.matchAll(/^\s*([^{}@\n]+)\{[^{}]*background:\s*var\(--ink\)[^{}]*\}/gm)) {
      if (!/[;{\s]color:\s*#(?:fff|D6E5DE)\b/i.test(m[0]) || /data-theme/.test(m[1])) continue;
      const last = m[1].trim().split(/[\s,]+/).pop();
      const own = [...s.matchAll(/html\[data-theme="dark"\][^{]*\{[^}]*\}/g)].map((x) => x[0]).join("\n");
      if (!night.includes(last) && !own.includes(last)) found.push(f.slice(ROOT.length) + " " + m[1].trim());
    }
  }
  assert.deepEqual(found, []);
});

test("Studio's pages write in the theme's colours, not in the day's green, red or blue", () => {
  // what stays fixed: the papers (white by day and by night), the signature pad, a company's own colour, drawings and the guide's samples
  const PAPER = /\.pv-doc|\.fee-inv|\.sld-|\.annex-|fill="|stroke=|--bc:|type="color"|s\.color|"#B4472F" \}\}>\{meas\}/;
  const found = [];
  for (const f of [...files("app/(app)", /\.(css|jsx)$/), ...files("components", /\.(css|jsx)$/)]) {
    const r = f.slice(ROOT.length).replace(/\\/g, "/");
    if (/\/(report|admin|guide)\//.test(r) || /ShareCard|JobsView/.test(r)) continue;
    readFileSync(f, "utf8").split("\n").forEach((line, i) => {
      if (/[;{\s"'(]color:\s*"?#(?:1E6B4E|B4472F|A8432E|3D6B8E|8A5A0F|B26A00|B23B2A)\b/i.test(line) && !PAPER.test(line)) found.push(`${r}:${i + 1}`);
    });
  }
  assert.deepEqual(found, []);
});

test("a paper is white by day and by night: it carries the light colours itself and its title is its own", () => {
  const kit = read("app/(app)/studio/studio-kit.jsx");
  const sheet = kit.match(/\n\.pv-doc\{([^}]*)\}/)[1];
  for (const v of ["ink", "green", "red", "amber-ink", "muted", "line"]) {
    const got = sheet.match(new RegExp(`--${v}:(#[0-9A-Fa-f]{6})`));
    assert.ok(got, "--" + v + " on the paper");
    if (v !== "line") assert.ok(ratio(rgba(got[1]), [255, 255, 255, 1]) >= 4.5, "--" + v + " reads on white");
  }
  // the page's title rule (.app .dx h1) is heavier than .pv-doc h1
  assert.match(kit, /\.app \.dx \.pv-doc h1\{[^}]*color:#14211b\}/);
  assert.doesNotMatch(kit, /\.pv-doc [^{]*\{[^}]*color:#(?:777|888|999)\b/);
});

test("a tag reads the same on a chosen row as on a plain one, and the way past the menu shows its words", () => {
  for (const k of ["ok", "warn", "bad", "info"]) assert.match(THEME, new RegExp(`\\.app \\.vm-tag\\.${k}\\{background:linear-gradient\\([^}]*\\) var\\(--paper-2\\)`));
  // .app a{color:inherit} is heavier than a one-class link
  assert.match(THEME, /\.app \.skip-link\{[^}]*background:var\(--ink\);color:var\(--paper-2\)/);
  assert.match(THEME, /\.app \.skip-link:focus\{top:0\}/);
});
