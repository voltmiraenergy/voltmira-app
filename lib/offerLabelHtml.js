// lib/offerLabelHtml.js — the offer label (lib/offerLabel.js labelTree) as escaped HTML, for the signed PDF and for the pages rendered on the
// server (the homepage and the offer check's first screen show a real label made by the engine for the invented demonstration offer).
// Every text and attribute is escaped; styles are only the positions on the number line, written by the code, never by a document.
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TAGS = new Set(["section", "div", "p", "span", "b"]);

export function treeToHtml(n) {
  if (n == null) return "";
  if (typeof n === "string") return esc(n);
  const tag = TAGS.has(n.t) ? n.t : "div";
  const attrs = [];
  if (n.c) attrs.push(`class="${esc(n.c)}"`);
  if (n.s) attrs.push(`style="${esc(Object.entries(n.s).map(([k, v]) => `${k}:${v}`).join(";"))}"`);
  if (n.a) for (const [k, v] of Object.entries(n.a)) if (/^(aria-[a-z]+|role)$/.test(k)) attrs.push(`${k}="${esc(v)}"`);
  const inner = (n.x != null ? esc(n.x) : "") + (n.k || []).map(treeToHtml).join("");
  return `<${tag}${attrs.length ? " " + attrs.join(" ") : ""}>${inner}</${tag}>`;
}
