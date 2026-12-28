// An offer is sent when it leaves, not when its link is made; a changed offer is noticed; a contact is sized from
// whatever is known (lib/offerServer.js, lib/leadProject.js, 2026-12-26).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { fakeDb } from "./fakeDb.testutil.js";
import { markSentWith, offerStateWith, SENT_VIA } from "./offerServer.js";
import { versionChanges } from "./proposalVersions.js";
import { fieldsFromLead } from "./leadProject.js";
import { panelPower } from "./panelSizing.js";
import { sentOnly } from "./proposalStats.js";
import { changeList, ovt } from "./offerVersionText.js";
import { NEW_OFFER_TEXT } from "./newOfferText.js";
import { projectWorkflow } from "./workflow.js";

const read = (f) => fs.readFileSync(new URL(f, import.meta.url), "utf8");
const NOW = "2026-12-26T10:00:00.000Z", OLD = "2026-12-01T10:00:00.000Z";
const db0 = (status = "draft", prop = {}) => fakeDb({
  projects: [{ id: "P1", company_id: "C1", title: "Casa Rusu", status }],
  proposals: [{ code: "abc", project_id: "P1", company_id: "C1", created_at: OLD, accepted_at: null, snapshot: { kw: 6 }, ...prop }],
});

test("the first send makes a draft sent, starts its validity, and says so once", async () => {
  const db = db0();
  const a = await markSentWith(db, "P1", "viber", NOW);
  assert.deepEqual([a.ok, a.already, a.sentAt, a.key], [true, false, NOW, "act_offer_sent"]);
  assert.equal(db.T.projects[0].status, "sent");
  assert.equal(db.T.proposals[0].created_at, NOW);
  const b = await markSentWith(db, "P1", "whatsapp", "2026-12-28T10:00:00.000Z");
  assert.deepEqual([b.ok, b.already], [true, true]);
  assert.equal(db.T.proposals[0].created_at, NOW, "sending again does not restart the validity");
});

test("a signed or lost offer keeps its status, and nothing is sent without a link or a known way", async () => {
  for (const st of ["won", "lost"]) {
    const db = db0(st);
    assert.equal((await markSentWith(db, "P1", "link", NOW)).already, true);
    assert.equal(db.T.projects[0].status, st);
  }
  assert.equal((await markSentWith(db0(), "P1", "pigeon", NOW)).ok, false);
  assert.equal((await markSentWith(fakeDb({ projects: [{ id: "P1", status: "draft" }], proposals: [] }), "P1", "link", NOW)).error, "no_offer");
  for (const via of Object.keys(SENT_VIA)) assert.equal((await markSentWith(db0(), "P1", via, NOW)).ok, true, via);
});

test("the older version is noticed, the day's exchange rate is not a change, and a signed offer is left alone", async () => {
  const build = async () => ({ kw: 8, engine: { fx: { MDL: 20 } } });
  const st = await offerStateWith(db0("sent", { snapshot: { kw: 6, engine: { fx: { MDL: 19 } } } }), "P1", build);
  assert.deepEqual(st.changes, [{ k: "kw", from: 6, to: 8 }]);
  assert.equal(st.at, OLD);
  assert.deepEqual((await offerStateWith(db0("sent", { snapshot: { kw: 8, engine: { fx: { MDL: 19 } } } }), "P1", build)).changes, []);
  assert.deepEqual((await offerStateWith(db0("won"), "P1", build)).changes, []);
  assert.deepEqual((await offerStateWith(db0("sent", { accepted_at: NOW }), "P1", build)).changes, []);
});

test("versions are compared by content, not by the order the database gives keys back in; the typed price counts", () => {
  const a = { engine: { costPerKw: 900, horizon: 25 }, options: [{ kw: 5, label: "A" }], paySchedule: { a: 1, b: 2 } };
  const b = { engine: { horizon: 25, costPerKw: 900 }, options: [{ label: "A", kw: 5 }], paySchedule: { b: 2, a: 1 } };
  assert.deepEqual(versionChanges(a, b), []);
  assert.deepEqual(versionChanges({ ...a, costOverride: 0 }, { ...b, costOverride: 5000 }), [{ k: "total" }]);
  assert.deepEqual(versionChanges(a, { ...b, costOverride: 0 }), [], "no typed price, then and now");
  const nf = (n, d) => Number(n).toFixed(d);
  assert.equal(changeList([{ k: "kw", from: 6, to: 8 }, { k: "total" }], "ro", nf), `${ovt("ch_kw", "ro", { a: "6.0", b: "8.0" })}, ${ovt("ch_total", "ro")}`);
});

const D = { price: 0.18, fx: 19.8, baseYield: 1100, bom: (kw) => [{ kind: "panel", spec: "440 W", qty: Math.round((kw * 1000) / 440) }], locate: async () => ({ lat: 47, lon: 28.8 }), sun: async () => ({ yieldPerKwp: 1250.4, monthlyShape: Array(12).fill(1) }) };
const LEAD = { name: "Ion", email: "ion@example.com", address: "Strada Ceucari 2", monthly_bill: 1400 };

