import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { GT, gt } from "./gridToolsText.js";
import { FILE_NAMES } from "./layoutExport.js";

const LANGS = ["en", "ro", "ru", "uk"];
const vars = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();

test("every key has all four languages, the same placeholders, and no banned punctuation", () => {
  for (const [k, e] of [...Object.entries(GT), ...Object.entries(FILE_NAMES)]) {
    for (const l of LANGS) {
      assert.ok(typeof e[l] === "string" && e[l].length > 0, `${k} missing ${l}`);
      assert.ok(!/[—–·✓✔]/.test(e[l]), `${k} ${l} has a dash, middle dot or check mark`);
      assert.equal(vars(e[l]), vars(e.en), `${k} ${l} placeholders differ from English`);
    }
    assert.ok(!/[ыэёъ]/i.test(e.uk), `${k} uk has a Russian letter`);
  }
});

test("gt fills placeholders, falls back to English, then to the key", () => {
  assert.equal(gt("q_km_v", "ro", { km: 25 }), "25 km");
  assert.equal(gt("l_copy", "xx"), "Copy");
  assert.equal(gt("nope", "en"), "nope");
});

test("every key the screens ask for exists, and none is left unused", () => {
  const src = ["components/portfolio/GridQueue.jsx", "components/portfolio/GridLetter.jsx", "components/portfolio/GridPanel.jsx", "components/portfolio/LayoutFiles.jsx", "components/portfolio/PowerCheck.jsx", "app/(app)/projects/[id]/GridPower.jsx"]
    .map((f) => fs.readFileSync(new URL("../" + f, import.meta.url), "utf8")).join("\n");
  for (const [, k] of src.matchAll(/gt\("([a-z_]+[a-z])"/g)) assert.ok(GT[k], k);
  // the rest are built from a start: a state, a type, a place, an issue, a missing item
  const built = /^(q_t_|q_s_|l_m_|l_(ro|en)$|p_w_|p_x_)/;
  for (const k of Object.keys(GT)) assert.ok(built.test(k) || src.includes(`"${k}"`), `${k} is not used`);
});
