// lib/landing.js — renders the marketing homepage in a given language ON THE
// SERVER, so search engines receive real Romanian and Russian documents.
//
// THE PROBLEM THIS SOLVES. The page declared hreflang alternates for en / ro /
// ru, but translation happened entirely in the browser: setLang() swapped
// data-i18n text after load. Fetching ?lang=ro returned byte-identical English
// HTML with <html lang="en">. Verified before this change — same MD5, same
// title. So Googlebot saw three URLs holding one English page: it cannot rank
// the Romanian copy that does not exist in the response, and hreflang pointing
// at non-distinct documents risks the whole cluster being ignored.
//
// Romanian and Moldovan installers are the entire market, and they search in
// Romanian and Russian. This was the single biggest SEO defect on the site.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { I18N_V6 } from "../app/_landing/i18n-v6.mjs";
import { I18N_V7 } from "../app/_landing/i18n-v7.mjs";
import { I18N_V8 } from "../app/_landing/i18n-v8.mjs";
import { buildCsp, inlineScriptsOf } from "./csp.js";

export const LANGS = ["en", "ro", "ru", "uk"];
/** Locale path prefix per language. English stays at the root. */
export const PATH_FOR = { ro: "/", en: "/en", ru: "/ru", uk: "/uk" };
/** The proposal check (lib/toolPage.js) in each language; Ukrainian is not offered there, so it opens the English page. */
export const VERIFY_FOR = { ro: "/verify", en: "/en/verify", ru: "/ru/verify", uk: "/en/verify" };
/** The languages the homepage is offered and indexed in. Ukrainian still renders, for old links, but is not offered, listed or indexed. */
export const OFFERED = ["ro", "en", "ru"];
const OG_LOCALE = { en: "en_US", ro: "ro_RO", ru: "ru_RU", uk: "uk_UA" };
const SITE = "https://voltmira.com";

/**
 * All three languages now render from the v2 document: the original page,
 * restored after v3/v4/v5 were built and rejected as redesign experiments
 * ("looks very AI made" on both). v3, v4 and v5 stay on disk unused.
 *
 * It carries [data-i18n] markers and i18n-v2.mjs carries ro/ru for them, so
 * /ro and /ru are real translated documents again rather than three URLs
 * holding one English page — the defect described at the top of this file.
 * English has no dictionary entries beyond the metadata: substituteElements
 * leaves an element alone when its key is absent, so the authored copy stands.
 *
 * On top of the restored original, one scoped change to the hero only (an
 * explicit "don't touch anything else" request): the hero photo's box is
 * bigger (wider grid column, taller aspect-ratio), the hero heading/lead/CTAs
 * are set in Manrope instead of Inter Tight/Inter, the headline's "fact
 * check." lost its green color and squiggle underline (now plain, inheriting
 * the heading's own color), and the lead paragraph dropped its em-dash
 * ("— and tells you..." -> ". You'll know..."). Nothing else in the page was
 * touched. The RO/RU dictionary values for the touched keys (v2_147, v2_014)
 * already matched this exact plain-span, no-em-dash shape from the v4 cleanup
 * pass, so no dictionary edit was needed to keep the two languages in sync.
 */
/*
 * v6 (current) supersedes the v2 note above: a ground-up redesign rather than
 * a reskin of v2's section order. The page runs the product on itself: a
 * public roof check calls /api/estimate (real PVGIS data, the same engine as
 * the paid product), and the three-scenario chart plots the engine's own
 * 25-year output for a real Chișinău address. Copy lives in i18n-v6.mjs.
 * Older versions are in git history.
 */
/*
 * v8 (current) repositions the product: VoltMira is no longer quoting software for installers but an independent energy advisor
 * for homes, businesses and farms. The first screen is two doors (discover a system, verify an offer), the page runs both on
 * the real engine (/api/estimate, /api/quote-check), and it sets its type in the product's own face (Inter Tight, Inter),
 * served from this site. Its dictionary is v6's and v7's with v8's lines on top; v7 and v6 stay renderable for comparison
 * (renderLanding(lang, "v7")). Copy for ro / ru / uk lives in i18n-v8.mjs; the English is in the markup.
 */
/*
 * v7 was the v6 page redesigned: light, product-led, with real screens of the app, photography and a scroll-driven
 * tour; its roof check, three-scenario chart, pricing, FAQ and footer keep their v6 copy, so the dictionary is v6's with
 * v7's new lines on top. v6 stays renderable (renderLanding(lang, "v6")) for side-by-side comparison.
 * A file name inside app/_landing; the folder is spelled out in the read below so the bundler traces only that folder.
 */
