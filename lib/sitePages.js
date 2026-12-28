// lib/sitePages.js: the pages that grew out of the v12 homepage, rendered in a language ON THE SERVER the way lib/landing.js renders the homepage, so each language is a
// real document with its own address, title, description and hreflang set.
//
//   /discover     the estimate: an address, a bill, one button, and the report (the tool that used to be the homepage's first screen and its second section)
//   /sun          the instrument: the sun over Moldova hour by hour, and a year of real PVGIS output for 1 kWp
//   /insights     the sun compared across Europe, and the Moldovan solar market, each figure with its source and its date
//   /faq          every question
//   /methodology  how an offer is checked, the sources and references, the privacy rules in short
//   /despre       who made VoltMira, why it is independent and how to reach the founder (/en/about, /ru/o-nas)
//   /harta-site   every page in one place, grouped as the header's menus (/en/sitemap, /ru/karta-saita)
//
// The proposal check lives at /verify (lib/toolPage.js) as before. Every page is built once and served from the CDN, so each carries its own Content-Security-Policy
// by hash of its inline scripts (landingCsp), like the homepage.
import fs from "node:fs";
import path from "node:path";
import { substituteElements, setTag, escAttr, dictFor, landingCsp, HOME_OG, signInLang } from "./landing.js";
import { myStatus } from "./my/env.js";
import { signingSecret } from "./my/attest.js";
import { SITE_PATHS, SITE_LANGS, fillPaths, includePartials } from "./sitePaths.js";
import { graphScript } from "./structuredData.js";

const SITE = "https://voltmira.com";
const OG_LOCALE = { ro: "ro_RO", en: "en_US", ru: "ru_RU" };
const DESIGN = "v12";

/** The pages, by the name they have in SITE_PATHS: the markup file, the dictionary keys of its title and description, and what extra it needs. */
export const SITE_PAGES = {
  discover: { file: "page-discover.html", title: "v12_disc_t", desc: "v12_disc_d" },
  sun: { file: "page-sun.html", title: "v12_sun_t", desc: "v12_sun_d", sunData: true },
  insights: { file: "page-insights.html", title: "v12_ins_t", desc: "v12_ins_d" },
  faq: { file: "page-faq.html", title: "v12_faq_t", desc: "v12_faq_d", faq: true },
  methodology: { file: "page-methodology.html", title: "v12_mth_t", desc: "v12_mth_d" },
  about: { file: "page-about.html", title: "v12_abt_t", desc: "v12_abt_d" },
  sitemap: { file: "page-sitemap.html", title: "v14_smap_t", desc: "v14_smap_d" },
};
export const SITE_PAGE_NAMES = Object.keys(SITE_PAGES);

const cached = {};
function source(file) {
  // read once in production; always re-read in development, so an edit shows without restarting the server
  if (process.env.NODE_ENV !== "production") return fs.readFileSync(path.join(process.cwd(), "app", "_landing", file), "utf8");
  return (cached[file] ||= fs.readFileSync(path.join(process.cwd(), "app", "_landing", file), "utf8"));
}

