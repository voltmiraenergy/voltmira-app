// lib/proposalVersions.js, lib/offerIntro.js and the phase 3 wiring: an offer updated becomes a new version instead of
// an overwrite, the reference the client signs names the version, what changed is said in the installer's terms, the
// missing table is told apart from any other failure, and the introduction is plain text of bounded length.
// The database calls run against a small in-memory stand-in of the Supabase client, not a real database.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { isMissingTable, versionOf, offerRef, versionChanges, latestVersion, recordVersion, versionHistory } from "./proposalVersions.js";
import { isAppPath } from "./appPaths.js";
import { cleanIntro, introParas, INTRO_MAX } from "./offerIntro.js";

const base = {
  title: "Casa Popescu", client: "Ion Popescu", address: "Ialoveni", kw: 6.16, batt: false, battKwh: 10, cons: 4800, price: 3.62,
  loanMonthly: 0, options: [], bom: [{ kind: "panel", brand: "LONGi", model: "Hi-MO 6", spec: "440 W", qty: 14, unit_price: 90 }],
  engine: { fx: { MDL: 20.3 }, baseYield: 1250, offerTerms: { incl: ["Montaj"], excl: [] } }, vatRatePct: 0, version: 1,
};

test("the reference names the version from the second one on", () => {
  assert.equal(offerRef("k7m2qx9a", 1), "k7m2qx9a");
  assert.equal(offerRef("k7m2qx9a", 3), "k7m2qx9a-v3");
  assert.equal(offerRef("k7m2qx9a", undefined), "k7m2qx9a");
  assert.equal(versionOf({}), 1, "an offer made before versions is version 1");
  assert.equal(versionOf({ version: 4 }), 4);
  assert.equal(versionOf({ version: "x" }), 1);
});

test("a missing table is told apart from any other failure", () => {
  assert.ok(isMissingTable({ code: "42P01", message: 'relation "public.proposal_versions" does not exist' }));
  assert.ok(isMissingTable({ code: "PGRST205", message: "Could not find the table 'public.proposal_versions' in the schema cache" }));
  assert.ok(!isMissingTable({ code: "23505", message: "duplicate key value violates unique constraint" }));
  assert.ok(!isMissingTable({ code: "42501", message: "new row violates row-level security policy" }));
  assert.ok(!isMissingTable(null));
});

test("what changed, in the installer's terms", () => {
  assert.deepEqual(versionChanges(base, { ...base, version: 2 }), [], "issued again with the same data");
  const ch = versionChanges(base, { ...base, kw: 8.8, batt: true, battKwh: 10, bom: [{ ...base.bom[0], qty: 20 }], intro: "Bună ziua" });
  assert.deepEqual(ch.map((c) => c.k), ["kw", "batt", "gear", "intro"]);
  assert.deepEqual(ch[0], { k: "kw", from: 6.16, to: 8.8 });
  assert.deepEqual(ch[1], { k: "batt", from: 0, to: 10 }, "a battery switched on counts from 0 kWh");
  // the installer's purchase price is not part of the offer: changing it alone changes nothing the client sees
  assert.deepEqual(versionChanges(base, { ...base, bom: [{ ...base.bom[0], unit_price: 70 }] }), []);
  // the exchange rate and the offer's lists are said on their own, not as "settings"
  assert.deepEqual(versionChanges(base, { ...base, engine: { ...base.engine, fx: { MDL: 19.9 } } }).map((c) => c.k), ["fx"]);
  assert.deepEqual(versionChanges(base, { ...base, engine: { ...base.engine, offerTerms: { incl: [], excl: ["Avize"] } } }).map((c) => c.k), ["terms"]);
  assert.deepEqual(versionChanges(base, { ...base, engine: { ...base.engine, baseYield: 1200 } }).map((c) => c.k), ["settings"]);
  assert.deepEqual(versionChanges(base, { ...base, paySchedule: { steps: [{ trigger: "signed", pct: 100 }] } }).map((c) => c.k), ["pay"]);
});

