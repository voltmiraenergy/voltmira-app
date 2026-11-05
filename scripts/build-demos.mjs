// scripts/build-demos.mjs: writes app/_verify/demoData.json, the invented demonstration proposals of /verify, from lib/offerDemos.js.
// Run it after editing lib/offerDemos.js (lib/offerDemos.test.js fails while the two disagree). Nothing here reads a real document.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { demoData } from "../lib/offerDemos.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = path.join(root, "app", "_verify", "demoData.json");
fs.writeFileSync(file, JSON.stringify(demoData()) + "\n");
console.log("demo proposals written to", path.relative(root, file));
