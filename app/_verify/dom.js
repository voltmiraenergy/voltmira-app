// app/_verify/dom.js: the few DOM helpers the /verify page uses. Everything the page shows from a document or from the server goes in
// with textContent, never as markup.
import { fillWords } from "../../lib/plural.js";

export const $ = (sel, root = document) => root.querySelector(sel);

/** Create an element, give it a class and a text, and append it to a parent. */
export function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}

/**
 * The VoltMira loading mark (public/vm/loader.css): the logo tile writing its three strokes, beside a line of text. Returns the outer
 * element (a status for screen readers) and the text node to update; built with the DOM API, never from markup.
 */
export function loaderLine(cls) {
  const NS = "http://www.w3.org/2000/svg";
  const box = el("p", ["vm-ld", "vm-ld-inline", cls].filter(Boolean).join(" "));
  box.setAttribute("role", "status");
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "vm-ld-mark"); svg.setAttribute("viewBox", "0 0 34 34"); svg.setAttribute("aria-hidden", "true"); svg.setAttribute("focusable", "false");
  const rect = document.createElementNS(NS, "rect");
  rect.setAttribute("width", "34"); rect.setAttribute("height", "34"); rect.setAttribute("rx", "8"); rect.setAttribute("fill", "#142A21");
  svg.appendChild(rect);
  for (const [d, c] of [["M8 25 L14 12", "#C4543B"], ["M14.5 25 L20.5 9", "#E89B2D"], ["M21 25 L27 6.5", "#3FAE6A"]]) {
    const path = document.createElementNS(NS, "path");
    path.setAttribute("d", d); path.setAttribute("pathLength", "1"); path.setAttribute("stroke", c);
    svg.appendChild(path);
  }
  const sun = document.createElementNS(NS, "circle");
  sun.setAttribute("cx", "20.5"); sun.setAttribute("cy", "9"); sun.setAttribute("r", "2.1"); sun.setAttribute("fill", "#E89B2D");
  svg.appendChild(sun);
  box.appendChild(svg);
  const text = el("span", "vm-ld-text", box);
  return { box, text };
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

/** "{name}" placeholders filled from a plain object; "{name#form|form}" also writes the word the count takes in the language (lib/plural.js). */
export const fill = (s, p, lang) => fillWords(s, p, lang);

/** The page's strings: the hidden #jsStrings block the server filled in the visitor's language. */
export function strings(root = document) {
  const T = {};
  for (const n of root.querySelectorAll("#jsStrings [data-k]")) T[n.getAttribute("data-k")] = n.textContent;
  const lang = (document.documentElement && document.documentElement.lang) || "en";
  return { T, t: (k, p) => fill(T[k] != null ? T[k] : k, p, lang) };
}
