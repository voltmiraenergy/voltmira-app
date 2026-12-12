// app/_verify/blackout.js: one picture of a page, on which the person blacks out what they do not want sent. What the canvas shows is
// what is sent: the boxes are drawn fully black on the picture itself, and the picture sent is that canvas (lib/readerWorker.js drew the
// page or photo as a JPEG without camera data; nothing else of the file goes anywhere).
//
// With a mouse, dragging draws a box. On a touch screen a drag scrolls the page, so drawing is a mode the person turns on ("Draw boxes")
// and off again. The strip buttons black out the top or the bottom of the page without drawing (also for the keyboard). Undo removes
// the last box. Boxes are kept in the picture's own pixels, so the canvas can be shown at any width.
import { el } from "./dom.js";

const STRIP = 0.12;    // one press of a strip button covers this share of the page's height, the next press as much again
const MIN_BOX = 6;     // pixels of the picture: a tap is not a box

/** A Blob as base64, without a data: prefix. */
export async function base64Of(blob) {
  const u = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}

/**
 * @param {HTMLElement} parent
 * @param {{ blob: Blob, w: number, h: number, label: string }} pic  the picture as the Worker drew it
 * @param {(k: string, p?: object) => string} t
 * @param {() => void} onChange  called when a box is added or removed
 */
export function createBlackout(parent, pic, t, onChange = () => {}) {
  const wrap = el("div", "bo", parent);
  const bar = el("div", "bo-bar", wrap);
  const drawBtn = el("button", "btn btn-ghost btn-sm bo-draw", bar, t("bo_draw"));
  drawBtn.type = "button";
  drawBtn.setAttribute("aria-pressed", "false");
  const topBtn = el("button", "btn btn-ghost btn-sm", bar, t("bo_top"));
  const botBtn = el("button", "btn btn-ghost btn-sm", bar, t("bo_bottom"));
  const undoBtn = el("button", "btn btn-ghost btn-sm", bar, t("bo_undo"));
  for (const b of [topBtn, botBtn, undoBtn]) b.type = "button";
  const count = el("span", "bo-n fine", bar);
  const canvas = el("canvas", "bo-c", wrap);
  canvas.width = pic.w; canvas.height = pic.h;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", pic.label);
  const ctx = canvas.getContext("2d");
  const boxes = [];
  let img = null, drawing = false, drag = null;

  function paint() {
    if (!img) return;
    ctx.drawImage(img, 0, 0, pic.w, pic.h);
    ctx.fillStyle = "#000";
    for (const b of drag ? [...boxes, drag] : boxes) ctx.fillRect(b.x, b.y, b.w, b.h);
  }
  function changed() {
    paint();
    undoBtn.disabled = !boxes.length;
    count.textContent = boxes.length ? t("bo_count", { n: boxes.length }) : "";
    onChange();
  }
  createImageBitmap(pic.blob).then((b) => { img = b; paint(); }, () => { el("p", "verr", wrap, t("bo_failed")); });

  // where a pointer is, in the picture's own pixels
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: Math.max(0, Math.min(pic.w, ((e.clientX - r.left) / r.width) * pic.w)), y: Math.max(0, Math.min(pic.h, ((e.clientY - r.top) / r.height) * pic.h)) };
  };
  const norm = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });
  const setDrawing = (on) => {
    drawing = on;
    wrap.classList.toggle("bo-on", on);
    drawBtn.setAttribute("aria-pressed", String(on));
    drawBtn.textContent = t(on ? "bo_draw_done" : "bo_draw");
  };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" && !drawing) return;   // a finger scrolls unless drawing is on
    if (e.button !== 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const start = at(e);
    drag = { ...start, w: 0, h: 0, start };
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const b = norm(drag.start, at(e));
    drag = { ...b, start: drag.start };
    paint();
  });
  const end = () => {
    if (!drag) return;
    const { x, y, w, h } = drag;
    drag = null;
    if (w >= MIN_BOX && h >= MIN_BOX) boxes.push({ x, y, w, h });
    changed();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", () => { drag = null; paint(); });
  drawBtn.addEventListener("click", () => setDrawing(!drawing));
  // a strip grows with each press: the first covers the top eighth or so, the next as much again
  const strip = (top) => {
    const h = Math.round(pic.h * STRIP);
    const last = boxes.filter((b) => b.strip === (top ? "top" : "bottom")).length;
    const y = top ? 0 : Math.max(0, pic.h - h * (last + 1));
    boxes.push({ x: 0, y, w: pic.w, h: top ? h * (last + 1) : pic.h - y, strip: top ? "top" : "bottom" });
    changed();
  };
  topBtn.addEventListener("click", () => strip(true));
  botBtn.addEventListener("click", () => strip(false));
  undoBtn.addEventListener("click", () => { boxes.pop(); changed(); });
  undoBtn.disabled = true;

  return {
    get boxes() { return boxes.length; },
    /**
     * The picture as it will be sent: the Worker's JPEG untouched when nothing was blacked out, else the canvas as shown. A lower
     * `quality` re-draws it smaller in bytes (the same pixels), for a document that would not fit otherwise.
     */
    async export(quality = null) {
      if (!boxes.length && quality == null) return { media: "image/jpeg", data: await base64Of(pic.blob) };
      if (!img) throw new Error("not_drawn");
      drag = null;
      paint();
      const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", quality == null ? 0.82 : quality));
      return { media: "image/jpeg", data: await base64Of(blob) };
    },
    destroy() { if (img && img.close) img.close(); wrap.remove(); },
  };
}
