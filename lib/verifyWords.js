// lib/verifyWords.js — the /verify page's wording on the server, so a document the server makes (the offer report PDF) says exactly what the
// page says. English is the page's own #jsStrings block (app/_landing/verify.html); Romanian and Russian are its dictionaries. Same lookup and
// placeholders as the page (app/_verify/dom.js strings()).
import fs from "node:fs";
import path from "node:path";
import { VERIFY_RO } from "../app/_landing/i18n-verify-ro.mjs";
import { VERIFY_RU } from "../app/_landing/i18n-verify-ru.mjs";

const unescape = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
let english = null;   // key -> { en, dictKey }

function load(root = process.cwd()) {
  if (english && process.env.NODE_ENV === "production") return english;
  const html = fs.readFileSync(path.join(root, "app", "_landing", "verify.html"), "utf8");
  const map = {};
  for (const m of html.matchAll(/<span data-k="([^"]+)" data-i18n="([^"]+)">([\s\S]*?)<\/span>/g)) map[m[1]] = { en: unescape(m[3]), dictKey: m[2] };
  english = map;
  return map;
}

const fill = (s, p) => String(s).replace(/\{(\w+)\}/g, (_, k) => (p && p[k] != null ? p[k] : `{${k}}`));

/** `t(key, params)` in a language: the dictionary's wording, else the English, else the key itself (so a test can see the gap). */
export function wordsFor(lang, { root } = {}) {
  const map = load(root);
  const dict = lang === "ro" ? VERIFY_RO : lang === "ru" ? VERIFY_RU : {};
  return (k, p) => {
    const e = map[k];
    const s = e ? (dict[e.dictKey] != null ? dict[e.dictKey] : e.en) : k;
    return fill(s, p);
  };
}
