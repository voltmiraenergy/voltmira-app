// lib/structuredData.js: what search engines read about VoltMira, as schema.org JSON-LD (2026-12-06). One graph per page, in the page's
// language: the organisation and its founder, the website, the page itself with its place in the site, and what the page is (the two free
// tools as web applications, VoltMira Studio as a business application, the methodology as an article by the founder).
//
// Only what the pages themselves say: free for everyone, no panels sold, no commission, Moldova and Romania, the founder's name, the contact
// the footer already shows. Nothing here is a rating, a review or a price other than zero, and it is data in an inert <script> block: never run.
import { SITE_PATHS } from "./sitePaths.js";

export const SITE = "https://voltmira.com";
export const FOUNDER_NAME = "Bogdan Toctarov";
const ORG = `${SITE}/#organization`;
const WEB = `${SITE}/#website`;
const FOUNDER = `${SITE}/#founder`;
const LANGS = ["ro", "en", "ru"];
const pick = (o, code) => o[code] || o.en;

const W = {
  founder: { ro: "Fondator", en: "Founder", ru: "Основатель" },
  home: { ro: "Acasă", en: "Home", ru: "Главная" },
  orgDesc: {
    ro: "Consilier solar independent pentru Moldova și România: estimări din date PVGIS reale și verificarea ofertelor de panouri solare. Nu vinde panouri și nu ia comision.",
    en: "An independent solar advisor for Moldova and Romania: estimates from real PVGIS data and checks of solar panel offers. It sells no panels and takes no commission.",
    ru: "Независимый солнечный консультант для Молдовы и Румынии: расчёты по реальным данным PVGIS и проверка предложений по солнечным панелям. Не продаёт панели и не берёт комиссию.",
  },
  studio: {
    ro: "Aplicația gratuită pentru instalatorii și inginerii de sisteme solare: cereri, oferte pe care clienții le pot verifica, acoperișul desenat, dosarul de racordare, lucrări și service.",
    en: "The free app for solar installers and engineers: leads, offers their clients can check, the roof drawn, the grid connection file, jobs and service.",
    ru: "Бесплатное приложение для монтажников и инженеров солнечных систем: заявки, предложения, которые клиенты могут проверить, схема крыши, документы на подключение, работы и сервис.",
  },
};

/** The page names that are tools a person uses in the browser, with their kind. */
const APPS = {
  discover: { category: "UtilitiesApplication" },
  verify: { category: "UtilitiesApplication" },
};
/** When the methodology was first published and last changed (git: page-methodology.html added 2026-11-11). */
const ARTICLE_DATES = { methodology: { published: "2026-11-11", modified: "2026-12-06" } };

const url = (name, code) => SITE + (SITE_PATHS[name] ? SITE_PATHS[name][code] || SITE_PATHS[name].en : "/");
const home = (code) => SITE + SITE_PATHS.home[code];
const areaServed = [{ "@type": "Country", name: "Moldova" }, { "@type": "Country", name: "Romania" }];
const free = { "@type": "Offer", price: "0", priceCurrency: "MDL" };

function organization(code) {
  return {
    "@type": "Organization",
    "@id": ORG,
    name: "VoltMira",
    url: `${SITE}/`,
    logo: { "@type": "ImageObject", url: `${SITE}/icon-512.png`, width: 512, height: 512 },
    description: pick(W.orgDesc, code),
    founder: { "@id": FOUNDER },
    areaServed,
    email: "voltmiraenergy@gmail.com",
    sameAs: ["https://instagram.com/voltmira.energy"],
  };
}

function founder(code) {
  return {
    "@type": "Person",
    "@id": FOUNDER,
    name: FOUNDER_NAME,
    jobTitle: pick(W.founder, code),
    worksFor: { "@id": ORG },
    url: url("about", code),
  };
}

function website() {
  return { "@type": "WebSite", "@id": WEB, url: `${SITE}/`, name: "VoltMira", inLanguage: LANGS, publisher: { "@id": ORG } };
}

function breadcrumb(name, code, title) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${url(name, code)}#breadcrumb`,
    itemListElement: [
      { "@type": "ListItem", position: 1, name: pick(W.home, code), item: home(code) },
      { "@type": "ListItem", position: 2, name: title, item: url(name, code) },
    ],
  };
}

/**
 * The JSON-LD graph of a public page.
 * @param {string} name   a SITE_PATHS key: home, discover, verify, sun, insights, faq, methodology, about
 * @param {string} code   ro | en | ru
 * @param {{ title: string, desc: string, heading?: string }} page   the page's own title, description and (for an article) headline
 */
export function pageGraph(name, code, { title, desc, heading } = {}) {
  const lang = LANGS.includes(code) ? code : "en";
  const short = String(title || "VoltMira").replace(/\s*\|\s*VoltMira\s*$/, "");
  const u = url(name, lang);
  const isHome = name === "home";
  const graph = [organization(lang), founder(lang), website()];
  const page = {
    "@type": name === "about" ? "AboutPage" : name === "faq" ? "FAQPage" : "WebPage",
    "@id": `${u}#page`,
    url: u,
    name: short,
    description: desc || undefined,
    inLanguage: lang,
    isPartOf: { "@id": WEB },
    publisher: { "@id": ORG },
  };
  if (name === "about") page.mainEntity = { "@id": FOUNDER };
  // the FAQ's questions are their own block (lib/sitePages.js builds it from the rendered page), so here the page is a plain WebPage
  if (name === "faq") page["@type"] = "WebPage";
  if (!isHome) {
    page.breadcrumb = { "@id": `${u}#breadcrumb` };
    graph.push(breadcrumb(name, lang, short));
  }
  graph.push(page);
  if (APPS[name]) {
    graph.push({
      "@type": "WebApplication",
      "@id": `${u}#app`,
      name: short,
      url: u,
      description: desc || undefined,
      applicationCategory: APPS[name].category,
      operatingSystem: "Any",
      browserRequirements: "Requires JavaScript",
      inLanguage: lang,
      isAccessibleForFree: true,
      offers: free,
      areaServed,
      provider: { "@id": ORG },
    });
  }
  if (isHome) {
    graph.push({
      "@type": "SoftwareApplication",
      "@id": `${SITE}/#studio`,
      name: "VoltMira Studio",
      url: `${SITE}/login`,
      description: pick(W.studio, lang),
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any",
      isAccessibleForFree: true,
      offers: free,
      areaServed,
      provider: { "@id": ORG },
    });
  }
  if (ARTICLE_DATES[name]) {
    graph.push({
      "@type": "Article",
      "@id": `${u}#article`,
      headline: String(heading || short).slice(0, 110),
      description: desc || undefined,
      inLanguage: lang,
      author: { "@id": FOUNDER },
      publisher: { "@id": ORG },
      mainEntityOfPage: { "@id": `${u}#page` },
      datePublished: ARTICLE_DATES[name].published,
      dateModified: ARTICLE_DATES[name].modified,
    });
  }
  return { "@context": "https://schema.org", "@graph": graph };
}

/** The <script type="application/ld+json"> block, safe inside HTML (no closing tag can appear in it). */
export function graphScript(name, code, page) {
  const json = JSON.stringify(pageGraph(name, code, page)).replace(/<\//g, "<\\/").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  return `<script type="application/ld+json">${json}</script>`;
}
