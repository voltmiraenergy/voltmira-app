// lib/paperText.js: a contract or an act, from plain text to a paper (2026-12-25). The installer edits these papers as plain text
// (lib/legalDocs.js writes the first draft), and that text is what is kept and sent. This reads it back into the parts a paper is
// made of, so it prints and shows as one (components/PaperText.jsx): the title, the articles, the lists and the two signatures side
// by side. Not a word is changed, added or left out; a line it does not recognise is simply a paragraph. Pure, no I/O.

/** Where the second column of a signature block starts, in characters. */
export const SIGN_COL = 46;

/** Two columns in plain text: the second starts at the same place on every line, whatever the first one says. */
export function twoCols(a, b, at = SIGN_COL) {
  const left = String(a);
  return left.length < at - 1 ? left.padEnd(at) + b : `${left}      ${b}`;
}

const LETTER = /\p{L}/u, SMALL = /\p{Ll}/u;
const capitals = (s) => LETTER.test(s) && !SMALL.test(s);
const RULE = /^_{5,}$/;

/**
 * @param {string} text
 * @returns {Array<{ t: "title"|"meta"|"h"|"p", text: string } | { t: "kv", k: string, v: string }
 *   | { t: "li", mark: string, text: string } | { t: "gap" }
 *   | { t: "sign", left: Array<{ text: string, rule: boolean }>, right: Array<{ text: string, rule: boolean }> }>}
 */
export function paperBlocks(text) {
  const out = [];
  let words = 0; // lines with something on them, so far
  let sign = null; // the signature block being read
  for (const raw of String(text ?? "").replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) { if (!sign && out.length && out[out.length - 1].t !== "gap") out.push({ t: "gap" }); continue; }
    const two = /^(\S.*?)\s{5,}(\S.*)$/.exec(line);
    if (two) {
      if (!sign) { sign = { t: "sign", left: [], right: [] }; out.push(sign); }
      sign.left.push({ text: two[1], rule: RULE.test(two[1]) });
      sign.right.push({ text: two[2], rule: RULE.test(two[2]) });
      words++;
      continue;
    }
    sign = null;
    const kv = line.length <= 120 && /^([^:]{2,44}):\s+(\S.*)$/.exec(line);
    const li = /^([-•]|\d{1,2}[.)])\s+(\S.*)$/.exec(line);
    if (words === 0 && capitals(line) && line.length <= 90) out.push({ t: "title", text: line });
    else if (words === 1 && out[0]?.t === "title" && /^(Nr|No|№)[.\s]/.test(line)) out.push({ t: "meta", text: line });
    else if (/^(ART|Art|СТ|Ст)\.?\s*\d+/.test(line) && line.length <= 110) out.push({ t: "h", text: line });
    else if (li) out.push({ t: "li", mark: li[1], text: li[2] });
    else if (kv) out.push({ t: "kv", k: kv[1], v: kv[2] });
    else if (capitals(line) && line.length <= 90 && !/_{3,}/.test(line)) out.push({ t: "h", text: line });
    else out.push({ t: "p", text: line });
    words++;
  }
  while (out.length && out[out.length - 1].t === "gap") out.pop();
  return out;
}

/**
 * The paper's styles under one selector. Plain rules only, each naming the scope: the print route is sent the rules whose
 * selector names it (LegalDocsModal.jsx downloadCleanPdf), and nothing else.
 */
export const paperCss = (scope) => [
  `${scope}{font-family:Inter,system-ui,sans-serif;font-size:12.5px;line-height:1.55;color:#14211b;margin:0}`,
  `${scope} .pt-title{font:700 1.44em/1.3 Inter,system-ui,sans-serif;letter-spacing:-.01em;color:#14211b;margin:0 0 2px}`,
  `${scope} .pt-meta{color:#5a675f;margin:0 0 10px}`,
  `${scope} .pt-h{font:700 1.04em/1.4 Inter,system-ui,sans-serif;letter-spacing:0;color:#14211b;margin:8px 0 3px;break-after:avoid}`,
  `${scope} .pt-p{margin:0 0 3px;overflow-wrap:anywhere}`,
  `${scope} .pt-kv{margin:0 0 2px;overflow-wrap:anywhere}`,
  `${scope} .pt-kv span{color:#5a675f}`,
  `${scope} .pt-kv b{font-weight:600}`,
  `${scope} .pt-li{display:grid;grid-template-columns:20px minmax(0,1fr);margin:0 0 3px}`,
  `${scope} .pt-gap{height:9px}`,
  `${scope} .pt-sign{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:32px;margin-top:14px;break-inside:avoid}`,
  `${scope} .pt-sign > div{display:flex;flex-direction:column}`,
  `${scope} .pt-sign p{margin:0;overflow-wrap:anywhere}`,
  // both signatures on one line, whichever name needs more room above it
  `${scope} .pt-sign .pt-rule{height:46px;border-bottom:1px solid #6b6b6b;margin:auto 0 4px}`,
].join("\n");
