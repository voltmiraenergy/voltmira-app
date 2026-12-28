// lib/studioWeek.js — the Workshop's install calendar (Studio job, Installation step).
//
// It was a week with no date (Monday to Friday, for ever), filled with four invented clients and two invented crews, which were saved
// into the workspace the first time a real job was planned (2026-12-28). An entry now carries its day, and entries that name no job of
// the workspace are left out.
//
// Pure. Days are "YYYY-MM-DD" in the reader's own calendar.

const pad = (n) => String(n).padStart(2, "0");
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The working days (Monday to Saturday) of the week `offset` weeks from now. */
export function weekDays(offset = 0, now = new Date()) {
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + 7 * offset);
  return Array.from({ length: 6 }, (_, i) => dayKey(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i)));
}

/** The saved calendar, cleaned: only entries of real jobs, each with a date (an old one keeps its weekday, in the current week). */
export function cleanWeek(list, { jobIds, samples = false, now = new Date() } = {}) {
  const days = weekDays(0, now);
  return (Array.isArray(list) ? list : [])
    .filter((x) => x && (samples || (x.jobId && (!jobIds || jobIds.has(x.jobId)))))
    .map((x) => (/^\d{4}-\d\d-\d\d$/.test(x.date || "") ? x : { ...x, date: days[Math.min(5, Math.max(0, Number(x.day) || 0))] }));
}

/** The calendar with a job planned on a day: a job has one install day, so planning it again moves it. */
export const planJob = (list, entry) => [...list.filter((x) => x.jobId !== entry.jobId), entry];
