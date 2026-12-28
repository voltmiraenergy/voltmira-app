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
import { I18N_V9 } from "../app/_landing/i18n-v9.mjs";
import { I18N_V10 } from "../app/_landing/i18n-v10.mjs";
import { I18N_V11 } from "../app/_landing/i18n-v11.mjs";
import { I18N_V12 } from "../app/_landing/i18n-v12.mjs";
import { I18N_V16 } from "../app/_landing/i18n-v16.mjs";
import { I18N_V17 } from "../app/_landing/i18n-v17.mjs";
import { I18N_V18 } from "../app/_landing/i18n-v18.mjs";
import { I18N_V19 } from "../app/_landing/i18n-v19.mjs";
import { I18N_V20 } from "../app/_landing/i18n-v20.mjs";
import { fillPaths, includePartials, PREVIEW_PATHS, SITE_LANGS, SITE_PATHS } from "./sitePaths.js";
import { buildCsp, inlineScriptsOf } from "./csp.js";
import { myStatus } from "./my/env.js";
import { signingSecret } from "./my/attest.js";
import { aiOnIn } from "./featureFlags.js";
import { sampleLabelHtml, sampleProductionRule } from "./sampleLabel.js";

/** The homepage's three offers (v20, 2026-12-24): the line's scale and the three yearly promises in kWh. Offer A is the demonstration offer
 *  (its own claim in sample-assessment.json, 8,300); B and C are invented for comparison. lib/landingV20.test.js holds the section's words
 *  and verdicts to these and to the engine's rule. */
export const OFFER_LINE = Object.freeze({ min: 6000, max: 10000, a: 8300, b: 7100, c: 9200 });
/** A promise's place on that line, in percent of its width (two decimals), kept on the line. */
export const offerLineAt = (v) => Math.round(Math.max(0, Math.min(1, (v - OFFER_LINE.min) / (OFFER_LINE.max - OFFER_LINE.min))) * 10000) / 100;
import { graphScript } from "./structuredData.js";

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
const DICT_V10 = mergeDict(mergeDict(mergeDict(mergeDict(mergeDict(I18N_V6, I18N_V7), I18N_V8), I18N_V9), I18N_V10), {});
/** The design served at /, /en and /ru. A design is one line to put back: v10 is the calm form-first page, v11 is built around the sun itself (and carries the
 *  whole instrument on one long page), v12 is v11 made short: five sections, with the tools and the instrument on pages of their own. */
/** v20 (the two doors) since 2026-12-23, at the user's word ("update the current look of voltmira based on this prototype"); v17 before.
 *  To put v17 back: "v17" here (v20 then returns to the preview addresses with its links kept there, and the homepage's link card follows,
 *  HOME_OG below), and the two tests that name the homepage with it (lib/landingV20.test.js, lib/sitePages.test.js). */
export const DEFAULT_DESIGN = "v20";
/** The design served at the preview addresses (/preview, /en/preview, /ru/preview; never indexed, canonical on the homepage), so a new
 *  homepage can be looked at before it is one. v20 since 2026-12-23 (v19 before). While it is the homepage design itself, the preview
 *  addresses send the visitor home instead of showing the same page twice (previewResponse below). */
export const PREVIEW_DESIGN = "v20";
/** The homepage's head script (from v17's head, 2026-12-21): marks the page as scripted and, only on a fresh launch of the installed app at
 *  the homepage (no history, no referrer), opens the Studio. Arriving at the homepage from inside the app, by a link or the back button, shows
 *  the homepage (lib/installedApp.test.js runs it). */
