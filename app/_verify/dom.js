// app/_verify/dom.js: the few DOM helpers the /verify page uses. Everything the page shows from a document or from the server goes in
// with textContent, never as markup.
export const $ = (sel, root = document) => root.querySelector(sel);

/** Create an element, give it a class and a text, and append it to a parent. */
export function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

let seq = 0;
export const uid = (p = "f") => `${p}${++seq}`;

/** A number formatter for the page's language. */
export function formatter(lang) {
  const f = new Intl.NumberFormat(lang || "en", { maximumFractionDigits: 2 });
  return (n) => (n == null || !Number.isFinite(Number(n)) ? "" : f.format(Number(n)));
}

/** "{name}" placeholders filled from a plain object. */
export const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (_, k) => (p && p[k] != null ? p[k] : `{${k}}`));

/** The page's strings: the hidden #jsStrings block the server filled in the visitor's language. */
export function strings(root = document) {
  const T = {};
  for (const n of root.querySelectorAll("#jsStrings [data-k]")) T[n.getAttribute("data-k")] = n.textContent;
  return { T, t: (k, p) => fill(T[k] != null ? T[k] : k, p) };
}