// ---- an in-memory stand-in of the few Supabase calls these helpers make
function fakeDb({ missing = false, rows = [] } = {}) {
  const table = [...rows];
  const err = missing ? { code: "PGRST205", message: "Could not find the table 'public.proposal_versions' in the schema cache" } : null;
  const q = (filters = [], order = null, lim = null) => ({
    select: () => q(filters, order, lim),
    eq: (k, v) => q([...filters, (r) => r[k] === v], order, lim),
    order: (k, o) => q(filters, { k, asc: o?.ascending !== false }, lim),
    limit: (n) => q(filters, order, n),
    run() {
      if (err) return { data: null, error: err };
      let out = table.filter((r) => filters.every((f) => f(r)));
      if (order) out.sort((a, b) => (order.asc ? 1 : -1) * (a[order.k] - b[order.k]));
      if (lim != null) out = out.slice(0, lim);
      return { data: out, error: null };
    },
    maybeSingle() { const r = this.run(); return Promise.resolve({ data: r.data ? r.data[0] || null : null, error: r.error }); },
    then(res, rej) { return Promise.resolve(this.run()).then(res, rej); },
  });
  return {
    table,
    from: () => ({
      select: () => q(),
      insert: (row) => {
        if (err) return Promise.resolve({ error: err });
        if (table.some((r) => r.code === row.code && r.version === row.version)) return Promise.resolve({ error: { code: "23505", message: "duplicate key" } });
        table.push({ created_at: new Date().toISOString(), ...row });
        return Promise.resolve({ error: null });
      },
    }),
  };
}

test("versions are recorded one after another, a second copy of a number is refused", async () => {
  const db = fakeDb();
  assert.deepEqual(await latestVersion(db, "abcd1234"), { version: null, missing: false });
  assert.deepEqual(await recordVersion(db, { code: "abcd1234", companyId: "c1", version: 1, snapshot: base }), { ok: true });
  assert.deepEqual(await recordVersion(db, { code: "abcd1234", companyId: "c1", version: 2, snapshot: { ...base, kw: 8, version: 2 } }), { ok: true });
  assert.equal((await latestVersion(db, "abcd1234")).version, 2);
  assert.deepEqual(await recordVersion(db, { code: "abcd1234", companyId: "c1", version: 2, snapshot: base }), { ok: false, error: "duplicate" });
  const h = await versionHistory(db, { code: "abcd1234", acceptedAt: "2026-12-05T10:00:00Z" });
  assert.deepEqual(h.versions.map((v) => [v.version, v.current, v.accepted]), [[2, true, true], [1, false, false]], "newest first, the latest is the one signed");
  assert.equal(h.versions[1].changes, null, "the first version has nothing before it");
  assert.deepEqual(h.versions[0].changes.map((c) => c.k), ["kw"]);
});

test("without the table, nothing pretends the history was kept", async () => {
  const db = fakeDb({ missing: true });
  assert.equal((await latestVersion(db, "abcd1234")).missing, true);
  assert.deepEqual(await recordVersion(db, { code: "abcd1234", companyId: "c1", version: 1, snapshot: base }), { ok: false, missing: true });
  assert.deepEqual(await versionHistory(db, { code: "abcd1234" }), { missing: true, versions: [] });
});

test("the introduction is plain text, at most 600 characters and 4 paragraphs", () => {
  assert.equal(cleanIntro(null), "");
  assert.equal(cleanIntro("  Bună ziua,\r\n\r\nvă propunem\n  un sistem. "), "Bună ziua,\n\nvă propunem un sistem.");
  assert.equal(cleanIntro("a\u0000b\u0007c"), "a b c");
  assert.ok(cleanIntro("x".repeat(900)).length <= INTRO_MAX);
  assert.equal(introParas("1\n\n2\n\n3\n\n4\n\n5").length, 4);
  // markup stays text: the page and the PDF print it as React text, never as HTML
  assert.equal(cleanIntro("<b>Salut</b>"), "<b>Salut</b>");
});

const src = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8");