// JSON-LD is data in a <script type="application/ld+json"> block: it never runs, so the one thing to keep out of it is a closing tag
const inline = (o) => JSON.stringify(o).replace(/<\//g, "<\\/");
const plain = (s) => s.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/** Every key a page can be asked for in a language (for tests): the merged dictionary of the v12 design. */
export const pageDict = (lang) => dictFor(SITE_LANGS.includes(lang) ? lang : "en", DESIGN);

/** The address of a page's link card: the homepage's is the served design's own (HOME_OG in lib/landing.js, v20's since 2026-12-23);
 *  every other page's is in public/landing/v17/og/, made by scripts/og-v17.mjs. */
export const ogCard = (name, code) => {
  const l = SITE_LANGS.includes(code) ? code : "en";
  return name === "home" ? `/landing/${HOME_OG}/og/og-${l}.jpg` : `/landing/v17/og/${name}-${l}.jpg`;
};

/** The search and sharing tags of a page: description, address, the three languages, and the card shown when the link is shared. */
function seoTags(name, code, dict, title, desc) {
  const url = SITE + SITE_PATHS[name][code];
  // the page's own link card, in its language and in the homepage's look (scripts/og-v17.mjs, 2026-12-06)
  const card = `${SITE}${ogCard(name, code)}`;
  const alts = SITE_LANGS.map((l) => `<link rel="alternate" hreflang="${l}" href="${SITE}${SITE_PATHS[name][l]}">`).join("\n") + `\n<link rel="alternate" hreflang="x-default" href="${SITE}${SITE_PATHS[name].ro}">`;
  const locales = SITE_LANGS.filter((l) => l !== code).map((l) => `<meta property="og:locale:alternate" content="${OG_LOCALE[l]}">`).join("\n");
  return [
    `<meta name="description" content="${escAttr(desc)}">`,
    `<link rel="canonical" href="${url}">`,
    alts,
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="VoltMira">`,
    `<meta property="og:url" content="${url}">`,
    `<meta property="og:title" content="${escAttr(title)}">`,
    `<meta property="og:description" content="${escAttr(desc)}">`,
    `<meta property="og:image" content="${card}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${escAttr(title.replace(/\s*\|\s*VoltMira\s*$/, ""))}">`,
    `<meta property="og:locale" content="${OG_LOCALE[code]}">`,
    locales,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${escAttr(title)}">`,
    `<meta name="twitter:description" content="${escAttr(desc)}">`,
    `<meta name="twitter:image" content="${card}">`,
  ].join("\n");
}

/** A page of the site, fully rendered in `lang`. */
export function renderSitePage(name, lang, env = process.env) {
  const def = SITE_PAGES[name];
  if (!def) throw new Error(`no such page: ${name}`);
  const code = SITE_LANGS.includes(lang) ? lang : "en";
  const dict = pageDict(code);

  let html = source(def.file).replace(/\r\n?/g, "\n");
  html = includePartials(html, source);

  // My VoltMira is shown as available only where it can really work (see lib/landing.js)
  const myOn = myStatus(env).available && !!signingSecret(env);
  html = html.replace(/<!--MY_ON-->([\s\S]*?)<!--\/MY_ON-->/g, myOn ? "$1" : "").replace(/<!--MY_OFF-->([\s\S]*?)<!--\/MY_OFF-->/g, myOn ? "" : "$1");

  html = substituteElements(html, dict, "data-i18n", "html");
  html = substituteElements(html, dict, "data-i18n-ph", "placeholder");
  html = substituteElements(html, dict, "data-i18n-alt", "alt");
  html = substituteElements(html, dict, "data-i18n-aria", "aria-label");

  html = html.replace(/<html([^>]*)\slang="[^"]*"/, `<html$1 lang="${code}"`);
  const title = String(dict[def.title] || "VoltMira");
  const desc = String(dict[def.desc] || "");
  html = html.replace(/<title>[\s\S]*?<\/title>/, `<title>${title.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</title>`);
  html = html.replace("<!--SEO-->", seoTags(name, code, dict, title, desc));

  html = fillPaths(html, code, name);
  // both sign-ins open in the language being read, as on the homepage (2026-12-23: the person button of the top bar sent a Russian
  // reader of /ru/faq to a sign-in page in whatever language the browser asked for)
  html = signInLang(html, code);

  // what search engines read about the page (lib/structuredData.js): the organisation and its founder, the page and its place in the site
  const heading = plain((/<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html) || [])[1] || "");
  html = html.replace("</head>", () => `${graphScript(name, code, { title, desc, heading })}\n</head>`);

  // the two faces the page is set in, for the script of this language (the site serves its fonts itself)
  const sub = code === "ru" ? "cyrillic" : "latin";
  html = html.replace("<!--FONT_PRELOAD-->", ["inter-tight", "inter"].map((f) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/landing/v8/fonts/${f}-${sub}.woff2">`).join("\n"));

  // the baked PVGIS table of the instrument: data, not markup (numbers and plain names only: it cannot contain a tag, and a test checks that it does not)
  if (def.sunData) html = html.replace("__SUNDATA__", () => JSON.stringify(JSON.parse(source("sun-data-v11.json"))));

  // the FAQ markup is rebuilt from the questions exactly as rendered above, in the page's language (what Google reads must match what a visitor sees);
  // an answer can have a version for when My VoltMira accounts are off (key ending in _off), and whichever is shown is the one read
  if (def.faq) {
    const qa = [...html.matchAll(/<h3 data-i18n="v\d+_f_q\d+(?:_off)?">([\s\S]*?)<\/h3>(?:<\/summary>)?\s*<p data-i18n="v\d+_f_a\d+(?:_off)?">([\s\S]*?)<\/p>/g)];
    const ld = { "@context": "https://schema.org", "@type": "FAQPage", inLanguage: code, mainEntity: qa.map(([, q, a]) => ({ "@type": "Question", name: plain(q), acceptedAnswer: { "@type": "Answer", text: plain(a) } })) };
    html = html.replace(/<script type="application\/ld\+json">\s*\{"@context":"https:\/\/schema\.org","@type":"FAQPage"[\s\S]*?<\/script>/, () => `<script type="application/ld+json">\n${inline(ld)}\n</script>`);
  }
  return html;
}

/** The Response for a route handler (built once and served from the CDN, like the homepage). */
export function pageResponse(name, lang) {
  const html = renderSitePage(name, lang);
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      "content-security-policy": landingCsp(html),
    },
  });
}
