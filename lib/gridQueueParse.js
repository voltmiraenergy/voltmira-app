// lib/gridQueueParse.js: Moldelectrica's two lists read from their PDFs. The
// register of connection approvals ("Registrul de evidență a avizelor de
// racordare") and the waiting list ("Lista de așteptare a avizelor de
// racordare") are tables exported from Excel: every cell is centred and may run
// over several lines, and a PDF keeps no table, only pieces of text at
// coordinates. Columns are found from the heading row; in each column the lines
// are handed out to the rows so that every cell's lines sit round the height of
// its row's number, which is how the table centres them.
//
// Who applied is read and dropped here: the app keeps what is needed to judge a
// connection (where, what, how much, until when) and never an applicant's name.
// Used by scripts/build-grid-queue.mjs. Pure; no I/O.

const fold = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[ţț]/g, "t").replace(/[şș]/g, "s").replace(/\s+/g, " ").trim();
const squash = (s) => String(s || "").replace(/\s+/g, " ").trim();

/** The columns of each list, left to right, by the words their headings start with. */
export const REGISTER_COLS = [["no", /^nr\.?$/], ["ref", /^nr\. ?ar/], ["issued", /^data emiterii/], ["expires", /^data expirarii(?!.*extindere)/], ["ext", /^ar extins/],
  ["extended", /^data expirarii.*extindere/], ["place", /^loca/], ["point", /^adresa/], ["tech", /^tipul/], ["mw", /^capacitate/], ["kv", /^unom/], ["who", /^solicitant/]];
export const WAITING_COLS = [["no", /^nr\.?$/], ["who", /^denumirea/], ["asked", /^data/], ["place", /^locul/], ["mw", /^puterea/], ["prio", /^categoria/], ["tech", /^tipul/],
  ["point", /^punctul/], ["why", /^motivele/]];

const mid = (i) => i.x + (Number(i.width) || 0) / 2;

/** The pieces of one visual line joined: a gap becomes a space. */
function joinLine(items) {
  let s = "", end = null;
  for (const i of [...items].sort((a, b) => a.x - b.x)) {
    const fs = Number(i.fontSize) || Number(i.height) || 8;
    s += (end != null && i.x - end > 0.12 * fs && !s.endsWith(" ") && !i.str.startsWith(" ") ? " " : "") + i.str;
    end = i.x + (Number(i.width) || 0);
  }
  return squash(s);
}

/** Items of one column as lines, top first: [{ y, text }]. */
function linesOf(items) {
  const rows = [];
  for (const i of [...items].sort((a, b) => b.y - a.y)) {
    const tol = 0.45 * (Number(i.fontSize) || Number(i.height) || 8);
    const r = rows.find((x) => Math.abs(x.y - i.y) <= tol);
    if (r) r.items.push(i); else rows.push({ y: i.y, items: [i] });
  }
  return rows.map((r) => ({ y: r.y, text: joinLine(r.items) })).filter((r) => r.text);
}

/**
 * The lines of a column handed out to the rows in order, each row's lines
 * round its centre: the split with the least total distance between a cell's
 * middle and its row's (dynamic programming; a cell has up to 12 lines).
 */
export function splitLines(lines, centres, maxLines = 12) {
  const R = centres.length, L = lines.length;
  const cost = Array.from({ length: R + 1 }, () => Array(L + 1).fill(Infinity));
  const from = Array.from({ length: R + 1 }, () => Array(L + 1).fill(0));
  cost[0][0] = 0;
  for (let r = 1; r <= R; r++) {
    for (let l = 0; l <= L; l++) {
      for (let k = 0; k <= Math.min(maxLines, l); k++) {
        const before = cost[r - 1][l - k];
        if (!Number.isFinite(before)) continue;
        // an empty cell is dearer than any cell a line or so off its centre
        const c = k === 0 ? 25 : Math.abs((lines[l - k].y + lines[l - 1].y) / 2 - centres[r - 1]);
        if (before + c < cost[r][l]) { cost[r][l] = before + c; from[r][l] = k; }
      }
    }
  }
  const out = Array(R).fill("");
  for (let r = R, l = L; r > 0; r--) { const k = from[r][l]; out[r - 1] = squash(lines.slice(l - k, l).map((x) => x.text).join(" ")); l -= k; }
  return out;
}

