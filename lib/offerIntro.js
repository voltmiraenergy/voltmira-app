// lib/offerIntro.js: the installer's own introduction on an offer (projects.offer_intro, add-proposal-versions.sql).
// Plain text, at most 600 characters, paragraphs kept (at most 4): the offer prints it as written, never as markup.

export const INTRO_MAX = 600;

/** @param {unknown} v @returns {string} the cleaned introduction, "" when there is none */
export function cleanIntro(v) {
  if (typeof v !== "string") return "";
  const paras = v
    .replace(/\r\n?/g, "\n")
    // control characters other than the line break
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ")
    .split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean).join(" "))
    .filter(Boolean)
    .slice(0, 4);
  return paras.join("\n\n").slice(0, INTRO_MAX).trim();
}

/** The introduction as paragraphs, for the page and the PDF. */
export const introParas = (v) => cleanIntro(v).split("\n\n").filter(Boolean);
