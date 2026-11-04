// lib/toolPage.js — renders a /verify tool page in a language ON THE SERVER, the way lib/landing.js renders the homepage, but for a
// page that reads a visitor's own documents: its policy (lib/csp.js, tool) allows scripts and workers from this site only and lets the
// page talk to this site only, and it has NO inline script at all (the language is read from <html lang>, the page's strings from
// the hidden #jsStrings block that the same [data-i18n] substitution fills).
//
// Why a static page and not a Next page: the root layout carries the installer app's navigation and splash screen, and its
// global styles; this page has its own header and reuses the homepage's tokens (public/landing/v8/landing.css).
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { substituteElements, setTag, escAttr } from "./landing.js";
import { buildCsp, inlineScriptsOf } from "./csp.js";
import { I18N_VERIFY } from "../app/_landing/i18n-verify.mjs";

const SITE = "https://voltmira.com";
export const TOOL_LANGS = ["ro", "en", "ru"];
/** Where the verify page lives in each language (Romanian is the root language, as on the homepage). */
export const VERIFY_PATH = { ro: "/verify", en: "/en/verify", ru: "/ru/verify" };
const HOME_PATH = { ro: "/", en: "/en", ru: "/ru" };
const OG_LOCALE = { ro: "ro_RO", en: "en_US", ru: "ru_RU" };

const cached = {};
function source(file) {
  // read once in production; always re-read in development, so an edit shows without restarting the server
  if (process.env.NODE_ENV !== "production") return fs.readFileSync(path.join(process.cwd(), "app", "_landing", file), "utf8");
  return (cached[file] ||= fs.readFileSync(path.join(process.cwd(), "app", "_landing", file), "utf8"));
}

/** Every key the page can be asked for in a language (for tests). */
export const verifyDict = (lang) => I18N_VERIFY[TOOL_LANGS.includes(lang) ? lang : "en"] || {};

/** The verify page, fully rendered in `lang`. */
export function renderVerify(lang) {
  const code = TOOL_LANGS.includes(lang) ? lang : "ro";
  const dict = I18N_VERIFY[code] || {};
  const url = SITE + VERIFY_PATH[code];
  let html = source("verify.html").replace(/\r\n?/g, "\n");

  html = substituteElements(html, dict, "data-i18n", "html");
  html = substituteElements(html, dict, "data-i18n-ph", "placeholder");
  html = substituteElements(html, dict, "data-i18n-aria", "aria-label");

  html = html.replace(/<html([^>]*)\slang="[^"]*"/, `<html$1 lang="${code}"`);
  if (dict.meta_title) html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${String(dict.meta_title).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>`);
  if (dict.meta_desc) html = setTag(html, /<meta\s+name="description"[^>]*>/i, "content", dict.meta_desc);
  html = setTag(html, /<link\s+rel="canonical"[^>]*>/i, "href", url);
  html = setTag(html, /<meta\s+property="og:url"[^>]*>/i, "content", url);
  html = setTag(html, /<meta\s+property="og:locale"[^>]*>/i, "content", OG_LOCALE[code]);
  if (dict.meta_title) html = setTag(html, /<meta\s+property="og:title"[^>]*>/i, "content", dict.meta_title);
  if (dict.meta_desc) html = setTag(html, /<meta\s+property="og:description"[^>]*>/i, "content", dict.meta_desc);

  // a tool, not an article: out of search for now, and each language names its own address
  html = html.replace("</head>", `<link rel="alternate" hreflang="ro" href="${SITE}${VERIFY_PATH.ro}">\n<link rel="alternate" hreflang="en" href="${SITE}${VERIFY_PATH.en}">\n<link rel="alternate" hreflang="ru" href="${SITE}${VERIFY_PATH.ru}">\n<link rel="alternate" hreflang="x-default" href="${SITE}${VERIFY_PATH.ro}">\n</head>`);

  // the way home and the other languages are plain links, so the page needs no script to move between them
  html = html.replaceAll("__HOME__", HOME_PATH[code]);
  for (const l of TOOL_LANGS) html = html.replaceAll(`__VERIFY_${l.toUpperCase()}__`, VERIFY_PATH[l]);
  for (const l of TOOL_LANGS) html = html.replaceAll(`__CUR_${l.toUpperCase()}__`, l === code ? ' aria-current="page"' : "");

  // the two faces the page is set in, for the script of this language
  const sub = code === "ru" ? "cyrillic" : "latin";
  html = html.replace("<!--FONT_PRELOAD-->", ["inter-tight", "inter"].map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/landing/v8/fonts/${f}-${sub}.woff2">`).join("\n"));
  return html;
}

/** The page's Content-Security-Policy: the tool policy, plus the hash of any inline script the page ever gains (today none). */
export function verifyCsp(html) {
  const hashes = inlineScriptsOf(html).map((t) => "sha256-" + createHash("sha256").update(t, "utf8").digest("base64"));
  return buildCsp({ tool: true, hashes });
}

/** The Response for a route handler (built once and served from the CDN, like the homepage). */
export function verifyResponse(lang) {
  const html = renderVerify(lang);
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      "content-security-policy": verifyCsp(html),
      "x-content-type-options": "nosniff",
    },
  });
}
