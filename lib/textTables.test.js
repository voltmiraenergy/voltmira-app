// A word table that says one key twice keeps the later one without a word: the dashboard read "Vânzare: Deschide" where a
// count belonged, because "ph_open" was both "{n} open" and "Open" (2026-12-26). Every text table is read here as source
// and no object in it may repeat a key.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

/** Every key an object literal of `src` repeats: ["ph_open:149,268"]. Strings, templates, comments and patterns are skipped. */
export function repeatedKeys(src) {
  const out = [];
  const stack = [];
  let i = 0, line = 1, prev = "";        // prev: the last character that means something
  const skipString = (q) => {
    i++;
    while (i < src.length && src[i] !== q) {
      if (src[i] === "\n") line++;
      if (src[i] === "\\") i++;
      i++;
    }
    i++;
  };
  const note = (name) => {
    const top = stack[stack.length - 1];
    if (!top || top.ch !== "{" || (prev !== "{" && prev !== ",")) return;
    let j = i;
    while (/\s/.test(src[j] || "")) j++;
    if (src[j] !== ":") return;
    if (top.keys.has(name)) out.push(`${name}:${top.keys.get(name)},${line}`);
    else top.keys.set(name, line);
  };
  while (i < src.length) {
    const c = src[i];
    if (c === "\n") { line++; i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && src[i + 1] === "*") { const e = src.indexOf("*/", i + 2); line += (src.slice(i, e).match(/\n/g) || []).length; i = e + 2; continue; }
    if (c === "/" && (prev === "" || "(,=:[!&|?{};>".includes(prev))) {
      let cls = false; i++;
      while (i < src.length && (cls || src[i] !== "/")) { if (src[i] === "\\") i++; else if (src[i] === "[") cls = true; else if (src[i] === "]") cls = false; i++; }
      i++; prev = "/"; continue;
    }
    if (c === '"' || c === "'" || c === "`") { const from = i; skipString(c); note(src.slice(from + 1, i - 1)); prev = c; continue; }
    if (/[A-Za-z_$]/.test(c)) { const from = i; while (/[\w$]/.test(src[i] || "")) i++; note(src.slice(from, i)); prev = "a"; continue; }
    if ("{[(".includes(c)) stack.push({ ch: c, keys: new Map() });
    else if ("}])".includes(c)) stack.pop();
    prev = c; i++;
  }
  return out;
}

const TABLES = [...readdirSync(new URL("lib/", root)).filter((f) => /Text\.js$|^i18n\.js$/.test(f)).map((f) => "lib/" + f),
  ...readdirSync(new URL("lib/my/", root)).filter((f) => /[tT]ext\.js$/.test(f)).map((f) => "lib/my/" + f),
  ...["app/(app)/projects/[id]/steps/text.js"].filter((f) => existsSync(new URL(f, root)))];

test("the reader finds a repeated key and is not fooled by strings, patterns or nested objects", () => {
  assert.deepEqual(repeatedKeys('const T = {\n  a: { en: "x" },\n  b: 1,\n  a: { en: "y" },\n};'), ["a:2,4"]);
  assert.deepEqual(repeatedKeys('const T = {\n  a: "b: {a: 1}", // a: 2\n  b: { a: 1 },\n  c: /[{a:]+/g,\n  "d": 1, e: `a: ${1}`,\n};'), []);
  assert.deepEqual(repeatedKeys('const T = { "a": 1, a: 2 };'), ["a:1,1"]);
});

test("no text table says the same key twice", () => {
  assert.ok(TABLES.length > 15, "the tables were found: " + TABLES.length);
  const bad = TABLES.flatMap((f) => repeatedKeys(read(f)).map((k) => `${f} ${k}`));
  assert.deepEqual(bad, []);
});
