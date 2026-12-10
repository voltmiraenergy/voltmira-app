// lib/sitePaths.js: where every public page of the site lives, in each language, in one place. The homepage (lib/landing.js) and the pages that grew out of it
// (lib/sitePages.js) both fill their links from this table, so a page that moves is changed here once. Romanian is the root language: its pages carry no prefix.
// Ukrainian was removed from the site on 2026-12-06: /uk and /uk/... redirect to the homepage (next.config.mjs). The renderer still knows
// it (the tests render it), so its rows below stay, unused by any served page.
export const SITE_LANGS = ["ro", "en", "ru"];

export const SITE_PATHS = {
  home: { ro: "/", en: "/en", ru: "/ru", uk: "/uk" },
  discover: { ro: "/discover", en: "/en/discover", ru: "/ru/discover", uk: "/en/discover" },
  verify: { ro: "/verify", en: "/en/verify", ru: "/ru/verify", uk: "/en/verify" },
  sun: { ro: "/sun", en: "/en/sun", ru: "/ru/sun", uk: "/en/sun" },
  insights: { ro: "/insights", en: "/en/insights", ru: "/ru/insights", uk: "/en/insights" },
  faq: { ro: "/faq", en: "/en/faq", ru: "/ru/faq", uk: "/en/faq" },
  methodology: { ro: "/methodology", en: "/en/methodology", ru: "/ru/methodology", uk: "/en/methodology" },
  // who made VoltMira and why it is independent (2026-12-06): a Romanian address for the Romanian page, like the root language deserves
  about: { ro: "/despre", en: "/en/about", ru: "/ru/o-nas", uk: "/en/about" },
  // every page in one place, for people (Batch 14, 2026-12-07): /sitemap.xml is for search engines, and browsers no longer style XML for reading
  sitemap: { ro: "/harta-site", en: "/en/sitemap", ru: "/ru/karta-saita", uk: "/en/sitemap" },
};

/** The v17 demo (Batch 6): both products on one page, by need. A preview only: kept out of SITE_PATHS so it never reaches the sitemap,
 *  served with noindex (next.config.mjs and the page's own robots tag), and its language menu stays on the preview (lib/landing.js). */
export const PREVIEW_PATHS = { ro: "/preview", en: "/en/preview", ru: "/ru/preview" };

/** Every address a page can have in the three offered languages (for the proxy, the sitemap and the tests). */
export const allPagePaths = () => Object.values(SITE_PATHS).flatMap((m) => SITE_LANGS.map((l) => m[l]));

/** Put the shared pieces (navigation, footer) into a page: <!--INCLUDE:nav--> becomes the text of partial-nav.html. `read` reads a file of app/_landing. */
export const includePartials = (html, read) => html.replace(/<!--INCLUDE:([a-z-]+)-->/g, (_, name) => read(`partial-${name}.html`).replace(/\r\n?/g, "\n"));

/**
 * Fill the link placeholders of a page's markup for one language:
 *   __P_<page>__     the address of a page in this language
 *   __SELF_RO__ ...  the address of THIS page in each language, for the language menu
 *   __CUR_<page>__   ` aria-current="page"` on the link that points at this page, nothing on the others
 */
export function fillPaths(html, code, selfKey) {
  let out = html;
  for (const [key, map] of Object.entries(SITE_PATHS)) out = out.replaceAll(`__P_${key}__`, map[code] || map.en);
  if (selfKey && SITE_PATHS[selfKey]) for (const l of SITE_LANGS) out = out.replaceAll(`__SELF_${l.toUpperCase()}__`, SITE_PATHS[selfKey][l]);
  for (const key of Object.keys(SITE_PATHS)) out = out.replaceAll(`__CUR_${key}__`, key === selfKey ? ' aria-current="page"' : "");
  return out;
}
