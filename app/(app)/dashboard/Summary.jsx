"use client";
// app/(app)/dashboard/Summary.jsx — the sentence under the greeting: what is waiting, counted from the to-do list itself
// ("Te așteaptă o factură de încasat, 8 clienți de contactat și 3 lucrări de dus mai departe."). A row put away for today
// (dayTicks.js) is not counted.
import { dt, listOf } from "../../../lib/dashText.js";
import { useTicks } from "./dayTicks.js";

/** @param {{ moves: { key: string, group: string }[], order: string[], todayKey: string, lang: string }} p  order: the groups, first things first */
export default function Summary({ moves, order, todayKey, lang }) {
  const { done } = useTicks(todayKey);
  const open = moves.filter((m) => !done[m.key]);
  const n = {};
  for (const m of open) n[m.group] = (n[m.group] || 0) + 1;
  const parts = order.filter((g) => n[g]).slice(0, 3).map((g) => dt("sum_" + g, lang, { n: n[g] }));
  // something waits that the sentence has no word for: the list says it, and "nothing is waiting" would be false
  if (open.length && !parts.length) return null;
  return <p className="db-sum">{parts.length ? dt("sum", lang, { list: listOf(parts, lang) }) : dt("sum_none", lang)}</p>;
}