/** The left edge of each column, from its heading's middle: halfway between neighbours is not good enough for uneven columns, so the widest text decides. */
function columnBounds(heads, body) {
  const mids = heads.map((h) => h.x);
  return heads.map((h, i) => {
    if (i === 0) return -Infinity;
    // the gap between the two headings that no body text crosses, nearest the middle
    const lo = mids[i - 1], hi = mids[i];
    const spans = body.map((b) => [b.x, b.x + (Number(b.width) || 0)]);
    let best = (lo + hi) / 2, score = Infinity;
    for (let s = 1; s < 60; s++) {
      const x = lo + ((hi - lo) * s) / 60;
      const crossed = spans.filter(([a, b]) => a < x - 0.2 && b > x + 0.2).length;
      const sc = crossed * 1000 + Math.abs(x - (lo + hi) / 2);
      if (sc < score) { score = sc; best = x; }
    }
    return best;
  });
}

/**
 * A list's rows from its pages.
 * @param {object[][]} pages  unpdf's text items per page ({ str, x, y, width, height, fontSize }, origin bottom-left)
 * @param {[string, RegExp][]} cols  REGISTER_COLS or WAITING_COLS
 * @returns {{ title: string, rows: Record<string,string>[] }}
 */
export function readTable(pages, cols) {
  let bounds = null, heads = null, title = "";
  const rows = [];
  for (const raw of pages) {
    let items = (raw || []).filter((i) => i && typeof i.str === "string" && i.str.trim() && Number.isFinite(i.x) && Number.isFinite(i.y));
    if (!heads) {
      // the heading row: everything above the first row number
      const firstNo = items.filter((i) => /^1$/.test(i.str.trim())).sort((a, b) => a.x - b.x)[0];
      if (!firstNo) continue;
      const nr = items.filter((i) => /^nr\.?$/i.test(i.str.trim()) && Math.abs(mid(i) - mid(firstNo)) < 25).sort((a, b) => b.y - a.y)[0];
      if (!nr) throw new Error("no heading row");
      // the title is the one long line at the top
      const top = linesOf(items.filter((i) => i.y > nr.y))[0];
      title = top ? top.text : "";
      // every heading is centred on the height of "Nr.": it reaches as far below it as the tallest one does above
      const under = items.filter((i) => !top || i.y < top.y - 2);
      const reach = Math.max(0, ...under.map((i) => i.y - nr.y)) + 2;
      const head = under.filter((i) => i.y > nr.y - reach);
      // the pieces of a heading stand over one another: grouped by overlap across
      const groups = [];
      for (const i of [...head].sort((a, b) => a.x - b.x)) {
        const a = i.x, b = i.x + (Number(i.width) || 0);
        const g = groups.find((q) => a < q.b - 1 && b > q.a + 1);
        if (g) { g.items.push(i); g.a = Math.min(g.a, a); g.b = Math.max(g.b, b); } else groups.push({ a, b, items: [i] });
      }
      const named = groups.map((g) => ({ x: (g.a + g.b) / 2, text: fold(linesOf(g.items).map((l) => l.text).join(" ")) }));
      heads = cols.map(([key, re]) => { const g = named.find((n) => re.test(n.text)); return g ? { key, x: g.x } : null; });
      const lost = cols.filter((_, i) => !heads[i]).map(([k]) => k);
      if (lost.length) throw new Error(`headings not found: ${lost.join(", ")}`);
      items = items.filter((i) => !head.includes(i) && (!top || i.y < top.y - 2));
    }
    bounds = columnBounds(heads, items);
    const colOf = (i) => { let c = 0; while (c + 1 < bounds.length && mid(i) >= bounds[c + 1]) c++; return c; };
    const by = heads.map(() => []);
    for (const i of items) by[colOf(i)].push(i);
    const nos = linesOf(by[0]).filter((l) => /^\d+$/.test(l.text));
    if (!nos.length) continue;
    const centres = nos.map((n) => n.y);
    const cells = heads.map((h, c) => (c === 0 ? nos.map((n) => n.text) : splitLines(linesOf(by[c]), centres)));
    nos.forEach((_, r) => rows.push(Object.fromEntries(heads.map((h, c) => [h.key, cells[c][r]]))));
  }
  return { title, rows };
}

/** The latest dd.mm.yy(yy) in a text, as YYYY-MM-DD; "" when it holds none. */
export function latestDate(text) {
  const all = [...String(text || "").matchAll(/(\d{1,2})\.(\d{2})\.(\d{4}|\d{2})(?!\d)/g)].map(([, d, m, y]) => `${y.length === 2 ? "20" + y : y}-${m}-${d.padStart(2, "0")}`)
    .filter((k) => !Number.isNaN(Date.parse(k + "T00:00:00Z")));
  return all.sort().at(-1) || "";
}
const firstDate = (text) => latestDate((String(text || "").match(/\d{1,2}\.\d{2}\.\d{2,4}/) || [""])[0]);

