import { test } from "node:test";
import assert from "node:assert/strict";
import { samplesIn, sniffImage, pageImages, isImageName, IMAGE_PROBLEMS } from "./evalSamples.js";
import { DOC_LIMITS, IMAGE_LIMITS } from "./docLimits.js";
import { MAX_PAGES } from "./studyPages.js";

// the smallest headers that say what a picture is and how big: no picture data is needed to measure them
const png = (w, h) => {
  const u = new Uint8Array(40);
  u.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(u.buffer).setUint32(16, w);
  new DataView(u.buffer).setUint32(20, h);
  return u;
};
const jpeg = (w, h) => {
  const u = new Uint8Array(40);
  u.set([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x02, 0xff, 0xc0, 0x00, 0x11, 0x08]);
  new DataView(u.buffer).setUint16(11, h);
  new DataView(u.buffer).setUint16(13, w);
  return u;
};

test("samples are the text documents and the sample folders, in name order; truth files and notes are not samples", () => {
  const got = samplesIn([
    { name: "02-b.xlsx", dir: false }, { name: "02-b.truth.json", dir: false }, { name: "01-a.pdf", dir: false }, { name: "notes.md", dir: false },
    { name: "03-photo", dir: true }, { name: ".hidden", dir: true }, { name: "04-c.CSV", dir: false },
  ]);
  assert.deepEqual(got, [{ name: "01-a.pdf", kind: "file" }, { name: "02-b.xlsx", kind: "file" }, { name: "03-photo", kind: "folder" }, { name: "04-c.CSV", kind: "file" }]);
});

test("a picture is known by its bytes, never by its name", () => {
  assert.equal(sniffImage(png(10, 10)), "image/png");
  assert.equal(sniffImage(jpeg(10, 10)), "image/jpeg");
  assert.equal(sniffImage(new TextEncoder().encode("%PDF-1.7 not a picture at all")), null);
  assert.equal(isImageName("p1.JPG") && isImageName("p2.webp") && !isImageName("p.pdf"), true);
  // a PNG saved with a .jpg name is sent as what it is
  const r = pageImages([{ name: "p1.jpg", bytes: png(1200, 800) }]);
  assert.equal(r.ok, true);
  assert.equal(r.images[0].media, "image/png");
  assert.deepEqual(pageImages([{ name: "p1.jpg", bytes: new TextEncoder().encode("this text only looks like a picture by its name") }]), { ok: false, code: "not_an_image", page: 1 });
});

test("page images are sent as the page would send them, or refused with what to do", () => {
  const side = DOC_LIMITS.imageLongSide;
  const ok = pageImages([{ name: "1.png", bytes: png(side, 1000) }, { name: "2.jpg", bytes: jpeg(900, side) }]);
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.images.map((p) => [p.n, p.media]), [[1, "image/png"], [2, "image/jpeg"]]);
  assert.equal(typeof ok.images[0].data, "string");

  assert.deepEqual(pageImages([{ name: "1.png", bytes: png(1000, 800) }, { name: "2.png", bytes: png(side + 1, 800) }]), { ok: false, code: "image_too_big", page: 2 });
  assert.deepEqual(pageImages([]), { ok: false, code: "no_pages" });
  assert.equal(pageImages(Array.from({ length: MAX_PAGES + 1 }, (_, i) => ({ name: i + ".png", bytes: png(100, 100) }))).code, "too_many_pages");
  // the limits on what one request may carry
  assert.deepEqual(pageImages([{ name: "1.png", bytes: png(100, 100) }], () => "x".repeat(IMAGE_LIMITS.pageChars + 1)), { ok: false, code: "image_too_large", page: 1 });
  const three = [1, 2, 3].map((n) => ({ name: n + ".png", bytes: png(100, 100) }));
  assert.deepEqual(pageImages(three, () => "x".repeat(Math.ceil(IMAGE_LIMITS.totalChars / 3) + 1)), { ok: false, code: "images_too_large" });
  for (const code of ["no_pages", "too_many_pages", "not_an_image", "unreadable_image", "image_too_big", "image_too_large", "images_too_large"]) assert.ok(IMAGE_PROBLEMS[code], code + " is explained");
});
