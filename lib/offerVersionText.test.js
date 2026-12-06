// lib/offerVersionText.js and the phase 3 client texts (app/p/[code]/text.js): four languages, the same
// placeholders in each, none of the banned marks (an em dash, a middle dot outside the kWh unit, a check mark), and
// every key the new files ask for exists.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { OVT, ovt } from "./offerVersionText.js";
import { PP } from "../app/p/[code]/text.js";

const LANGS = ["en", "ro", "ru", "uk"];
const holes = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
const banned = (s) => /[—✓✔]/.test(s) || /·/.test(String(s).replace(/кВт·(ч|год)/g, ""));

test("every installer text in four languages, the same placeholders, no banned marks", () => {
  for (const [k, row] of Object.entries(OVT)) {
    for (const l of LANGS) assert.ok(typeof row[l] === "string" && row[l].trim(), `${k} ${l}`);
    for (const l of LANGS) assert.equal(holes(row[l]), holes(row.en), `${k} ${l} placeholders`);
    for (const l of LANGS) assert.ok(!banned(row[l]), `${k} ${l} has a banned mark`);
  }
  assert.equal(ovt("v_n", "ro", { n: 3 }), "Versiunea 3");
});

test("the new client texts exist in four languages with no banned marks", () => {
  for (const k of ["w4_ver", "call_msg", "call_msg_ph", "dec_btn", "dec_h", "dec_p", "dec_r_price", "dec_r_time", "dec_r_other_offer", "dec_r_other", "dec_note", "dec_send", "dec_sending", "dec_done", "dec_failed"]) {
    for (const l of LANGS) assert.ok(PP[k]?.[l], `${k} ${l}`);
    for (const l of LANGS) assert.ok(!banned(PP[k][l]), `${k} ${l}`);
  }
});

test("every key the new files ask for exists", () => {
  const files = ["../app/offer-preview/[id]/page.jsx", "../app/offer-preview/[id]/PreviewBar.jsx", "../app/(app)/projects/[id]/OfferHistory.jsx",
    "../app/api/projects/[id]/offer-preview-pdf/route.js", "../app/(app)/projects/[id]/editor.jsx"];
  for (const f of files) {
    const s = fs.readFileSync(new URL(f, import.meta.url), "utf8");
    for (const m of s.matchAll(/ovt\("(\w+)"[,)]/g)) assert.ok(OVT[m[1]], `${f}: ${m[1]}`);
  }
  // the change and reason keys are built from data: each one the code can produce exists
  for (const k of ["kw", "batt", "cons", "price", "loan", "gear", "options", "terms", "pay", "intro", "client", "usage", "settings", "fx", "roof"]) assert.ok(OVT["ch_" + k], k);
  for (const r of ["price", "time", "other_offer", "other"]) assert.ok(OVT["dr_" + r] && PP["dec_r_" + r], r);
  const tracker = fs.readFileSync(new URL("../app/p/[code]/tracker.jsx", import.meta.url), "utf8");
  for (const m of tracker.matchAll(/ppt\("(\w+)"[,)]/g)) assert.ok(PP[m[1]], `tracker: ${m[1]}`);
});
