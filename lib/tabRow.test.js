// lib/tabRow.test.js: the open tab of a sideways row is brought into view (lib/tabRow.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { showTab, tabPlace } from "./tabRow.js";

const make = ({ positioned = true, rowLeft = 16, client = 350, width = 700, tabLeft = 600, tabWidth = 80 } = {}) => {
  const seen = [];
  const row = { offsetLeft: rowLeft, clientWidth: client, scrollWidth: width, scrollTo: (o) => seen.push(o) };
  const tab = { offsetWidth: tabWidth, offsetParent: positioned ? row : {}, offsetLeft: positioned ? tabLeft : tabLeft + rowLeft };
  return { row, tab, seen };
};

test("the tab's place is the same whether the row or the page is what it is measured from", () => {
  const a = make(), b = make({ positioned: false });
  assert.equal(tabPlace(a.row, a.tab), 600 - (350 - 80) / 2);
  assert.equal(tabPlace(b.row, b.tab), tabPlace(a.row, a.tab));
});

test("a row that fits is left alone, and so is a page with no such row", () => {
  const { row, tab, seen } = make({ width: 350 });
  showTab(row, tab, { fonts: null });
  assert.equal(seen.length, 0);
  assert.doesNotThrow(() => { showTab(null, tab); showTab(row, null)(); });
});

test("on a first load it is worked out again once the font is in; a tap that slides is not cut short", async () => {
  const first = make();
  showTab(first.row, first.tab, { fonts: { status: "loading", ready: Promise.resolve() } });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(first.seen.map((s) => s.behavior), ["auto", "auto"]);
  const tap = make();
  showTab(tap.row, tap.tab, { smooth: true, fonts: { status: "loaded", ready: Promise.resolve() } });
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(tap.seen.map((s) => s.behavior), ["smooth"]);
});

test("after the page moves on, a late font does not scroll anything", async () => {
  const { row, tab, seen } = make();
  const stop = showTab(row, tab, { fonts: { status: "loading", ready: Promise.resolve() } });
  stop();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(seen.length, 1);
});
