// scripts/vendor-leaflet.mjs: copies the installed Leaflet (the map library the editor's roof designer already uses) into
// public/landing/vendor/leaflet/ (git-ignored), so the public pages can load it from this site when a visitor picks an address.
// Served from voltmira.com, it needs no outside script host in any page's policy (lib/csp.js).
//
// Run by `npm run dev` and `npm run build` (predev, prebuild), so the copy always matches the version in the lockfile.
// Run it by hand when the dev server was started without npm.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = path.join(root, "node_modules", "leaflet");
const out = path.join(root, "public", "landing", "vendor", "leaflet");
fs.mkdirSync(path.join(out, "images"), { recursive: true });

for (const f of ["leaflet.js", "leaflet.css"]) fs.copyFileSync(path.join(src, "dist", f), path.join(out, f));
// the stylesheet's own pictures (layer and marker icons), kept beside it so its relative links work
for (const f of fs.readdirSync(path.join(src, "dist", "images"))) fs.copyFileSync(path.join(src, "dist", "images", f), path.join(out, "images", f));
// the licence (BSD 2-clause) travels with the code
fs.copyFileSync(path.join(src, "LICENSE"), path.join(out, "LICENSE.txt"));

const version = JSON.parse(fs.readFileSync(path.join(src, "package.json"), "utf8")).version;
console.log(`leaflet ${version} copied to public/landing/vendor/leaflet/`);
