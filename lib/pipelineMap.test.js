import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pipelinePlaces, hasPlace } from "./pipelineMap.js";

const row = (id, lat, lon, phase, lost = false) => ({ p: { id, lat, lon }, w: { phase, lost } });

test("only quotes with a real position go on the map, each in its phase; lost ones are left out", () => {
  const { points, counts, unplaced } = pipelinePlaces([
    row("a", 47.02, 28.83, "sell"),
    row("b", "46.83", "29.48", "close"),
    row("c", 47.76, 27.93, "build"),
    row("d", 47.1, 28.9, "run"),
    row("e", null, null, "sell"),
    row("f", 0, 0, "build"),
    row("g", 47.0, 28.8, "sell", true),
    { p: { id: "h", lat: 47, lon: 28 } },
  ]);
  assert.deepEqual(points.map((x) => [x.id, x.phase]), [["a", "sell"], ["b", "close"], ["c", "build"], ["d", "run"]]);
  assert.equal(points[1].lat, 46.83);
  assert.deepEqual(counts, { sell: 1, close: 1, build: 1, run: 1 });
  // the two open quotes with no usable position are counted, so the page can say so; the lost one is not
  assert.equal(unplaced, 2);
});

test("a position must be a number inside the map, never 0,0 or empty", () => {
  assert.equal(hasPlace({ lat: 47, lon: 28.8 }), true);
  assert.equal(hasPlace({ lat: "", lon: 28 }), false);
  assert.equal(hasPlace({ lat: 91, lon: 28 }), false);
  assert.equal(hasPlace({ lat: 0, lon: 0 }), false);
  assert.equal(hasPlace(null), false);
});

test("the Offers page leads to the clients' map, old links to its own map too; the older map tells phases apart by shape as well as colour", () => {
  const page = readFileSync(new URL("../app/(app)/projects/page.jsx", import.meta.url), "utf8");
  assert.match(page, /show === "map"\) redirect\("\/dashboard\/map"\)/);
  assert.match(readFileSync(new URL("../app/(app)/projects/Offers.jsx", import.meta.url), "utf8"), /href="\/dashboard\/map"/);
  const css = readFileSync(new URL("../app/(app)/projects/quotes.css", import.meta.url), "utf8");
  // offers are a hollow ring, signed a dot, building a diamond, running a square: never colour alone
  // (the ring and the dot stay round when every other corner went square on 2026-12-24, so the shapes still differ)
  assert.match(css, /\.pm-sell\s*\{[^}]*border-radius:\s*50%[^}]*border:/);
  assert.match(css, /\.pm-close\s*\{[^}]*border-radius:\s*50%/);
  assert.match(css, /\.pm-build\s*\{[^}]*rotate\(45deg\)/);
  assert.match(css, /\.pm-run\s*\{[^}]*border-radius:\s*0/);
  const map = readFileSync(new URL("../components/PipelineMap.jsx", import.meta.url), "utf8");
  assert.match(map, /aria-pressed/);
  // what the installer reads (not the code comments) keeps the house rules: no em dash, middle dot or tick
  const shown = map.split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l)).join("\n");
  assert.doesNotMatch(shown, /\u2014|\u00b7|\u2713/);
});