const LANG_LIST = ["en", "ro", "ru", "uk"];
const mergeDict = (a, b) => Object.fromEntries(LANG_LIST.map((l) => [l, { ...(a[l] || {}), ...(b[l] || {}) }]));
const DESIGNS = {
  v8: { file: "landing-v8.html", dict: mergeDict(mergeDict(I18N_V6, I18N_V7), I18N_V8), og: "v8", fonts: true },
  v7: { file: "landing-v7.html", dict: mergeDict(I18N_V6, I18N_V7), og: "v7" },
  v6: { file: "landing-en-v6.html", dict: I18N_V6 },
};

/** The merged dictionary of a design in one language (every key the page can be asked for), for tests and tools. */
export function dictFor(lang, design = "v8") {
  const d = DESIGNS[design] || DESIGNS.v8;
  return d.dict[LANGS.includes(lang) ? lang : "en"] || {};
}

const cachedHtml = {};
function source(file) {
  // Read once in production; always re-read in development. The landing HTML is
  // data, not a module, so editing it does not invalidate anything Next watches
  // — with the cache on, changes to the landing HTML simply do not appear
  // until the dev server restarts, which is a genuinely confusing half hour.
  if (process.env.NODE_ENV !== "production") {
    return fs.readFileSync(path.join(process.cwd(), "app", "_landing", file), "utf8");
  }
  if (!cachedHtml[file]) {
    cachedHtml[file] = fs.readFileSync(path.join(process.cwd(), "app", "_landing", file), "utf8");
  }
  return cachedHtml[file];
}

export const escAttr = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const escText = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Replace the inner HTML of every [data-i18n] element.
 *
 * Deliberately not a regex like <tag ...>(.*?)</tag>: several translated blocks
 * contain nested markup (<b>, <span>), and a lazy match would close on the
 * first inner tag. This walks forward counting same-name opens and closes to
 * find the element's real end, which is the only way to get it right without
 * pulling in a parser.
 */
export function substituteElements(html, dict, attr, mode) {
  const marker = ` ${attr}="`;
  let out = "", cursor = 0;

  for (;;) {
    const at = html.indexOf(marker, cursor);
    if (at === -1) break;

    // The opening tag containing this attribute.
    const tagStart = html.lastIndexOf("<", at);
    const tagEnd = html.indexOf(">", at);
    if (tagStart === -1 || tagEnd === -1) break;

    const nameMatch = /^<([a-zA-Z][a-zA-Z0-9]*)/.exec(html.slice(tagStart, tagEnd + 1));
    const keyMatch = new RegExp(`${attr}="([^"]+)"`).exec(html.slice(tagStart, tagEnd + 1));
    if (!nameMatch || !keyMatch) { out += html.slice(cursor, tagEnd + 1); cursor = tagEnd + 1; continue; }

    const tag = nameMatch[1];
    const value = dict[keyMatch[1]];

    if (mode === "placeholder" || mode === "alt" || mode === "aria-label") {
      // Attribute swap: rewrite placeholder="..." (or alt="...") inside this one tag.
      const at = mode;
      const re = new RegExp(`\\s${at}="[^"]*"`);
      let open = html.slice(tagStart, tagEnd + 1);
      if (value != null) {
        open = re.test(open)
          ? open.replace(re, ` ${at}="${escAttr(value)}"`)
          : open.replace(/\s*\/?>$/, (m) => ` ${at}="${escAttr(value)}"${m}`);
      }
      out += html.slice(cursor, tagStart) + open;
      cursor = tagEnd + 1;
      continue;
    }

    // Self-closing or void: nothing to replace inside.
    if (html[tagEnd - 1] === "/") { out += html.slice(cursor, tagEnd + 1); cursor = tagEnd + 1; continue; }

    // Find the matching close, counting nested same-name tags.
    let depth = 1, scan = tagEnd + 1;
    const openRe = new RegExp(`<${tag}(\\s|>|/)`, "g");
    const closeRe = new RegExp(`</${tag}\\s*>`, "g");
    let closeStart = -1, closeEnd = -1;
    while (depth > 0) {
      closeRe.lastIndex = scan;
      const c = closeRe.exec(html);
      if (!c) break;
      openRe.lastIndex = scan;
      let o, opens = 0;
      while ((o = openRe.exec(html)) && o.index < c.index) opens++;
      depth += opens - 1;
      scan = c.index + c[0].length;
      if (depth === 0) { closeStart = c.index; closeEnd = scan; }
    }
    if (closeStart === -1) { out += html.slice(cursor, tagEnd + 1); cursor = tagEnd + 1; continue; }

    out += html.slice(cursor, tagEnd + 1);
    // Translations legitimately contain markup (<b>, <br>), so they are copied
    // verbatim — exactly what innerHTML does client-side. The dictionary is our
    // own authored content, not user input.
    out += value != null ? value : html.slice(tagEnd + 1, closeStart);
    out += html.slice(closeStart, closeEnd);
    cursor = closeEnd;
  }
  return out + html.slice(cursor);
}

