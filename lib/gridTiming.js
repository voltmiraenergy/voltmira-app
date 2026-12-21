// lib/gridTiming.js — how long the grid connection took on this installer's own jobs near the client (2026-12-20,
// the Glint review: "grid timing by area"). The client's offer can then say, under its stages of work, "on our jobs in
// the Ialoveni area, signing to connection took typically 47 days (5 jobs in the last 12 months)".
//
// Only the installer's own record counts: a grid file marked connected (grid_submissions, the /grid page), the day it
// was marked so (grid_submission_events, else the file's last update) and the day the client signed the offer online
// (proposals.accepted_at), the same reading as the /grid page's average (lib/gridOverview.js). Connections in the
// last 12 months only. The area is the client's raion when at least MIN_JOBS jobs were connected there, else the
// grid operator's area; under MIN_JOBS in both, nothing is said (a figure from one or two jobs is an anecdote).
// The median, not the mean: one file stuck for months would otherwise speak for all.
//
// Frozen in the offer's snapshot when the offer is made (lib/proposalSnapshot.js), like every other figure in it:
// an offer already sent keeps what it said. Experience, never a promise: the offer says so next to the figure.
import { daysBetween } from "./gridRules.js";
import { dayKeyOf } from "./tz.js";
import { splitMdAddress, suggestOperator, OPERATORS } from "./mdGrid.js";
import { raionId, raionName, RAION } from "./mdRaions.js";

/** The fewest connected jobs an area needs before the offer quotes a figure for it. */
export const MIN_JOBS = 3;

/** The raion of a Moldovan address ("..., s. Horești, r-nul Ialoveni" -> "ialoveni"), or null when it cannot tell. */
export function raionOfAddress(address) {
  const a = splitMdAddress(address);
  for (const part of [a.district, a.locality, ...String(address || "").split(",")]) {
    const id = raionId(String(part || "").replace(/^\s*(s|sat|or|oras|com)\.?\s+/i, ""));
    if (id && RAION[id]) return id;
  }
  return null;
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/**
 * @param {object} a
 * @param {object[]} a.subs       grid_submissions rows (id, project_id, operator, status, updated_at)
 * @param {object[]} [a.events]   grid_submission_events rows of those (submission_id, to_status, created_at)
 * @param {Map<string,string>} a.signedAt   project id -> when its offer was signed online (ISO)
 * @param {Map<string,string>} a.addresses  project id -> its address
 * @param {string} a.today        YYYY-MM-DD
 * @param {{ address?: string, projectId?: string }} a.target  the offer being made
 * @returns {{ days: number, n: number, area: "raion"|"operator", id: string } | null}
 */
export function gridTiming({ subs = [], events = [], signedAt = new Map(), addresses = new Map(), today, target = {} }) {
  const connectedOn = new Map();
  for (const e of events) {
    if (e.to_status !== "connected") continue;
    const d = dayKeyOf(e.created_at);
    if (d && (!connectedOn.has(e.submission_id) || connectedOn.get(e.submission_id) < d)) connectedOn.set(e.submission_id, d);
  }
  // one span per job: its latest connected file
  const seen = new Set();
  const spans = [];
  for (const s of [...subs].sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))) {
    if (s.status !== "connected" || seen.has(s.project_id) || s.project_id === target.projectId) continue;
    seen.add(s.project_id);
    const on = connectedOn.get(s.id) || dayKeyOf(s.updated_at);
    const signed = dayKeyOf(signedAt.get(s.project_id));
    if (!on || !signed || daysBetween(on, today) > 365) continue;
    const d = daysBetween(signed, on);
    // a connection recorded before the signature, or the same day, is a record kept after the fact: not timing
    if (d == null || d < 2) continue;
    spans.push({ d, raion: raionOfAddress(addresses.get(s.project_id)), operator: s.operator });
  }
  const raion = raionOfAddress(target.address);
  const operator = suggestOperator(target.address);
  const inRaion = raion ? spans.filter((x) => x.raion === raion) : [];
  if (inRaion.length >= MIN_JOBS) return { days: median(inRaion.map((x) => x.d)), n: inRaion.length, area: "raion", id: raion };
  const inOperator = spans.filter((x) => x.operator === operator);
  if (OPERATORS[operator] && inOperator.length >= MIN_JOBS) return { days: median(inOperator.map((x) => x.d)), n: inOperator.length, area: "operator", id: operator };
  return null;
}

