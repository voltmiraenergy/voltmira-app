// app/_verify/label.js: the offer label (lib/offerLabel.js) on the page, drawn as DOM with text only (never markup from a result).
import { el } from "./dom.js";
import { labelOf, labelTree, labelKeyTree } from "../../lib/offerLabel.js";
import { formats } from "./facts.js";

function build(n, parent) {
  const node = el(n.t === "section" || n.t === "p" || n.t === "span" || n.t === "b" ? n.t : "div", n.c || "", parent, n.x != null ? n.x : null);
  if (n.s && node.style) for (const [k, v] of Object.entries(n.s)) node.style[k] = v;
  if (n.a) for (const [k, v] of Object.entries(n.a)) if (/^(aria-[a-z]+|role)$/.test(k) && node.setAttribute) node.setAttribute(k, v);
  for (const c of n.k || []) build(c, node);
  return node;
}

/** Draw the label of an assessment into `parent`. */
export function renderLabel(parent, a, { t, lang, date = null, example = false }) {
  const { n0, n1 } = formats(lang);
  return build(labelTree(labelOf(a), { t, n0, n1, lang, date, example }), parent);
}

/** The key under a label: what the band, the thin line and the tall mark of a number line mean. */
export const renderLabelKey = (parent, { t }) => build(labelKeyTree(t), parent);
