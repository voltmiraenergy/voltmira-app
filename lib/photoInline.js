// lib/photoInline.js — SERVER only. The makers' product photos for the printed offer (PrintSheet.jsx), fetched once
// and put into the page as data: images. A photo hotlinked from a maker's site sometimes refuses or times out, and the
// PDF then printed a broken-image icon next to the equipment; fetched first, a photo that fails is simply left out.
//
// Size (2026-12-06): a photo used to be dropped above 600 KB, so a maker's large studio shot (Phono Solar's panel, 727 KB)
// printed as the kind icon. Now anything up to 4 MB is accepted and shrunk with sharp (shipped with Next) to a 320 px
// webp of a few kilobytes: the PDF prints it at 11 to 14 mm, so nothing is lost. If sharp cannot load, the old rule holds:
// a photo is used as it came when it is under 600 KB, and left out above.
// Only https images, 3 seconds each, remembered for a day.
const cache = new Map();   // url -> { at, data }
const DAY = 864e5;
const MAX_IN = 4_000_000;      // what is fetched at all
const MAX_RAW = 600_000;       // what may go into the page unshrunk
const EDGE = 320;              // the longest side of a shrunk photo, in px

let sharpP = null;
/** sharp, or null when it cannot load here (then photos are used as they came). */
const loadSharp = () => (sharpP ||= import("sharp").then((m) => m.default || m).catch(() => null));

/** A data URI for an image buffer: shrunk to EDGE px as webp when sharp is there, else the bytes as they came (small ones only). */
export async function toDataUri(buf, type, { sharp = undefined } = {}) {
  const s = sharp === undefined ? await loadSharp() : sharp;
  if (s) {
    try {
      // flattened onto white: printed with multiply on the cream page it looks the same as a transparent PNG, and webp stays small
      const out = await s(buf, { failOn: "none" })
        .rotate()
        .resize({ width: EDGE, height: EDGE, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" })
        .webp({ quality: 82 })
        .toBuffer();
      if (out.length >= 200) return `data:image/webp;base64,${out.toString("base64")}`;
    } catch { /* not an image sharp can read: the raw rule below decides */ }
  }
  if (buf.length > MAX_RAW) return null;
  return `data:${type};base64,${buf.toString("base64")}`;
}

async function one(url) {
  const hit = cache.get(url);
  if (hit && Date.now() - hit.at < DAY) return hit.data;
  let data = null;
  try {
    if (!/^https:\/\//.test(url)) throw new Error("not https");
    const res = await fetch(url, { signal: AbortSignal.timeout(3000), headers: { accept: "image/*" } });
    const type = String(res.headers.get("content-type") || "").split(";")[0].trim();
    if (!res.ok || !/^image\/(png|jpe?g|webp|gif)$/.test(type)) throw new Error("not an image");
    if ((Number(res.headers.get("content-length")) || 0) > MAX_IN) throw new Error("size");
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > MAX_IN || buf.length < 200) throw new Error("size");
    data = await toDataUri(buf, type);
  } catch { data = null; }
  cache.set(url, { at: Date.now(), data });
  return data;
}

/** { url: dataUri } for the photos that loaded; the others are absent. */
export async function inlinePhotos(urls) {
  const list = [...new Set((urls || []).filter(Boolean))].slice(0, 8);
  const out = {};
  await Promise.all(list.map(async (u) => { const d = await one(u); if (d) out[u] = d; }));
  return out;
}
