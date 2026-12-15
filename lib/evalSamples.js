// lib/evalSamples.js: how scripts/eval-offers.mjs finds its samples and prepares page images, kept apart from the script so it can be tested
// without files or a model.
//
// A sample is either one text document (NN-name.pdf, .xlsx or .csv with NN-name.truth.json beside it) or a folder (NN-name/ with truth.json
// inside) for a photo, a scan or a set of documents; the truth file lists the folder's files (eval/README.md).
//
// Page images go to the reader exactly as the proposal check page would send them. The page draws every picture as a JPEG with the long
// side at most DOC_LIMITS.imageLongSide; this module never redraws, so an image larger than that is refused with what to do instead,
// rather than sent at a size the model would never see in the browser.
import { DOC_LIMITS, IMAGE_LIMITS, imageSize } from "./docLimits.js";
import { MAX_PAGES } from "./studyPages.js";

const TEXT = /\.(pdf|xlsx|csv)$/i;
const IMAGE = /\.(jpe?g|png|webp)$/i;
export const isImageName = (name) => IMAGE.test(String(name));

/** The kind of picture the bytes hold, from their first bytes (never from the file name), or null. */
export function sniffImage(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (u.length < 12) return null;
  if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47) return "image/png";
  if (u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return "image/jpeg";
  const tag = (i) => String.fromCharCode(u[i], u[i + 1], u[i + 2], u[i + 3]);
  if (tag(0) === "RIFF" && tag(8) === "WEBP") return "image/webp";
  return null;
}

/**
 * The samples in a folder listing, in name order: a text file (its truth file beside it) or a folder (its truth file inside).
 * @param {Array<{name:string, dir:boolean}>} entries
 * @returns {Array<{name:string, kind:"file"|"folder"}>}
 */
export function samplesIn(entries) {
  return entries
    .filter((e) => !e.name.startsWith(".") && (e.dir || TEXT.test(e.name)))
    .map((e) => ({ name: e.name, kind: e.dir ? "folder" : "file" }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

/** What to tell the person who prepared a sample when its pictures cannot be sent as they are. */
export const IMAGE_PROBLEMS = {
  no_pages: "the document lists no page images",
  too_many_pages: `more than ${MAX_PAGES} page images (the page sends at most ${MAX_PAGES})`,
  not_an_image: "a file is not a JPEG, PNG or WebP picture",
  unreadable_image: "the size of a picture cannot be read",
  image_too_big: `a picture is larger than ${DOC_LIMITS.imageLongSide} px on its long side: export it at most that size, which is what the page sends`,
  image_too_large: "one picture is too large to send: save it as a JPEG of lower quality",
  images_too_large: "the pictures together are too large to send: save them as JPEGs of lower quality",
};

/**
 * Page images as the page would send them, numbered from 1 in the order listed.
 * @param {Array<{name:string, bytes:Uint8Array}>} files
 * @param {(bytes:Uint8Array)=>string} [toBase64]
 * @returns {{ok:true, images:Array<{n:number, media:string, data:string}>} | {ok:false, code:string, page?:number}}
 */
export function pageImages(files, toBase64 = (b) => Buffer.from(b).toString("base64")) {
  if (!files.length) return { ok: false, code: "no_pages" };
  if (files.length > MAX_PAGES) return { ok: false, code: "too_many_pages" };
  const images = [];
  let total = 0;
  for (const [i, f] of files.entries()) {
    const page = i + 1;
    const media = isImageName(f.name) ? sniffImage(f.bytes) : null;
    if (!media) return { ok: false, code: "not_an_image", page };
    const size = imageSize(f.bytes);
    if (!size) return { ok: false, code: "unreadable_image", page };
    if (Math.max(size.w, size.h) > DOC_LIMITS.imageLongSide) return { ok: false, code: "image_too_big", page };
    const data = toBase64(f.bytes);
    if (data.length > IMAGE_LIMITS.pageChars) return { ok: false, code: "image_too_large", page };
    total += data.length;
    images.push({ n: page, media, data });
  }
  if (total > IMAGE_LIMITS.totalChars) return { ok: false, code: "images_too_large" };
  return { ok: true, images };
}
