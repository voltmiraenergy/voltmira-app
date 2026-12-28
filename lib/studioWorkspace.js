// lib/studioWorkspace.js — the quotes the Workshop's jobs are linked to, with the price and the yield each one has. Server only.
import { JOBS_KEY } from "./studioKeys.js";
import { rowFigures, agreedEngines } from "./agreedFigures.js";
import { projectVisibility } from "./projectAccess.js";

/** One quote as a linked job reads it. */
export const quoteForJob = (p, E, agreed, cur) => {
  let cost = 0;
  try { cost = Number(rowFigures(p, E, agreed, cur).grossCost) || 0; } catch { /* a quote with no system yet */ }
  return { cost, yield: Number(p.yield_per_kwp) || null };
};

/** @returns {Promise<Record<string, { cost: number, yield: number|null }>>} by quote id; {} when anything is missing (never throws) */
export async function linkedQuotes(sb, co, user, E) {
  try {
    const { data } = await sb.from("studio_state").select("value").eq("key", JOBS_KEY).maybeSingle();
    const ids = [...new Set((Array.isArray(data?.value) ? data.value : []).map((j) => j?.projectId).filter((x) => /^[0-9a-f-]{36}$/i.test(String(x || ""))))];
    if (!ids.length) return {};
    const [{ data: rows }, sees] = await Promise.all([sb.from("projects").select("*").in("id", ids), projectVisibility(user, co)]);
    const agreed = (rows || []).some((p) => p.status === "won") ? await agreedEngines(sb, co) : null;
    return Object.fromEntries((rows || []).filter(sees).map((p) => [p.id, quoteForJob(p, E, agreed, co.currency)]));
  } catch { return {}; }
}