test("a contact keeps everything it said, whatever the map and the sun data answer", async () => {
  const full = await fieldsFromLead(LEAD, D);
  assert.deepEqual([full.address, full.client_email, full.lat, full.yield_per_kwp], ["Strada Ceucari 2", "ion@example.com", 47, 1250]);
  assert.ok(full.kw >= 2 && full.cons > 800);
  assert.equal(full.kw, panelPower(full.bom).kwp, "the size and the panels say the same thing from the start");

  const boom = async () => { throw new Error("down"); };
  const quiet = console.error; console.error = () => {};
  try {
    const noMap = await fieldsFromLead(LEAD, { ...D, locate: boom });
    assert.deepEqual([noMap.address, noMap.client_email, noMap.lat, noMap.cons], ["Strada Ceucari 2", "ion@example.com", undefined, full.cons]);
    assert.ok(noMap.kw > 0 && noMap.bom.length && !("yield_per_kwp" in noMap), "sized on the average, and not passed off as the roof's own");
    const noSun = await fieldsFromLead(LEAD, { ...D, sun: boom });
    assert.deepEqual([noSun.lat, noSun.kw], [47, noMap.kw]);
  } finally { console.error = quiet; }
});

test("nothing to size from is not sized: no household is made up, and the note and the estimate count", async () => {
  assert.deepEqual(await fieldsFromLead({ name: "Ion" }, D), {});
  assert.deepEqual(await fieldsFromLead({ address: "undeva" }, { ...D, locate: async () => null }), { address: "undeva" });
  const placed = await fieldsFromLead({ address: "Strada Ceucari 2", phone: "+373 60 000 000" }, D);
  assert.deepEqual([placed.cons, placed.kw, placed.lat, placed.notes], [undefined, undefined, 47, "Tel: +373 60 000 000"]);
  const wish = await fieldsFromLead({ note: "vreau 6 kW + baterie 10 kWh" }, D);
  assert.deepEqual([wish.kw, wish.batt, wish.batt_kwh, "bom" in wish], [6, true, 10, false]);
  const seen = await fieldsFromLead({ ...LEAD, estimate: { kw: 8, consKwh: 9100 } }, D);
  assert.equal(seen.cons, 9100, "the figures the client was shown, not the bill worked out again");
  assert.ok(Math.abs(seen.kw - 8) < 0.5);
  assert.match(read("../app/(app)/projects/[id]/editor.jsx"), /\[5000, NO_BILL_KWH\]\.includes/);
});

test("a saved template brings its system; the client's address, place and bill stay the client's", async () => {
  const system = { kw: 12.5, batt: true, cons: 14000 };
  const a = await fieldsFromLead({ name: "Ion", address: "Strada Ceucari 2" }, { ...D, system });
  assert.deepEqual([a.kw, a.batt, a.cons, a.address, a.lat, a.yield_per_kwp, "bom" in a], [12.5, true, 14000, "Strada Ceucari 2", 47, 1250, false]);
  const b = await fieldsFromLead(LEAD, { ...D, system });
  assert.deepEqual([b.kw, b.cons], [12.5, (await fieldsFromLead(LEAD, D)).cons], "the bill still says the consumption");
});

test("a draft with a link is not a sent offer anywhere", () => {
  const stats = new Map([["d", { code: "x", sentAt: OLD, opens: 0 }], ["s", { code: "y", sentAt: OLD, opens: 0 }]]);
  const out = sentOnly(stats, [{ id: "d", status: "draft" }, { id: "s", status: "sent" }]);
  assert.deepEqual([out.get("d").sentAt, out.get("s").sentAt, stats.get("d").sentAt], [null, OLD, OLD]);
  const w = projectWorkflow({ project: { id: "d", market: "MD", status: "draft", title: "x", created_at: OLD, updated_at: OLD, install_progress: {} }, stats: stats.get("d"), now: Date.parse(NOW), todayKey: "2026-12-26" });
  assert.equal(w.next.key, "send");
});

test("making the link records nothing; only a send does", () => {
  const a = read("./actions.js");
  const make = a.slice(a.indexOf("export async function createProposal"), a.indexOf("export async function readyOffer"));
  assert.doesNotMatch(make, /status: |logActivity|sendCrmWebhook/);
  const mark = a.slice(a.indexOf("export async function markOfferSent"), a.indexOf("export async function offerPhone"));
  assert.match(mark, /"proposal\.sent"/);
  const ed = read("../app/(app)/projects/[id]/editor.jsx");
  // the one write left is for edits an earlier version of the app kept on the device, and only while the job is a draft
  const direct = ed.match(/update\(\{ status: "sent" \}\)[^;]*;/g) || [];
  assert.equal(direct.length, 1);
  assert.match(direct[0], /\.eq\("status", "draft"\)/);
  const pdf = ed.slice(ed.indexOf("async function downloadPdf"), ed.indexOf("Chromium's cold launch"));
  assert.doesNotMatch(pdf, /markSent\(/);
  assert.match(pdf, /setPdfAsk\(true\)/);
});

test("the new-offer words are in three languages, with the same blanks", () => {
  for (const [k, row] of Object.entries(NEW_OFFER_TEXT)) {
    assert.equal(row.length, 3, k);
    const blanks = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
    for (const s of row) { assert.ok(s, k); assert.equal(blanks(s), blanks(row[0]), k); assert.doesNotMatch(s, /[\u2014\u00b7\u2713]/, k); }
  }
});
