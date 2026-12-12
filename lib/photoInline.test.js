// The makers' photos in the offer PDF (lib/photoInline.js, 2026-12-06): a large studio photo is shrunk, not dropped (the
// Phono Solar panel, 727 KB, printed as a sun icon), and without sharp the old rule still holds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { toDataUri } from "./photoInline.js";

async function bigPng() {
  const sharp = (await import("sharp")).default;
  // 900 x 900 of random noise: well over 600 KB as a PNG (noise does not compress), like a maker's studio shot
  const { randomBytes } = await import("node:crypto");
  return sharp(randomBytes(900 * 900 * 3), { raw: { width: 900, height: 900, channels: 3 } }).png().toBuffer();
}

test("a photo over 600 KB is shrunk to a small webp instead of being left out", async () => {
  const buf = await bigPng();
  assert.ok(buf.length > 600_000, `the test photo is large: ${buf.length}`);
  const uri = await toDataUri(buf, "image/png");
  assert.ok(uri && uri.startsWith("data:image/webp;base64,"), "a webp data URI");
  const out = Buffer.from(uri.split(",")[1], "base64");
  const meta = await (await import("sharp")).default(out).metadata();
  assert.ok(meta.width <= 320 && meta.height <= 320, `at most 320 px: ${meta.width}x${meta.height}`);
  assert.ok(out.length < 200_000, `small: ${out.length}`);
});

test("without sharp, a small photo goes in as it came and a large one is still left out", async () => {
  const small = Buffer.alloc(5000, 1);
  assert.equal(await toDataUri(small, "image/png", { sharp: null }), `data:image/png;base64,${small.toString("base64")}`);
  assert.equal(await toDataUri(Buffer.alloc(700_000, 1), "image/png", { sharp: null }), null);
});

test("bytes that are not an image are never shrunk into one", async () => {
  const junk = Buffer.from("<html>not a photo</html>".repeat(20));
  const uri = await toDataUri(junk, "image/png");
  assert.ok(uri === null || uri.startsWith("data:image/png;base64,"), "either left out or passed as it came (small)");
});