/** The area a figure speaks for, as the client reads it: the raion's name, else the grid operator's. */
export const gridAreaName = (g, lang = "ro") => (g?.area === "raion" ? raionName(g.id, lang) : OPERATORS[g?.id]?.short || "");

// Romanian puts "de" between a number and its noun from 20 on, except when the last two digits are 01 to 19
// ("47 de zile", "5 zile", "101 zile")
const roDe = (k) => (k % 100 === 0 && k > 0) || k % 100 >= 20;
const counted = (k, lang, ro, en, ru) => (lang === "ro" ? `${k} ${roDe(k) ? "de " : ""}${ro}` : lang === "ru" || lang === "uk" ? `${k}${ru}` : `${k} ${en}`);

/** The words for the offer's sentence (app/p/[code]/text.js q4_grid_typical): the area, the days and the jobs. */
export function gridTimingVars(g, lang = "ro") {
  return {
    area: gridAreaName(g, lang),
    // Russian and Ukrainian: "47 дн.", and the count of jobs stands alone after a colon, so no noun has to agree with it
    days: counted(g.days, lang, "zile", "days", " дн."),
    jobs: counted(g.n, lang, "lucrări", g.n === 1 ? "job" : "jobs", ""),
    d: g.days, n: g.n,
  };
}

/** What a stored figure may be: anything else (an old or altered snapshot) is not shown. */
export function cleanGridTiming(g) {
  if (!g || typeof g !== "object") return null;
  const days = Number(g.days), n = Number(g.n);
  if (!Number.isInteger(days) || days < 2 || days > 730 || !Number.isInteger(n) || n < MIN_JOBS || n > 10000) return null;
  if (g.area === "raion" && RAION[g.id]) return { days, n, area: "raion", id: g.id };
  if (g.area === "operator" && OPERATORS[g.id]) return { days, n, area: "operator", id: g.id };
  return null;
}

/**
 * Reads the installer's own grid record (row security keeps it to the workspace; the company filter is a second
 * fence) and works out the figure for this offer. Best effort and never throws: an offer is made without it.
 * @param {object} sb  the installer's own Supabase client
 * @param {{ id?: string, company_id?: string, market?: string, address?: string }} p  the project
 */
export async function loadGridTiming(sb, p, { now = Date.now() } = {}) {
  try {
    if (!sb || p?.market !== "MD" || !p.company_id) return undefined;
    const { data: subs, error } = await sb.from("grid_submissions").select("id, project_id, operator, status, updated_at")
      .eq("company_id", p.company_id).eq("status", "connected").order("updated_at", { ascending: false }).limit(500);
    if (error || !subs?.length) return undefined;
    const ids = [...new Set(subs.map((s) => s.project_id))];
    const [props, events, projects] = await Promise.all([
      sb.from("proposals").select("project_id, accepted_at").in("project_id", ids).not("accepted_at", "is", null),
      sb.from("grid_submission_events").select("submission_id, to_status, created_at").in("submission_id", subs.map((s) => s.id)).eq("to_status", "connected"),
      sb.from("projects").select("id, address").in("id", ids),
    ]);
    const signedAt = new Map();
    for (const r of props?.data || []) if (!signedAt.has(r.project_id) || signedAt.get(r.project_id) > r.accepted_at) signedAt.set(r.project_id, r.accepted_at);
    const addresses = new Map((projects?.data || []).map((r) => [r.id, r.address || ""]));
    const g = gridTiming({ subs, events: events?.data || [], signedAt, addresses, today: dayKeyOf(new Date(now).toISOString()), target: { address: p.address, projectId: p.id } });
    return g || undefined;
  } catch {
    return undefined;
  }
}
