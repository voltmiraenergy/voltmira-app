"use client";
// app/(app)/dashboard/dayTicks.js — "Done for today": the rows the installer has put away until tomorrow. Kept in this
// browser only (localStorage), never in the offer or the job, so they come back by themselves the next morning. The
// line under the greeting (TodoLine.jsx), the list (NextMoves.jsx) and the client map (map/ClientMap.jsx) read the same
// ticks, so they always agree.
import { useSyncExternalStore } from "react";

const STORE = "vm_dx_done";
const NONE = {};
const hear = new Set();
let kept = null;                                  // the ticks of this visit, when the browser keeps no storage
let memo = { raw: "", day: "", map: NONE };

function raw() {
  try { return localStorage.getItem(STORE) || ""; } catch { return kept || ""; }
}

/** Today's ticks, { row key: today }; yesterday's never hide anything. The same object until something changes. */
function read(day) {
  const now = raw() || kept || "";
  if (now === memo.raw && day === memo.day) return memo.map;
  let map = NONE;
  try {
    const mine = Object.entries(JSON.parse(now || "{}")).filter(([, d]) => d === day);
    if (mine.length) map = Object.fromEntries(mine);
  } catch { /* not ours any more: nothing is put away */ }
  memo = { raw: now, day, map };
  return map;
}

function write(map) {
  const s = JSON.stringify(map);
  try { localStorage.setItem(STORE, s); kept = null; } catch { kept = s; }
  for (const fn of hear) fn();
}

function listen(fn) {
  hear.add(fn);
  window.addEventListener("storage", fn);         // ticked in another tab
  return () => { hear.delete(fn); window.removeEventListener("storage", fn); };
}

/** @returns {{ done: Record<string, string>, tick: (key: string) => void, restore: () => void }} */
export function useTicks(todayKey) {
  const done = useSyncExternalStore(listen, () => read(todayKey), () => NONE);
  return { done, tick: (key) => write({ ...read(todayKey), [key]: todayKey }), restore: () => write({}) };
}
