// lib/my/verifyStrings.js: the words of the /verify results, in a language, as one plain object.
//
// A saved Verify analysis is shown by the very code that shows a fresh one (app/_verify/results.js), so a saved result reads exactly like the one
// the person saw. That code takes its words from the hidden #jsStrings block of the verify page: English is in the page's markup, Romanian and
// Russian in app/_landing/i18n-verify-*.mjs. This reads the same two sources and gives back { key: text }, so the words stay in one place.
import fs from "node:fs";
import path from "node:path";
import { I18N_VERIFY } from "../../app/_landing/i18n-verify.mjs";

const decode = (s) => String(s)
  .replace(/<[^>]*>/g, "")
  .replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&amp;/g, "&");

let markup = null;
function entries() {
  if (!markup || process.env.NODE_ENV !== "production") {
    const html = fs.readFileSync(path.join(process.cwd(), "app", "_landing", "verify.html"), "utf8").replace(/\r\n?/g, "\n");
    const block = html.slice(html.indexOf('<div id="jsStrings" hidden>'));
    markup = [...block.matchAll(/<span data-k="([^"]+)" data-i18n="([^"]+)">([\s\S]*?)<\/span>/g)].map((m) => ({ k: m[1], i18n: m[2], en: m[3] }));
  }
  return markup;
}

const cache = {};
/** { data-k: text } for "ro", "en" or "ru". English is the page's own text; a language falls back to it for a key it does not have. */
export function verifyStrings(lang) {
  const code = ["ro", "ru"].includes(lang) ? lang : "en";
  if (cache[code] && process.env.NODE_ENV === "production") return cache[code];
  const dict = I18N_VERIFY[code] || {};
  const out = {};
  for (const e of entries()) out[e.k] = decode(code !== "en" && dict[e.i18n] != null ? dict[e.i18n] : e.en);
  return (cache[code] = out);
}
