"use client";
// app/(app)/dashboard/TodoLine.jsx — the line under the greeting: how much there is to do and what is out with clients. The
// rows put away for today (dayTicks.js) are not counted, so the number is the list's own.
import { dt } from "../../../lib/dashText.js";
import { useTicks } from "./dayTicks.js";

/** @param {{ keys: string[], out: string, todayKey: string, lang: string }} p  `out`: the sentence about the offers with clients */
export default function TodoLine({ keys, out, todayKey, lang }) {
  const { done } = useTicks(todayKey);
  const n = keys.filter((k) => !done[k]).length;
  return <p className="dx-summary">{[n ? dt("todo_n", lang, { n }) : dt("sum_none", lang), out].filter(Boolean).join(" ")}</p>;
}