/** What a plant is, from the type as printed (its words may be broken across lines). */
export function techOf(text) {
  const s = fold(text).replace(/[^a-z]/g, "");
  const out = [];
  if (/^cef|solara|fotovoltaic/.test(s)) out.push("pv");
  if (/^cee|eolian/.test(s)) out.push("wind");
  if (/cogenerare/.test(s)) out.push("chp");
  if (/motoare/.test(s)) out.push("engine");
  if (/stocare/.test(s)) out.push("bess");
  if (/utilizare/.test(s)) out.push("load");
  return out;
}

/** The point as the operator names it: a substation or a line, without the cell's number and the transformer's voltages. */
export function pointOf(text) {
  const s = squash(text).replace(/[–—]/g, "-");
  const line = s.match(/LEA\s*(\d+)\s*kV\s+(?!prin|derivat)(.+?)(?:\s+in derivatia.*|,.*)?$/i) || s.match(/.*LEA\s*(\d+)\s*kV\s+(.+)$/i);
  const sub = s.match(/\bSE\s+(?!proprie)(.+?)(?=\s+\d+\s*\/|,|$)/i);
  if (sub && !/\bLEA\b/i.test(s)) return { kind: "sub", name: squash(sub[1]) };
  if (line) return { kind: "line", name: squash(line[2].replace(/^.*LEA\s*\d+\s*kV\s+/i, "").replace(/^derivata spre SE\s+/i, "").replace(/\s+(derivata|in derivatia)\b.*$/i, "").replace(/\s*-\s*(?!\d)/g, " - ")) };
  return { kind: "sub", name: squash(s.replace(/^ID-?\d+\s*kV\s+(existenta\s+)?(din cadrul|din|in)\s+/i, "")) };
}

const mwOf = (t) => { const m = String(t || "").replace(",", ".").match(/^\s*(\d+(?:\.\d+)?)\s*$/); return m ? Number(m[1]) : null; };

/** A register row as the app keeps it; `bad` names what could not be read. The applicant is not among the fields. */
export function readApproval(r) {
  const p = pointOf(r.point), bad = [];
  const note = fold((String(r.who || "").match(/\*(.*)$/) || ["", ""])[1]);
  const out = {
    no: Number(r.no), ref: squash(r.ref).replace(/\s+din\s+.*$/i, ""), issued: firstDate(r.issued), until: latestDate(`${r.expires} ${r.extended}`),
    place: squash(r.place), tech: techOf(r.tech), mw: mwOf(r.mw), kv: mwOf(r.kv), pt: p.name, ptKind: p.kind, flex: /flexibil/.test(note),
  };
  if (!out.issued) bad.push("issued");
  if (!out.until) bad.push("until");
  if (!out.tech.length) bad.push("tech");
  if (out.mw == null) bad.push("mw");
  if (out.kv == null) bad.push("kv");
  if (!out.pt) bad.push("point");
  if (!out.place) bad.push("place");
  return { ...out, bad };
}

/** What the operator says is overloaded: "Supraîncărcarea LEA 110 kV A - B, supraîncărcarea AT C" -> ["LEA 110 kV A - B", "AT C"]. */
export const overloads = (why) => squash(why).replace(/[–—]/g, "-").split(/,\s*|\s+și\s+(?=LEA|AT)/i).map((s) => squash(s.replace(/^supra[îi]nc[ăa]rcarea\s+/i, ""))).filter(Boolean);

/** A waiting-list row as the app keeps it, without the applicant. */
export function readWaiting(r) {
  const p = pointOf(r.point), bad = [];
  const out = { no: Number(r.no), asked: firstDate(r.asked), place: squash(r.place), tech: techOf(r.tech), mw: mwOf(r.mw), prio: squash(r.prio), pt: p.name, ptKind: p.kind,
    kv: Number((String(r.point).match(/LEA\s*(\d+)/i) || String(r.point).match(/ID-\s*(\d+)/i) || [])[1]) || null, why: overloads(r.why) };
  if (!out.asked) bad.push("asked");
  if (!out.tech.length) bad.push("tech");
  if (out.mw == null) bad.push("mw");
  if (!out.pt) bad.push("point");
  if (!out.why.length) bad.push("why");
  return { ...out, bad };
}
