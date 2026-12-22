// The blocks at the top of a result and of the report (lib/offerSummary.js): Verified, Potential issues, Missing information, Needs an
// expert's review, what to do next; and the "Report a mistake" e-mail.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summaryOf, mistakeHref, MISTAKE_TO, SUMMARY_SHOW } from "./offerSummary.js";
import { bySeverity } from "./offerVerdicts.js";
import { splitQuestions } from "./offerHeadline.js";
import { assessOffer } from "./assessOffer.js";
import { reviewOf, confidenceOf } from "@voltmira/engine/evidence";
import { wordsFor } from "./verifyWords.js";
import { VERIFY_RO } from "../app/_landing/i18n-verify-ro.mjs";
import { VERIFY_RU } from "../app/_landing/i18n-verify-ru.mjs";
import { fuzzInputs, goodOffer, SUN, SITE, USE } from "./assessFixtures.testutil.js";

const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
const STEPS = ["problem", "expert", "choose", "answer", "send", "recheck", "read_limits"];

test("the blocks only sort what the assessment holds: every finding in exactly one block, by its own state, nothing added", () => {
  let n = 0;
  for (const input of fuzzInputs(9191, 40)) {
    const a = assessOffer({ ...input, today: "2026-12-15" }).assessment;
    const s = summaryOf(a);
    const byId = new Map(a.records.map((r) => [r.id, r]));
    const count = (st) => a.records.filter((r) => stateOf(r) === st).length;
    const flagged = a.records.filter((r) => ["problem", "attention"].includes(stateOf(r)));
    const okLow = a.records.filter((r) => stateOf(r) === "ok" && confidenceOf(r) === "low").length;
    assert.equal(s.found.total, count("ok") - okLow, `case ${n}: verified is what is fine on figures someone stands behind`);
    assert.equal(s.unknown.unconfirmed.total, okLow, `case ${n}: fine on something unconfirmed is never called verified`);
    assert.equal(s.expert.total, flagged.filter(reviewOf).length, `case ${n}: an engineer's look is what reviewOf says`);
    assert.equal(s.attention.total, flagged.length - s.expert.total, `case ${n}: potential issues`);
    assert.equal(s.unknown.total, count("incomplete"), `case ${n}: missing`);
    assert.equal(s.found.total + s.unknown.unconfirmed.total + s.attention.total + s.expert.total + s.unknown.total, a.records.length, `case ${n}: every finding once`);
    for (const [block, ok] of [[s.found, ["ok"]], [s.unknown.unconfirmed, ["ok"]], [s.attention, ["problem", "attention"]], [s.expert, ["problem", "attention"]], [s.unknown, ["incomplete"]]]) {
      assert.ok(block.ids.length <= SUMMARY_SHOW && block.ids.length === Math.min(SUMMARY_SHOW, block.total), `case ${n}: how many are shown`);
      for (const id of block.ids) assert.ok(byId.has(id) && ok.includes(stateOf(byId.get(id))), `case ${n}: ${id} is in its block`);
    }
    for (const id of s.found.ids) assert.notEqual(confidenceOf(byId.get(id)), "low", `case ${n}: ${id} is not verified on low confidence`);
    for (const id of s.expert.ids) assert.ok(reviewOf(byId.get(id)), `case ${n}: ${id} is for an engineer`);
    for (const id of s.attention.ids) assert.ok(!reviewOf(byId.get(id)), `case ${n}: ${id} needs no engineer`);
    // the most severe first (lib/offerVerdicts.js bySeverity), and at the same severity a problem before a point to clear up
    const worst = bySeverity([...a.records.filter((r) => stateOf(r) === "problem"), ...a.records.filter((r) => stateOf(r) === "attention")]);
    assert.deepEqual(s.attention.ids, worst.filter((r) => !reviewOf(r)).slice(0, SUMMARY_SHOW).map((r) => r.id), `case ${n}: severity order`);
    assert.deepEqual(s.expert.ids, worst.filter(reviewOf).slice(0, SUMMARY_SHOW).map((r) => r.id), `case ${n}: severity order, expert`);
    // what to ask: every question named for a finding is one of the assessment's own questions, and it names that finding
    for (const [id, q] of Object.entries(s.ask)) assert.ok(a.questions.includes(q) && (q.from || []).includes(id), `case ${n}: the question for ${id} is its own`);
    // the steps: only known codes, in their fixed order, always ending with what the check does not cover
    const codes = s.next.map((x) => x.code);
    assert.deepEqual(codes, STEPS.filter((c) => codes.includes(c)), `case ${n}: step order`);
    assert.equal(codes[codes.length - 1], "read_limits");
    assert.equal(codes.includes("problem"), count("problem") > 0);
    assert.equal(codes.includes("expert"), s.expert.total > 0);
    const send = s.next.find((x) => x.code === "send");
    assert.equal(send ? send.n : 0, splitQuestions(a).primary.length, `case ${n}: the questions to send are the ones the sheet puts first`);
    assert.ok(!codes.includes("answer"), "the assessment alone knows of no skipped answer");
    n++;
  }
});

