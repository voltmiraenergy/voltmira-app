// app/my/_components/OfferLabel.jsx: the offer label (lib/offerLabel.js) of a saved Verify analysis, drawn on the server as React elements. The
// same tree the offer check, the homepage and the PDF draw: text only (React escapes every word), and the only styles are the number lines'
// positions, written by the code. Its look is /verify/label.css, which the page that shows it loads.
import { labelOf, labelTree } from "../../../lib/offerLabel.js";
import { wordsFor } from "../../../lib/verifyWords.js";
import { formats } from "../../_verify/facts.js";

const TAGS = new Set(["p", "span", "b"]);

function Node({ n }) {
  const Tag = TAGS.has(n.t) ? n.t : "div";
  const props = {};
  if (n.c) props.className = n.c;
  if (n.s) props.style = n.s;
  if (n.a) for (const [k, v] of Object.entries(n.a)) if (/^(aria-[a-z]+|role)$/.test(k)) props[k] = v;
  return (
    <Tag {...props}>
      {n.x != null ? n.x : null}
      {(n.k || []).map((c, i) => <Node key={i} n={c} />)}
    </Tag>
  );
}

/** @param {{ assessment: object, lang: string, mini?: boolean, date?: string|null }} p */
export default function OfferLabel({ assessment, lang, mini = false, date = null }) {
  const code = ["ro", "ru", "en"].includes(lang) ? lang : "en";
  const { n0, n1 } = formats(code);
  return <Node n={labelTree(labelOf(assessment), { t: wordsFor(code), n0, n1, lang: code, mini, date })} />;
}
