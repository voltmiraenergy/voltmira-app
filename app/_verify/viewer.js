// app/_verify/viewer.js: shows a SAVED Verify analysis in My VoltMira with the very code that showed it the first time (results.js), so a saved
// result reads exactly like the one the person saw: the five questions, each finding with its evidence chain, what the check does not cover,
// and the questions to ask the installer. Nothing is recomputed: the page gives it the assessment as it was saved, and the words in the
// person's language. Everything from the assessment is put in with textContent (results.js), never as markup.
import { renderAssessment } from "./results.js";
import { fill } from "./dom.js";

const holder = document.getElementById("vm-analysis");
const root = document.getElementById("vm-viewer");
if (holder && root) {
  try {
    // the data sits in an inert <template> (its content is a fragment, not part of the page)
    const data = JSON.parse(holder.content ? holder.content.textContent : holder.textContent);
    const T = data.strings || {};
    const t = (k, p) => fill(T[k] != null ? T[k] : k, p, data.lang || "ro");
    renderAssessment(root, data.assessment, data.notices || {}, { t, lang: data.lang || "ro", noAgain: true, onCopied: () => {} });
  } catch {
    root.textContent = "";
  }
}
