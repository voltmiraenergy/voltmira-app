// lib/toolPage.js — renders a /verify tool page in a language ON THE SERVER, the way lib/landing.js renders the homepage, but for a
// page that reads a visitor's own documents: its policy (lib/csp.js, tool) allows scripts and workers from this site only and lets the
// page talk to this site only, and it has NO inline script at all (the language is read from <html lang>, the page's strings from
// the hidden #jsStrings block that the same [data-i18n] substitution fills).
//
// Why a static page and not a Next page: the root layout carries the installer app's navigation and splash screen, and its
// global styles. The page wears the site's own navigation and footer (app/_landing/partial-*.html, as /discover does) and the site's
// styles, so the offer check is one of the site's pages and not a separate tool.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { substituteElements, setTag, escAttr, signInLang } from "./landing.js";
import { buildCsp, inlineScriptsOf } from "./csp.js";
import { I18N_VERIFY } from "../app/_landing/i18n-verify.mjs";
import { pageDict, ogCard } from "./sitePages.js";
import { graphScript } from "./structuredData.js";
import { fillPaths, includePartials } from "./sitePaths.js";
import { myStatus } from "./my/env.js";
import { signingSecret } from "./my/attest.js";
import { sampleLabelHtml } from "./sampleLabel.js";

const SITE = "https://voltmira.com";
export const TOOL_LANGS = ["ro", "en", "ru"];
/** Where the verify page lives in each language (Romanian is the root language, as on the homepage). */
export const VERIFY_PATH = { ro: "/verify", en: "/en/verify", ru: "/ru/verify" };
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
export function renderVerify(lang, env = process.env) {
  const code = TOOL_LANGS.includes(lang) ? lang : "ro";
  const own = I18N_VERIFY[code] || {};
  // the page's own words, and the words of the navigation and footer it shares with the site's other pages
  const dict = { ...pageDict(code), ...own };
  const url = SITE + VERIFY_PATH[code];
  let html = source("verify.html").replace(/\r\n?/g, "\n");
  html = includePartials(html, source);

  // My VoltMira is shown as available only where it can really work (as on the site's other pages)
  const myOn = myStatus(env).available && !!signingSecret(env);
  html = html.replace(/<!--MY_ON-->([\s\S]*?)<!--\/MY_ON-->/g, myOn ? "$1" : "").replace(/<!--MY_OFF-->([\s\S]*?)<!--\/MY_OFF-->/g, myOn ? "" : "$1");

  html = substituteElements(html, dict, "data-i18n", "html");
  html = substituteElements(html, dict, "data-i18n-ph", "placeholder");
  html = substituteElements(html, dict, "data-i18n-alt", "alt");
  html = substituteElements(html, dict, "data-i18n-aria", "aria-label");

  // the example label: a real label made by the engine for the invented demonstration offer, drawn here as text (lib/sampleLabel.js)
  html = html.replace("<!--SAMPLE_LABEL-->", () => sampleLabelHtml(code, { mini: true }));

  html = html.replace(/<html([^>]*)\slang="[^"]*"/, `<html$1 lang="${code}"`);
  if (own.meta_title) html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${String(own.meta_title).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>`);
  if (own.meta_desc) html = setTag(html, /<meta\s+name="description"[^>]*>/i, "content", own.meta_desc);
  html = setTag(html, /<link\s+rel="canonical"[^>]*>/i, "href", url);
  html = setTag(html, /<meta\s+property="og:url"[^>]*>/i, "content", url);
  html = setTag(html, /<meta\s+property="og:locale"[^>]*>/i, "content", OG_LOCALE[code]);
  if (own.meta_title) html = setTag(html, /<meta\s+property="og:title"[^>]*>/i, "content", own.meta_title);
  if (own.meta_desc) html = setTag(html, /<meta\s+property="og:description"[^>]*>/i, "content", own.meta_desc);

  // each language names its own address (the check is in search since 2026-12-06; it was kept out while it was new)
  html = html.replace("</head>", `<link rel="alternate" hreflang="ro" href="${SITE}${VERIFY_PATH.ro}">\n<link rel="alternate" hreflang="en" href="${SITE}${VERIFY_PATH.en}">\n<link rel="alternate" hreflang="ru" href="${SITE}${VERIFY_PATH.ru}">\n<link rel="alternate" hreflang="x-default" href="${SITE}${VERIFY_PATH.ro}">\n</head>`);

  // the link card (a shared link to the check showed no picture at all) and what search engines read about the tool (lib/structuredData.js)
  const title = (/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1] || "VoltMira";
  const desc = (/<meta\s+name="description"\s+content="([^"]*)"/.exec(html) || [])[1] || "";
  const plainTitle = title.replace(/&amp;/g, "&").replace(/&lt;/g, "<");
  const card = SITE + ogCard("verify", code);
  const share = [
    `<meta property="og:image" content="${card}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${escAttr(plainTitle.replace(/\s*\|\s*VoltMira\s*$/, ""))}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escAttr(plainTitle)}">`,
    `<meta name="twitter:description" content="${desc}">`,
    `<meta name="twitter:image" content="${card}">`,
  ].join("\n");
  const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  html = html.replace("</head>", () => `${share}\n${graphScript("verify", code, { title: plainTitle, desc: unescape(desc) })}\n</head>`);

  // the links of the navigation, the footer and the language menu, for this language (lib/sitePaths.js)
  html = fillPaths(html, code, "verify");
  // ...and both sign-ins open in the language being read (lib/landing.js signInLang)
  html = signInLang(html, code);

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