/** A small invented assessment: one finding of each kind. */
const R = (id, dimension, outcome, status = "stated", code = "x") => ({ id, dimension, outcome, status, code, inputs: [], sources: [], assumptions: [], limitations: [], missing: [] });
const tiny = (over = {}) => ({
  records: [
    R("fin.claim", "financial", "attention", "stated", "claim_minor"),                          // minor
    R("tech.string.voc_cold", "technical", "problem", "validated", "string_voc_cold_problem"),  // critical
    R("doc.arith.total", "document", "attention", "stated", "arith_total_off"),                 // major
    R("fin.value", "financial", "ok"),
    R("energy.production", "energy", "ok"),
    R("fin.payback", "financial", "attention", "incomplete"),
  ],
  questions: [], fields: { conflicting: [] }, ...over,
});

test("an electrical limit crossed goes to an engineer; other issues come most severe first; verified puts the main checks first", () => {
  const s = summaryOf(tiny());
  assert.deepEqual(s.expert.ids, ["tech.string.voc_cold"], "a critical technical finding is for an engineer");
  assert.deepEqual(s.attention.ids, ["doc.arith.total", "fin.claim"]);
  assert.deepEqual(s.found.ids, ["energy.production", "fin.value"], "the main production check before a secondary money one");
  assert.deepEqual(s.unknown.ids, ["fin.payback"], "an incomplete finding is missing information, whatever its outcome says");
  assert.deepEqual(s.next.map((x) => [x.code, x.n]), [["problem", 1], ["expert", 1], ["recheck", undefined], ["read_limits", undefined]]);
});

test("a finding that is fine only on a rule or a value nobody confirmed is never called verified", () => {
  const low = { ...R("fin.value", "financial", "ok", "estimated"), inputs: [{ name: "claimed tariff", value: 1, unit: "MDL", grade: "assumption" }], assumptions: [{ code: "x" }] };
  const s = summaryOf({ records: [R("energy.production", "energy", "ok"), low], questions: [] });
  assert.deepEqual(s.found.ids, ["energy.production"]);
  assert.deepEqual(s.unknown.unconfirmed.ids, ["fin.value"]);
});

test("each issue carries the question it raised for the installer, the main questions first", () => {
  const q1 = { code: "q_arith_total", from: ["doc.arith.total"] }, q2 = { code: "q_dc_oversize", from: ["tech.string.voc_cold", "doc.arith.total"] };
  const s = summaryOf(tiny({ questions: [q2, q1] }));
  assert.equal(s.ask["tech.string.voc_cold"], q2);
  assert.ok([q1, q2].includes(s.ask["doc.arith.total"]));
  assert.equal(s.ask["fin.value"], undefined, "nothing to ask about what is fine");
});

test("values the documents disagree on and skipped answers are unknowns with a step each; with nothing open only one step is left", () => {
  const s = summaryOf(tiny({ fields: { conflicting: ["stated.priceTotal", "stated.dcKwp"] } }), { skipped: 2 });
  assert.equal(s.unknown.conflicts, 2);
  assert.equal(s.unknown.skipped, 2);
  assert.deepEqual(s.next.map((x) => [x.code, x.n]), [["problem", 1], ["expert", 1], ["choose", 2], ["answer", 2], ["recheck", undefined], ["read_limits", undefined]]);
  const clean = summaryOf({ records: [R("energy.production", "energy", "ok")], questions: [] });
  assert.deepEqual(clean.next.map((x) => x.code), ["read_limits"]);
  assert.deepEqual([clean.attention.total, clean.expert.total, clean.unknown.total, clean.unknown.notShown], [0, 0, 0, 0]);
  assert.deepEqual(summaryOf(null).next.map((x) => x.code), ["read_limits"], "an empty assessment breaks nothing");
});

test("a real offer: the items no document shows are counted from the completeness table, and the questions become a step", () => {
  const offer = goodOffer((o) => { o.scope.earthing.status = "not_stated"; o.scope.permits.status = "not_stated"; });
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-15" }).assessment;
  const s = summaryOf(a);
  assert.ok(s.unknown.notShown >= 2, "the two items the quote does not state");
  assert.ok(s.next.some((x) => x.code === "send" && x.n > 0));
});

