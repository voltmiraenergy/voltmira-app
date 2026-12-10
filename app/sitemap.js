// app/sitemap.js: /sitemap.xml, made from the one table of public pages (lib/sitePaths.js), so a page that is added or moves is in it at once
// (2026-12-06; it replaces a hand-written public/sitemap.xml that listed only the three homepages and the legal pages).
//
// Every language of a page is its own URL, and each entry names the whole set (itself included) with hreflang, Romanian at the root being the
// x-default, which is what search engines need to read the three as one page in three languages. /preview, /demo, /uk and the app are
// never listed: they are not meant to be found in search (they are served noindex).
import { SITE_PATHS, SITE_LANGS } from "../lib/sitePaths.js";

const SITE = "https://voltmira.com";

/** When each page last changed in substance (update the date when a page's content changes, not on every deploy). */
export const LAST_CHANGED = {
  home: "2026-12-07",
  discover: "2026-12-07",
  verify: "2026-12-07",
  sun: "2026-12-06",
  insights: "2026-12-06",
  faq: "2026-12-06",
  methodology: "2026-12-06",
  about: "2026-12-06",
  sitemap: "2026-12-07",
};
const PRIORITY = { home: 1, discover: 0.9, verify: 0.9, about: 0.6, sitemap: 0.4 };
/** The legal pages: one address each, their language chosen on the page. */
const LEGAL = { "/privacy": "2026-12-07", "/terms": "2026-12-06", "/cookies": "2026-12-06", "/refunds": "2026-12-06", "/credits": "2026-12-07" };

export default function sitemap() {
  const out = [];
  for (const [name, paths] of Object.entries(SITE_PATHS)) {
    const languages = Object.fromEntries(SITE_LANGS.map((l) => [l, SITE + paths[l]]));
    languages["x-default"] = SITE + paths.ro;
    for (const l of SITE_LANGS) {
      out.push({
        url: SITE + paths[l],
        lastModified: LAST_CHANGED[name] || "2026-12-06",
        changeFrequency: name === "home" ? "weekly" : "monthly",
        priority: PRIORITY[name] ?? 0.7,
        alternates: { languages },
      });
    }
  }
  for (const [p, date] of Object.entries(LEGAL)) out.push({ url: SITE + p, lastModified: date, changeFrequency: "yearly", priority: 0.3 });
  return out;
}