const INSTALLED_APP_HEAD = '<script>(function(){try{var s=(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)||window.navigator.standalone===true;if(s&&history.length<2&&!document.referrer){location.replace("/dashboard");return;}}catch(e){}document.documentElement.classList.add("js");})();</script>';
const DICT_V17 = mergeDict(mergeDict(mergeDict(mergeDict(DICT_V10, I18N_V11), I18N_V12), I18N_V16), I18N_V17);
const DESIGNS = {
  // v20 (built 2026-12-22 on branch landing-v20-two-doors, brought here from the backup voltmira-backup-2026-12duet on 2026-12-23 at the
  // user's request): the two-door page. My VoltMira for homeowners (Discover, Verify) and VoltMira Studio for engineers right under a hero,
  // then why VoltMira exists, Discover worked out in place (/api/estimate), Verify on the demonstration offer's real label, how it works, the
  // data it is built on with each source's limit, and a last call. Its own styles and motion (public/landing/v20). The homepage since
  // 2026-12-23. `self` applies only while it is not the homepage (on the preview addresses).
  // Since 2026-12-23 it carries the site's own header and footer (the shared partials), whose lines are v17's: v17's dictionary sits under
  // its own (no line of v20's own markup takes a v17 line; only the free line under the doors, fr_h and fr_foot, is v17's on purpose).
  v20: { file: "landing-v20.html", dict: mergeDict(DICT_V17, I18N_V20), og: "v20", fonts: true, graph: true, self: PREVIEW_PATHS, myLang: true },
  // v18 (2026-12-20): the homepage reviews of 2026-12-20 built. Two tabs in the first screen ("I want panels", "I got an offer") beside a
  // real house with panels (no video), the example label with the three steps, every tool once, why it is free, one band for installers. SHELVED
  // on 2026-12-21 at the user's request ("i dont like the current ones"): not served, kept on disk and renderable by name (renderLanding(lang, "v18")).
  // v19 (2026-12-22): the whole homepage in the look of the My VoltMira sign-in page, which the user picked ("this is the vibe i want for
  // voltmira, the colors, the text, the cleanliness everything"). Real photographs under one dark teal shade, white words, amber pills;
  // v17's copy wherever v17 already said it (public/landing/v19/home19.css, app/_landing/i18n-v19.mjs). Served at the preview addresses
  // only, which it keeps its language menu and its links home on (self). To make it the homepage: DEFAULT_DESIGN = "v19" and drop `self`.
  // Off the preview addresses since 2026-12-23 (v20 took them); kept on disk and renderable by name (renderLanding(lang, "v19")).
  v19: { file: "landing-v19.html", dict: mergeDict(DICT_V17, I18N_V19), og: "v17", fonts: true, graph: true, self: PREVIEW_PATHS },
  v18: { file: "landing-v18.html", dict: mergeDict(DICT_V17, I18N_V18), og: "v17", fonts: true, graph: true },
  // v17 (Batch 6, 2026-12-05; the homepage from 2026-12-06, again from 2026-12-21 until 2026-12-23, when v20 took over; kept on disk and
  // renderable by name): both products on one page, sorted by need: VoltMira for the home,
  // VoltMira Studio for installers, both free. v16's photo cards, solar band with its pledges and free panel are copied in byte for byte.
  // Put DEFAULT_DESIGN back to "v17" to make it the homepage again.
  // its link cards (2026-12-06) are its own, in its look and with its headline (public/landing/v17/og, made by scripts/og-v17.mjs), and it carries
  // the site's structured data (lib/structuredData.js: the organisation, its founder, the website and VoltMira Studio)
  v17: { file: "landing-v17.html", dict: DICT_V17, og: "v17", fonts: true, graph: true },
  // v13 (current): v12's five sections, ids and strings, set as one evening: a night-forest page that continues the photograph of the first screen, with the
  // offer, the free plan and the small scenes of the three steps as lit paper (public/landing/v13). Put "v12" back above for the light version.
  // v14 (current): the same five sections as a daylight brand system: flat white, forest green and sun yellow, squared, no glows (public/landing/v14).
  // v15 (current): the same brand, led by large photographs (public/landing/v15): a solar field under a blue sky in the first screen, the two ways in as photo cards.
  // v16 (current, 2026-12-03): v15's photo cards, prices and statement kept; a first screen that takes the offer, the eight questions, the power cut,
  // the real sample report, who checks, and a closing that takes the offer again (public/landing/v16). Put "v15" back above to roll back.
  v16: { file: "landing-v16.html", dict: mergeDict(mergeDict(mergeDict(DICT_V10, I18N_V11), I18N_V12), I18N_V16), og: "v11", fonts: true },
  v15: { file: "landing-v15.html", dict: mergeDict(mergeDict(DICT_V10, I18N_V11), I18N_V12), og: "v11", fonts: true },
  v14: { file: "landing-v14.html", dict: mergeDict(mergeDict(DICT_V10, I18N_V11), I18N_V12), og: "v11", fonts: true },
  v13: { file: "landing-v13.html", dict: mergeDict(mergeDict(DICT_V10, I18N_V11), I18N_V12), og: "v11", fonts: true },
  // v12: the homepage answers five questions (what is VoltMira, what does it do for me, how do I start, why trust it, what does it cost) and sends
  // everything else to the page that is for it: /discover, /verify, /sun, /insights, /faq, /methodology (lib/sitePages.js). Its dictionary is v11's with v12's lines on top.
  v12: { file: "landing-v12.html", dict: mergeDict(mergeDict(DICT_V10, I18N_V11), I18N_V12), og: "v11", fonts: true },
  // v11 (current): the sun itself. A hero in which the real sun moves along its real path over a Moldovan dawn (the astronomy is computed, the photograph is real),
  // an instrument that shows a day and a year of real PVGIS output, the same panel compared across Europe, the offer check shown as an X-ray, and the same two tools
  // as before underneath. Its dictionary is v10's with v11's new lines on top; the page needs the baked PVGIS table (app/_landing/sun-data-v11.json, inlined at __SUNDATA__).
  v11: { file: "landing-v11.html", dict: mergeDict(DICT_V10, I18N_V11), og: "v11", fonts: true },   // link-preview cards: public/landing/v11/og, made by scripts/og-v11.mjs
  // v10: the same product told in fewer, clearer steps. The first screen is the estimate itself (an address, a bill, one button) beside a real roof;
  // the answer comes next, then the offer check, how it is checked, the workspace and the price. Its dictionary is v9's (v6 to v9) with v10's new lines on top.
  v10: { file: "landing-v10.html", dict: mergeDict(mergeDict(mergeDict(mergeDict(I18N_V6, I18N_V7), I18N_V8), I18N_V9), I18N_V10), og: "v8", fonts: true },
  // v9: the product as one platform. Discover and Verify give the answer, My VoltMira keeps it. v8's page with a new section, the
  // account entry and the "Save this analysis" place; its dictionary is v8's (v6, v7, v8) with v9's new lines on top. Blocks marked
  // MY_ON / MY_OFF in the markup show only where My VoltMira is available / not available (renderLanding below).
  v9: { file: "landing-v9.html", dict: mergeDict(mergeDict(mergeDict(I18N_V6, I18N_V7), I18N_V8), I18N_V9), og: "v8", fonts: true },
  v8: { file: "landing-v8.html", dict: mergeDict(mergeDict(I18N_V6, I18N_V7), I18N_V8), og: "v8", fonts: true },
  v7: { file: "landing-v7.html", dict: mergeDict(I18N_V6, I18N_V7), og: "v7" },
  v6: { file: "landing-en-v6.html", dict: I18N_V6 },
};

