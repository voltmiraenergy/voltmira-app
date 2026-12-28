// components/ui/tagClass.js: the class list for the installer app's one small tag (styles: .vm-tag in
// app/(app)/AppTheme.jsx). Plain JS so server pages, client pages and the tests (lib/brandRules.test.js) can all use it;
// components/ui/Tag.jsx is the same thing as a component.
// A page says what the tag MEANS and never how it looks: tone "ok" (done, paid, connected), "warn" (waiting, due),
// "bad" (late, refused), "info" (a neutral fact), or nothing (quiet). `outline` draws only its edge, for a mark that
// sits on a coloured row.
export const TAG_TONES = Object.freeze(["ok", "warn", "bad", "info"]);
const TONES = new Set(TAG_TONES);
/** The tone of an offer's status: a draft is quiet. */
export const OFFER_TONE = Object.freeze({ sent: "info", won: "ok", lost: "bad" });

/** The class list for a tag, for markup that cannot use the component (a string built in a loop, a table cell). */
export function tagClass(tone, { outline = false, className = "" } = {}) {
  return ["vm-tag", TONES.has(tone) ? tone : "", outline ? "outline" : "", className].filter(Boolean).join(" ");
}

/** The class list for a state word (.vm-state): a coloured word with a thin rule on its left. */
export function stateClass(tone, className = "") {
  return ["vm-state", TONES.has(tone) ? tone : "", className].filter(Boolean).join(" ");
}
