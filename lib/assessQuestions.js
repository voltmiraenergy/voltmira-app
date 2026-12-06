// lib/assessQuestions.js — what to ask the installer, from the findings that raised each question.
//
// Every record may carry questions (engine/evidence.js); this gathers them, once each, worst finding first, and adds the few questions
// every proposal should answer whatever was found. A question is a CODE and the numbers it mentions; the page words it in each language.
const RANK = { problem: 0, attention: 1, ok: 2 };

/** Questions every proposal should answer. `battery` adds the maker's compatibility statement for a battery or hybrid system. */
export function standingQuestions({ battery = false } = {}) {
  return [{ code: "q_datasheets" }, ...(battery ? [{ code: "q_compat_statement" }] : []), { code: "q_alt_sizes" }];
}

/**
 * @param {object[]} records  evidence records
 * @param {{ battery?: boolean }} [o]
 * @returns {{ code: string, params: object, from: string[] }[]}
 */
export function buildQuestions(records, { battery = false } = {}) {
  const ordered = [...records].sort((a, b) => RANK[a.outcome] - RANK[b.outcome]);   // a stable sort: within an outcome, the checks' own order
  const by = new Map();
  const add = (code, params, from) => {
    if (!by.has(code)) by.set(code, { code, params: params || {}, from: [] });
    if (from && !by.get(code).from.includes(from)) by.get(code).from.push(from);
  };
  for (const r of ordered) for (const q of r.questions || []) add(q.code, q.params, r.id);
  for (const q of standingQuestions({ battery })) add(q.code, q.params, null);
  return [...by.values()];
}