/** The folder of the homepage's link cards (public/landing/<it>/og/og-<lang>.jpg): the served design's own (lib/sitePages.js ogCard). */
export const HOME_OG = DESIGNS[DEFAULT_DESIGN].og;

/** Every sign-in link of a public page opens in the language being read: /login (VoltMira Studio) always, and /my/login (My VoltMira)
 *  where `my` is set; that page is then in this language and remembers it, so a first sign-in creates the account in it
 *  (app/my/login/page.jsx, app/my/_components/LoginLang.jsx). A link that already carries a query (/login?for=developer) keeps it. */
export function signInLang(html, code, my = true) {
  html = html.replace(/href="\/login(["?])/g, (_, q) => (q === "?" ? `href="/login?lang=${code}&` : `href="/login?lang=${code}"`));
  // the same for My VoltMira, a link with a query of its own (/my/login?mode=signup, the door's "new account") included
  if (my) html = html.replace(/href="\/my\/login(["?])/g, (_, q) => (q === "?" ? `href="/my/login?lang=${code}&` : `href="/my/login?lang=${code}"`));
  return html;
}

/** The merged dictionary of a design in one language (every key the page can be asked for), for tests and tools. */
export function dictFor(lang, design = DEFAULT_DESIGN) {
  const d = DESIGNS[design] || DESIGNS[DEFAULT_DESIGN];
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
export function renderLanding(lang, design = DEFAULT_DESIGN, env = process.env) {
  const code = LANGS.includes(lang) ? lang : "en";
  const d = DESIGNS[design] || DESIGNS[DEFAULT_DESIGN];
  const dict = d.dict[code] || d.dict.en;
  const url = SITE + PATH_FOR[code];

  // One kind of line break. A checkout on Windows has CRLF; a browser reads an
  // inline script with CR LF as LF before checking its hash (lib/csp.js), so
  // the page is served the way the policy hashes it.
  let html = source(d.file).replace(/\r\n?/g, "\n");
  // the navigation and the footer of the v12 pages are shared files (partial-*.html), put in before anything else so they are translated like the rest
  html = includePartials(html, source);
  // the homepage alone sends a fresh launch of the installed app (an icon added from the homepage) to the Studio; the shared head of the
  // other pages only marks the page as scripted, and must not redirect (lib/installedApp.test.js). v17 wrote this script in its own head.
  html = html.replace('<script>document.documentElement.classList.add("js");</script>', INSTALLED_APP_HEAD);

  // 0. My VoltMira is shown as available only where it can really work: the consumer project is configured and safe, and results can be signed
  //    (lib/my/env.js, lib/my/attest.js). The page is built once, so this is decided by the environment that builds it. A design with no
  //    MY_ON / MY_OFF comment blocks is unaffected.
  const myOn = myStatus(env).available && !!signingSecret(env);
  html = html.replace(/<!--MY_ON-->([\s\S]*?)<!--\/MY_ON-->/g, myOn ? "$1" : "").replace(/<!--MY_OFF-->([\s\S]*?)<!--\/MY_OFF-->/g, myOn ? "" : "$1");
  //    The installer's website lead form exists only where NEXT_PUBLIC_VOLTMIRA_AI is on (lib/featureFlags.js: /widget and /api/widget-lead
  //    answer 404 otherwise), so WIDGET_ON / WIDGET_OFF blocks show it only there. VoltMira today's first version used them (2026-12-23);
  //    since its real screens (2026-12-24) no block on the homepage does, and this stays for the next one.
  const widgetOn = aiOnIn(env);
  html = html.replace(/<!--WIDGET_ON-->([\s\S]*?)<!--\/WIDGET_ON-->/g, widgetOn ? "$1" : "").replace(/<!--WIDGET_OFF-->([\s\S]*?)<!--\/WIDGET_OFF-->/g, widgetOn ? "" : "$1");

  // 1. The copy itself.
  html = substituteElements(html, dict, "data-i18n", "html");
  html = substituteElements(html, dict, "data-i18n-ph", "placeholder");
  html = substituteElements(html, dict, "data-i18n-alt", "alt");
  html = substituteElements(html, dict, "data-i18n-aria", "aria-label");
  // the product screens are captured in each language of the app (public/landing/v7/shots/<lang>/)
  html = html.replaceAll("__LANG__", code);
  // the screenshot of the workspace exists in the three languages of the app; the old Ukrainian page shows the English one
  html = html.replaceAll("__SHOT__", OFFERED.includes(code) ? code : "en");
  html = html.replaceAll("__VERIFY__", VERIFY_FOR[code]);
  // a page with its own addresses (a design on the preview addresses) points its language menu at them, before the site's own links are
  // filled in. Only while it is not the homepage: the homepage design's menu points at the homepages, whatever its entry says.
  const self = d.self && d !== DESIGNS[DEFAULT_DESIGN] ? d.self : null;
  for (const l of SITE_LANGS) html = html.replaceAll(`__SELF_${l.toUpperCase()}__`, (self || SITE_PATHS.home)[l]);
  html = fillPaths(html, code, "home");     // the links to the other pages of the site, in this language (lib/sitePaths.js)
  // ...and its links home (the logo, "Free" in the menu: "/" and "/#pricing") stay on it too. Otherwise one click lands on the real
  // homepage, which looks almost the same, and a refresh there shows the old page, as if the preview had gone (reported 2026-12-05).
  if (self) {
    const home = SITE_PATHS.home[code], here = self[code];
    html = html.replace(/href="([^"#]*)(#[^"]*)?"/g, (m, p, hash) => (p === home ? `href="${here}${hash || ""}"` : m));
  }
  // the example offer label (v16's first screen): a real label made by the engine for the invented demonstration offer, as escaped text
  if (html.includes("<!--SAMPLE_LABEL-->")) html = html.replace("<!--SAMPLE_LABEL-->", () => sampleLabelHtml(code, { mini: true }));
  // the three offers on one line (v20, 2026-12-24; it replaced the cards, Offer D and the 25-year chart): our range for the demonstration roof
  // as the offer check recorded it (sample-assessment.json), Offer A at that offer's own promise, B and C at theirs (OFFER_LINE), all on one
  // scale. The positions are written in here and the tick figures in the page's language, so the line needs no script. Without a sample, the
  // figures the section's words give.
  if (html.includes("__OL_")) {
    const r = sampleProductionRule() || { low: 7422, high: 8713, claimed: OFFER_LINE.a };
    const nf = new Intl.NumberFormat({ ro: "ro-RO", ru: "ru-RU" }[code] || "en-GB", { maximumFractionDigits: 0 });
    const at = (v) => offerLineAt(v) + "%";
    const step = (OFFER_LINE.max - OFFER_LINE.min) / 4;
    const val = {
      BL: at(r.low), BW: Math.round((offerLineAt(r.high) - offerLineAt(r.low)) * 100) / 100 + "%",
      A: at(r.claimed ?? OFFER_LINE.a), B: at(OFFER_LINE.b), C: at(OFFER_LINE.c),
      ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => ["T" + i, nf.format(OFFER_LINE.min + step * i)])),
    };
    html = html.replace(/__OL_([A-Z0-9]+)__/g, (m, k) => (k in val ? val[k] : m));
  }
  // the baked PVGIS table of the sun instrument (v11): data, not markup, kept in its own file and inlined here as an inert JSON block
  // (numbers and plain names only: it cannot contain a tag, and a test checks that it does not)
  if (html.includes("__SUNDATA__")) html = html.replace("__SUNDATA__", () => JSON.stringify(JSON.parse(source("sun-data-v11.json"))));

  // 1b. Sign-up and sign-in links open /login in the language being read, and on a design that says so (v20, and every page of the site
  // since 2026-12-23) My VoltMira's sign-in too (signInLang above)
  html = signInLang(html, code, !!d.myLang);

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
  // (a design that is never indexed carries its own robots tag, and gets no second one)
  if (!OFFERED.includes(code) && !d.noindex) html = html.replace("</head>", `<meta name="robots" content="noindex, follow">\n</head>`);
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
  const qa = [...html.matchAll(/<h3 data-i18n="v\d+_f_q\d+">([\s\S]*?)<\/h3>(?:<\/summary>)?\s*<p data-i18n="v\d+_f_a\d+">([\s\S]*?)<\/p>/g)];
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
  // 8. What search engines read about the site (lib/structuredData.js), in the served language. Not on a page kept for old links (uk).
  if (d.graph && OFFERED.includes(code)) {
    html = html.replace("</head>", () => `${graphScript("home", code, { title: dict.meta_title, desc: dict.meta_desc })}\n</head>`);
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

/** The preview addresses (app/preview, app/en/preview, app/ru/preview). While the preview design is the homepage design itself they
 *  would be a second copy of the homepage (the user asked for "no page dubling", 2026-12-23), so they send the visitor to the homepage in
 *  the same language. 307, not 308: the address serves a page again as soon as PREVIEW_DESIGN names a design that is not the homepage. */
export function previewResponse(lang) {
  if (PREVIEW_DESIGN === DEFAULT_DESIGN) {
    return new Response(null, { status: 307, headers: { location: SITE_PATHS.home[lang] || "/", "cache-control": "public, max-age=0, must-revalidate" } });
  }
  return landingResponse(lang, PREVIEW_DESIGN);
}

/** Shared Response builder for the three route handlers. */
export function landingResponse(lang, design = DEFAULT_DESIGN) {
  const html = renderLanding(lang, design);
  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      "content-security-policy": landingCsp(html),
    },
  });
}