test("Report a mistake: an e-mail to the contact mailbox with the fingerprint and the report code only, nothing from the documents", () => {
  const offer = goodOffer((o) => { o.seller = { value: "SolarTech Exemplu SRL", source: { kind: "proposal", page: 1, label: "", quote: "SolarTech Exemplu SRL", check: "verified" }, confirmed: true }; });
  const a = assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-15" }).assessment;
  a.manifest = { inputHash: "sha256:" + "ab".repeat(32), versions: {} };
  for (const lang of ["en", "ro", "ru"]) {
    const t = wordsFor(lang);
    const href = mistakeHref(a, { t, code: "abcdef012345" });
    assert.ok(href.startsWith(`mailto:${MISTAKE_TO}?subject=`), lang);
    const body = decodeURIComponent(href.split("&body=")[1]);
    assert.ok(body.includes("sha256:" + "ab".repeat(32)) && body.includes("abcdef012345"), `${lang}: the fingerprint and the code`);
    for (const secret of ["Strada Exemplu", "SolarTech", "72", "8300", "Chisinau"]) assert.ok(!body.includes(secret), `${lang}: nothing from the offer or the home (${secret})`);
    assert.ok(!/\{\w+\}|undefined|null/.test(body + decodeURIComponent(href.split("&body=")[0])), `${lang}: every placeholder filled`);
  }
  // without a report code (the page) and without a manifest (an old saved check), the e-mail still goes, with what there is
  const bare = decodeURIComponent(mistakeHref({ records: [] }, { t: wordsFor("en") }));
  assert.ok(bare.startsWith(`mailto:${MISTAKE_TO}`) && !/undefined|null|\{/.test(bare));
  // the mailbox is the one the legal pages and security.txt give
  assert.ok(readFileSync(new URL("../app/(legal)/LegalShell.jsx", import.meta.url), "utf8").includes(MISTAKE_TO));
  assert.ok(readFileSync(new URL("../app/api/security-txt/route.js", import.meta.url), "utf8").includes(MISTAKE_TO));
});

test("every block and step has its words in Romanian and Russian, not the English fallback", () => {
  const keys = ["sm_h", "sm_found_h", "sm_att_h", "sm_unk_h", "sm_next_h", "sm_go", "sm_more", "sm_found_none", "sm_att_none", "sm_unk_none", "sm_unk_items",
    ...STEPS.map((c) => "sm_nx_" + c), "sm_nx_send_go", "sm_nx_limits_go", "rp_nx_send", "rp_nx_read_limits", "rp_method", "rp_mistake_h", "rp_mistake",
    "mk_lead", "mk_link", "mk_subject", "mk_body", "mk_code", "mk_fp", "mk_what"];
  const en = wordsFor("en");
  for (const k of keys) {
    assert.notEqual(en(k), k, `${k} is on the page`);
    for (const [lang, dict] of [["ro", VERIFY_RO], ["ru", VERIFY_RU]]) assert.ok(typeof dict["vf_js_" + k] === "string" && dict["vf_js_" + k].length, `${k} in ${lang}`);
  }
  // the method names the page in each language's own address
  assert.match(wordsFor("ro")("rp_method"), /voltmira\.com\/methodology\b/);
  assert.match(wordsFor("ru")("rp_method"), /voltmira\.com\/ru\/methodology\b/);
  assert.match(en("rp_method"), /voltmira\.com\/en\/methodology\b/);
});

test("the report's first page shows the four categories, and each issue with what to ask the installer", async () => {
  const { renderReportHtml } = await import("./offerReport.js");
  let checked = 0;
  for (const input of fuzzInputs(9191, 60)) {
    const a = assessOffer({ ...input, today: "2026-12-22" }).assessment;
    const s = summaryOf(a);
    if (!s.expert.total || !s.attention.total) continue;
    for (const lang of ["en", "ro", "ru"]) {
      const t = wordsFor(lang);
      const html = renderReportHtml({ assessment: a, offer: input.offer, site: input.site, id: "x", lang, t, madeOn: "2026-12-22" });
      for (const k of ["sm_found_h", "sm_att_h", "sm_exp_h", "sm_unk_h", "sm_next_h"]) assert.ok(html.includes(`<h4>${t(k).replace(/'/g, "&#39;")}</h4>`) || html.includes(`<h4>${t(k)}</h4>`), `${lang}: ${k}`);
      const asked = [...s.attention.ids, ...s.expert.ids].filter((id) => s.ask[id]).length;
      assert.equal((html.match(/<span class="ask">/g) || []).length >= asked, true, `${lang}: every issue shown says what to ask`);
    }
    checked++;
    if (checked >= 3) break;
  }
  assert.ok(checked > 0, "the fuzz gave an offer with both kinds of issue");
});
