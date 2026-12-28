// app/(app)/dashboard/whole.jsx — what is read as one thing is never cut in two at the end of a line.

/** A word with a hyphen in it, an invoice's number, "e-mail" or "întreabă-l": the to-do list and the first steps. @param {string} s */
export const whole = (s) => String(s).split(/(\S+-\S+)/).map((w, i) => (i % 2 ? <span key={i} className="db-whole">{w}</span> : w));

/**
 * The big figures of a row: how wide the longest of them is in their own type, in em (measured, a little to the safe side).
 * dashboard.css makes the whole row as small as that one needs, so "2 672 010 лей" keeps to one line in a phone's tile.
 * @param {(string|number)[]} values
 */
export const widest = (values) => Math.max(1, ...values.map((v) => [...String(v)]
  .reduce((em, c) => em + (/\d/.test(c) ? 0.63 : /[\s.,]/.test(c) ? 0.27 : /[a-z]/.test(c) ? 0.4 : 0.68), 0))).toFixed(2);