/** Swap a <meta>/<link> attribute value by a matching selector-ish pattern. */
export function setTag(html, pattern, attr, value) {
  return html.replace(pattern, (m) =>
    new RegExp(`${attr}="[^"]*"`).test(m)
      ? m.replace(new RegExp(`${attr}="[^"]*"`), `${attr}="${escAttr(value)}"`)
      : m);
}

/**
 * The homepage, fully rendered in `lang`.
 * @param {"en"|"ro"|"ru"|"uk"} lang
 */
export function renderLanding(lang, design = "v8") {
  const code = LANGS.includes(lang) ? lang : "en";
  const d = DESIGNS[design] || DESIGNS.v8;
  const dict = d.dict[code] || d.dict.en;
  const url = SITE + PATH_FOR[code];

  // One kind of line break. A checkout on Windows has CRLF; a browser reads an
  // inline script with CR LF as LF before checking its hash (lib/csp.js), so
  // the page is served the way the policy hashes it.
  let html = source(d.file).replace(/\r\n?/g, "\n");

  // 1. The copy itself.
  html = substituteElements(html, dict, "data-i18n", "html");
  html = substituteElements(html, dict, "data-i18n-ph", "placeholder");
  html = substituteElements(html, dict, "data-i18n-alt", "alt");
  html = substituteElements(html, dict, "data-i18n-aria", "aria-label");
  // the product screens are captured in each language of the app (public/landing/v7/shots/<lang>/)
  html = html.replaceAll("__LANG__", code);
  html = html.replaceAll("__VERIFY__", VERIFY_FOR[code]);

  // 1b. Sign-up and sign-in links open /login in the language being read.
  // a link that already carries a query (the developer path, /login?for=developer) keeps it
  html = html.replace(/href="\/login(["?])/g, (_, q) => (q === "?" ? `href="/login?lang=${code}&` : `href="/login?lang=${code}"`));

  // 2. Document language — the signal a crawler reads first.
  html = html.replace(/<html([^>]*)\slang="[^"]*"/, `<html$1 lang="${code}"`);

  // 3. Title + description in the served HTML, not applied later by script.
  if (dict.meta_title) html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${escText(dict.meta_title)}</title>`);
  if (dict.meta_desc) html = setTag(html, /<meta\s+name="description"[^>]*>/i, "content", dict.meta_desc);

  // 4. Each language is its own canonical, or they collapse into one another.
  html = setTag(html, /<link\s+rel="canonical"[^>]*>/i, "href", url);
  html = setTag(html, /<meta\s+property="og:url"[^>]*>/i, "content", url);
  html = setTag(html, /<meta\s+property="og:locale"[^>]*>/i, "content", OG_LOCALE[code]);
  // the other languages the page is offered in
  html = html.replace(/<meta\s+property="og:locale:alternate"[^>]*>\s*/gi, "");
  const ogAlt = OFFERED.filter((l) => l !== code).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}">`).join("\n");
  html = html.replace(/<meta\s+property="og:locale"[^>]*>/i, (m) => m + "\n" + ogAlt);
  // Ukrainian is kept for old links only: out of search, still readable
  if (!OFFERED.includes(code)) html = html.replace("</head>", `<meta name="robots" content="noindex, follow">\n</head>`);
  // the link preview (Viber, WhatsApp, Telegram, LinkedIn) is the card in the language of the link that was shared;
  // a design with no such cards (v6) keeps the one image it always had
  if (d.og) {
    const card = `${SITE}/landing/${d.og}/og/og-${code}.jpg`;
    html = setTag(html, /<meta\s+property="og:image"[^>]*>/i, "content", card);
    html = setTag(html, /<meta\s+name="twitter:image"[^>]*>/i, "content", card);
    html = html.replace(/<meta\s+property="og:image:alt"[^>]*>/i, `<meta property="og:image:alt" content="${escAttr(dict.og_title || dict.meta_title || "VoltMira")}">`);
  }
  // Search results lead with the keywords people type; a shared link keeps the
  // slogan, which reads better in a chat preview than a keyword title does.
  const socialTitle = dict.og_title || dict.meta_title;
  if (socialTitle) {
    html = setTag(html, /<meta\s+property="og:title"[^>]*>/i, "content", socialTitle);
    html = setTag(html, /<meta\s+name="twitter:title"[^>]*>/i, "content", socialTitle);
  }
  if (dict.meta_desc) {
    html = setTag(html, /<meta\s+property="og:description"[^>]*>/i, "content", dict.meta_desc);
    html = setTag(html, /<meta\s+name="twitter:description"[^>]*>/i, "content", dict.meta_desc);
  }

  // 4b. The two faces the first screen is set in, for the script of this language (v8 serves its fonts itself, so there is no
  //     font host to connect to first). A design without the placeholder is left as it is.
  if (d.fonts) {
    const sub = code === "ru" || code === "uk" ? "cyrillic" : "latin";
    html = html.replace("<!--FONT_PRELOAD-->", ["inter-tight", "inter"].map((f) =>
      `<link rel="preload" as="font" type="font/woff2" crossorigin href="/landing/v8/fonts/${f}-${sub}.woff2">`).join("\n"));
  }

  // 5. hreflang on real paths. It pointed at ?lang= query params that served
  //    identical content — the annotation Google was most likely to discard.
  html = html.replace(/<link[^>]*hreflang="[^"]*"[^>]*>\s*/gi, "");
  const alts = OFFERED.map((l) =>
    `<link rel="alternate" hreflang="${l}" href="${SITE}${PATH_FOR[l]}">`
  ).join("\n") + `\n<link rel="alternate" hreflang="x-default" href="${SITE}/">`;
  html = html.replace(/<link\s+rel="canonical"[^>]*>/i, (m) => m + "\n" + alts);

  // 6. Give the browser the same dictionary so the on-page toggle still works
  //    without a reload, and tell it which language was served.
  // JSON.stringify alone is not safe inside <script>: a "</script>" anywhere in
  // the copy would close the tag early and dump the rest as markup. Escaping the
  // sequence (and U+2028/29, which are literal newlines to a JS parser) is the
  // standard guard for inlining data into a script element.
  const inline = (o) => JSON.stringify(o)
    .replace(/<\//g, "<\\/")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
  // Injected as STATEMENTS, not as a new <script>. The dictionary sits inside an
  // IIFE — (function(){ "use strict"; ... })() — so emitting </script> here cut
  // that function in half and the page died with "Unexpected end of input".
  // Writing the same `var I18N = {...};` the file used to contain keeps the
  // original structure byte-for-byte apart from the data.
  // v2 has no client-side translation: each language is a separate server-
  // rendered document and the switcher navigates between them. Only the
  // served language is exposed, for the switcher to read if it wants it.
  html = html.replace("/*__I18N_INJECTED__*/", `window.__SSR_LANG=${inline(code)};`);

  // 7. Structured data in the served language. The FAQPage block was authored
  //    in English, so /ro and /ru told Google their questions were English ones
  //    that appear nowhere on those pages. Google wants the markup to match the
  //    visible text, so it is rebuilt from the FAQ exactly as rendered above.
  const plain = (s) => s.replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
    .replace(/\s+/g, " ").trim();
  const qa = [...html.matchAll(/<h3 data-i18n="v\d+_f_q\d+">([\s\S]*?)<\/h3><p data-i18n="v\d+_f_a\d+">([\s\S]*?)<\/p>/g)];
  if (qa.length) {
    const faq = {
      "@context": "https://schema.org", "@type": "FAQPage", inLanguage: code,
      mainEntity: qa.map(([, q, a]) => ({
        "@type": "Question", name: plain(q),
        acceptedAnswer: { "@type": "Answer", text: plain(a) },
      })),
    };
    html = html.replace(
      /<script type="application\/ld\+json">\s*\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[\s\S]*?<\/script>/,
      () => `<script type="application/ld+json">\n${inline(faq)}\n</script>`);
  }
  if (dict.meta_desc) {
    html = html.replace(/("@type":"SoftwareApplication"[^\n]*?"description":)"(?:[^"\\]|\\.)*"/,
      (m, head) => head + inline(dict.meta_desc));
  }

  return html;
}

/**
 * The homepage's Content-Security-Policy: its own inline scripts allowed by
 * their exact hash, nothing else inline. The page is built once and served
 * from the CDN, so a per-request nonce (what proxy.js gives app pages) could
 * never match it; a hash of the text always does.
 */
export function landingCsp(html, dev = process.env.NODE_ENV !== "production") {
  const hashes = inlineScriptsOf(html).map((t) => "sha256-" + createHash("sha256").update(t, "utf8").digest("base64"));
  return buildCsp({ hashes, dev });
}

/** Shared Response builder for the three route handlers. */
export function landingResponse(lang, design = "v8") {
  const html = renderLanding(lang, design);
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      "content-security-policy": landingCsp(html),
    },
  });
}
