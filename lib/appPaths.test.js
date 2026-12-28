// The session gate knows every signed-in page (lib/appPaths.js, proxy.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { APP_PATHS, isAppPath } from "./appPaths.js";

test("every folder of the signed-in app is behind the session gate", () => {
  const dirs = readdirSync(new URL("../app/(app)/", import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => "/" + d.name);
  assert.deepEqual(dirs.filter((d) => !APP_PATHS.includes(d)), []);
  assert.match(readFileSync(new URL("../proxy.js", import.meta.url), "utf8"), /isAppPath\(path\)/);
});

test("a page under it counts, a page that only starts like it does not", () => {
  assert.ok(isAppPath("/grid") && isAppPath("/projects/123/invoice"));
  assert.ok(!isAppPath("/gridlock") && !isAppPath("/") && !isAppPath("/p/abc") && !isAppPath("/api/projects"));
});