test("updating an offer makes a new version; the link and its code stay", () => {
  const a = src("./actions.js");
  const regen = a.slice(a.indexOf("export async function regenerateProposal"), a.indexOf("export async function createProject"));
  assert.match(regen, /snapshot\.version = version/);
  assert.match(regen, /recordVersion\(/);
  assert.match(regen, /\.eq\("code", existing\.code\)\.is\("accepted_at", null\)/, "never once the client accepted");
  assert.match(regen, /return \{ code: existing\.code, version, history \}/);
  const create = a.slice(a.indexOf("export async function createProposal"), a.indexOf("export async function offerPhone"));
  assert.match(create, /snapshot\.version = 1/);
  // the payment stages and the introduction are frozen with the offer, so a later edit reaches the client only in a new version
  const snap = src("./proposalSnapshot.js");
  assert.match(snap, /snap\.paySchedule = pay/);
  assert.match(snap, /snap\.intro = intro/);
  assert.match(src("./proposalPublic.js"), /prop\.snapshot\?\.paySchedule \|\| pjAll\?\.pay_schedule/);
});

test("the preview signs nothing, records nothing and is for signed-in installers only", () => {
  const view = src("../app/p/[code]/OfferView.jsx");
  // the signing panel and the reading-time recorder are not drawn in a preview
  assert.match(view, /\{preview \? \(/);
  assert.match(view, /tracking && !accepted && !preview && <SectionTracker/);
  assert.ok(isAppPath("/offer-preview/abc"));
  const prev = src("./proposalPreview.js");
  assert.match(prev, /projectVisibility\(user, co\)/);
  assert.ok(!/\.insert\(|\.update\(|\.delete\(/.test(prev), "the preview writes nothing");
  assert.match(src("./proposalPublic.js"), /tracking: !preview && offerTrackingOn\(\)/);
  const pdf = src("../app/api/projects/[id]/offer-preview-pdf/route.js");
  assert.match(pdf, /cookies: authCookies\(req\)/);
  assert.match(pdf, /projectVisibility\(user, co\)/);
});

test("SQL: versions are readable and insertable by the workspace only, never changed; the two new event kinds", () => {
  const sql = src("../supabase/add-proposal-versions.sql");
  assert.match(sql, /create table if not exists public\.proposal_versions/);
  assert.match(sql, /unique \(code, version\)/);
  assert.match(sql, /enable row level security/);
  assert.match(sql, /for select\s+using \(company_id = my_company_id\(\)\)/);
  assert.match(sql, /for insert\s+with check \(company_id = my_company_id\(\)\)/);
  assert.ok(!/for (update|delete|all)/i.test(sql), "no policy that changes or removes a version");
  assert.match(sql, /'section', 'option', 'pdf', 'decline'/);
  assert.match(sql, /char_length\(offer_intro\) <= 600/);
  // every kind the event route accepts and writes is allowed by the constraint (referral is stored elsewhere)
  const route = src("../app/api/proposal/[code]/route.js");
  const allowed = JSON.parse(/const allowed = (\[[^\]]+\])/.exec(route)[1].replace(/'/g, '"'));
  const kinds = /check \(kind in \(([^)]+)\)\)/.exec(sql)[1].split(",").map((s) => s.trim().replace(/'/g, ""));
  for (const k of allowed.filter((k) => k !== "referral")) assert.ok(kinds.includes(k), k);
});

test("an offer frozen before the tariff's kind was kept reads as the plain one, not as changed", () => {
  const next = { kw: 6, price: 0.18, tariffMode: "flat", engine: { a: 1 }, vatRatePct: 20 };
  const { tariffMode, ...prev } = next;
  assert.deepEqual(versionChanges(prev, next), []);
  assert.deepEqual(versionChanges(prev, { ...next, tariffMode: "tou" }).map((c) => c.k), ["usage"]);
});

test("what the client's link does not show yet: only what the installer changed on the quote", async () => {
  const { unsentChanges } = await import("./proposalVersions.js");
  const row = { title: "Casa", client_name: "Ion", address: "Orhei", kw: 6, price: 0.23, cons: 5000, batt: false, batt_kwh: 10, options: [], bom: [], loan_monthly: 0, use_monthly: false, cons_monthly: null, yield_per_kwp: null };
  // as an offer freezes it, with the starter equipment and settings the quote itself does not hold; and as older offers did, with no tariffMode
  const sent = { title: "Casa", client: "Ion", address: "Orhei", kw: 6, price: 0.23, cons: 5000, batt: false, battKwh: 10, options: [], bom: [{ kind: "panel", qty: 14 }], costOverride: 0, loanMonthly: 0, engine: { fx: { MDL: 19.9 }, costPerKw: 900 }, vatRatePct: 20 };
  assert.deepEqual(unsentChanges(row, sent), []);
  assert.deepEqual(unsentChanges({ ...row, offer_price: 5400 }, sent).map((c) => c.k), ["total"], "a new price for the client is a change");
  assert.deepEqual(unsentChanges({ ...row, kw: 8, yield_per_kwp: 1210 }, sent).map((c) => c.k), ["kw", "yield"]);
  assert.deepEqual(unsentChanges(row, null), []);
});

test("a new tariff or a new way of working out the energy is not told as the firm's change on an offer already sent", async () => {
  const { engineBase } = await import("./engineSettings.js");
  const now = (engine) => ({ ...engineBase({ engine }), fx: { MDL: 19.9 } }), before = (engine) => ({ ...engine, subsidyAmountRon: 20000, fx: { MDL: 19.9 } });
  const ks = (a, b) => versionChanges({ ...base, engine: a }, { ...base, engine: b }).map((c) => c.k);
  assert.deepEqual(ks(before({}), now({})), [], "an offer sent before the change");
  assert.deepEqual(ks(before({ costPerKw: 900, mdDayRateMdl: 3.75, mdNightRateMdl: 2.94 }), now({ costPerKw: 900, mdDayRateMdl: 3.75, mdNightRateMdl: 2.94 })), []);
  assert.deepEqual(ks(before({ costPerKw: 900 }), now({ costPerKw: 950 })), ["settings"], "the firm's own change is still said");
  assert.deepEqual(ks(now({}), { ...now({}), tariffRules: [{ id: "x" }] }), []);
});
