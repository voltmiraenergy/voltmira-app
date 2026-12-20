// lib/my/views.test.js: turning saved rows into what a page shows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtDate, fmtNum, fmtMoney, fmtPrice, fmtMonth, unitKwh, shortPlace, analysisTitle, stateLabel, summaryLine, groupStates, activityFeed, nextStep, energyUseLine, safeJson, methodLine } from "./views.js";
import { tFor } from "./copy.js";
import { verifyStrings } from "./verifyStrings.js";

const NBSP = /[  ]/g;
const plain = (s) => s.replace(NBSP, " ");

test("dates are shown in the person's language and in Moldova's time zone, not the server's", () => {
  assert.equal(plain(fmtDate("2026-11-06T10:00:00Z", "en")), "6 Nov 2026");
  assert.match(fmtDate("2026-11-06T10:00:00Z", "ro"), /6 nov\.? 2026/);
  assert.match(fmtDate("2026-11-06T10:00:00Z", "ru"), /6 нояб\.? 2026/);
  // no trailing "г." in Russian: the sentence around a date adds its own full stop ("2026 г.." was on screen)
  assert.ok(!/г\.?$/u.test(fmtDate("2026-11-06T10:00:00Z", "ru")), fmtDate("2026-11-06T10:00:00Z", "ru"));
  assert.ok(!fmtDate("2026-11-06T10:00:00Z", "ru").endsWith("."));
  // 23:30 UTC on the 5th is already the 6th in Chisinau (UTC+2 in November)
  assert.equal(plain(fmtDate("2026-11-05T23:30:00Z", "en")), "6 Nov 2026");
  assert.equal(fmtDate("not a date", "en"), "");
  assert.equal(fmtDate(null, "en"), "");
});

test("numbers and money follow the language; nothing is shown for a value that is not a number", () => {
  assert.equal(fmtNum(2.5, "ro"), "2,5");
  assert.equal(fmtNum(2.5, "en"), "2.5");
  assert.equal(plain(fmtNum(8300, "ru", 0)), "8 300");
  assert.equal(fmtNum(null, "en"), "");
  assert.equal(fmtNum(NaN, "en"), "");
  assert.equal(plain(fmtMoney(8900, "MDL", "en")), "8,900 MDL");
  assert.equal(fmtMoney(undefined, "MDL", "en"), "");
});

test("a place is shortened to its first two parts and never cut mid-word", () => {
  assert.equal(shortPlace("Bulevardul Ștefan cel Mare și Sfânt, Chișinău, sectorul Centru, Moldova"), "Bulevardul Ștefan cel Mare și Sfânt, Chișinău");
  assert.equal(shortPlace("Chișinău"), "Chișinău");
  assert.equal(shortPlace(""), "");
  assert.equal(shortPlace(undefined), "");
  assert.ok(shortPlace("x".repeat(200) + ", y").length <= 60);
});

test("an analysis is called by its title, or by what it is about, in the person's language", () => {
  const t = tFor("en");
  assert.equal(analysisTitle({ kind: "discover", title: "My roof", summary: {} }, t, "en"), "My roof");
  assert.equal(analysisTitle({ kind: "discover", title: null, summary: { place: "Strada Exemplu 1, Chișinău, Moldova", recommendedKw: 2.5 } }, t, "en"), "Strada Exemplu 1, Chișinău: 2.5 kW");
  assert.equal(analysisTitle({ kind: "discover", title: null, summary: { recommendedKw: 4 } }, t, "en"), "4 kW system");
  assert.equal(analysisTitle({ kind: "verify", title: null, summary: { dcKwp: 6.6 } }, t, "en"), "6.6 kWp offer");
  assert.equal(analysisTitle({ kind: "verify", title: null, summary: {} }, t, "en"), "Offer check");
  assert.equal(analysisTitle({ kind: "compare", title: null, summary: {} }, t, "en"), "Compare");
  assert.equal(analysisTitle({ kind: "verify", title: null, summary: { dcKwp: 6.6 } }, tFor("ro"), "ro"), "Oferta de 6,6 kWp");
});

test("the five questions of a Verify result take the worst state among their parts, as the results page groups them", () => {
  const g = { document: "ok", energy: "attention", register: "attention", financial: "ok", technical: "incomplete", evidence: "ok", price: "incomplete" };
  assert.deepEqual(groupStates(g), [
    { id: "document", state: "ok" }, { id: "energy", state: "attention" }, { id: "financial", state: "attention" }, { id: "technical", state: "incomplete" }, { id: "evidence", state: "ok" },
  ]);
  assert.deepEqual(groupStates({ document: "problem" }).map((x) => x.state), ["problem", "none", "none", "none", "none"]);
  assert.deepEqual(groupStates(null).map((x) => x.state), ["none", "none", "none", "none", "none"]);
});

test("the one-line summary of a saved analysis says what it found, in the words of /verify", () => {
  const vt = verifyStrings("en");
  const t = tFor("en");
  assert.equal(stateLabel("attention", vt), "Needs clarification");
  assert.equal(stateLabel("nonsense", vt), "");
  assert.equal(summaryLine({ kind: "verify", summary: { worst: "attention" } }, t, "en", vt), "Most important finding: needs clarification");
  assert.equal(summaryLine({ kind: "discover", summary: { payback: { pess: 7, expc: 6, opti: 5 } } }, t, "en", vt), "Payback 5 to 7 years");
  assert.equal(summaryLine({ kind: "discover", summary: {} }, t, "en", vt), "");
  assert.equal(summaryLine({ kind: "verify", summary: { worst: "none" } }, t, "en", vt), "", "nothing to say is not made up");
  const ro = verifyStrings("ro"), ru = verifyStrings("ru");
  assert.equal(stateLabel("ok", ro), "Susținut");
  assert.equal(stateLabel("ok", ru), "Подтверждено");
});

test("recent activity: saved analyses by when they were saved, properties by when they were added or last changed, newest first, at most six", () => {
  const t = tFor("en");
  const analyses = [
    { id: "a1", kind: "discover", title: "Old", summary: {}, created_at: "2026-11-01T10:00:00Z" },
    { id: "a2", kind: "verify", title: null, summary: { dcKwp: 6 }, created_at: "2026-11-05T10:00:00Z" },
  ];
  const properties = [
    { id: "p1", name: "House", created_at: "2026-11-02T10:00:00Z", updated_at: "2026-11-02T10:00:10Z" },   // added
    { id: "p2", name: "Farm", created_at: "2026-10-01T10:00:00Z", updated_at: "2026-11-04T10:00:00Z" },    // changed later
  ];
  const feed = activityFeed({ analyses, properties }, t, "en");
  assert.deepEqual(feed.map((f) => f.text), ["Analysis saved: 6 kWp offer", "Property updated: Farm", "Property added: House", "Analysis saved: Old"]);
  assert.deepEqual(feed.map((f) => f.href), ["/my/analyses/a2", "/my/properties/p2", "/my/properties/p1", "/my/analyses/a1"]);
  assert.ok(feed.every((f) => f.date));
  const many = Array.from({ length: 12 }, (_, i) => ({ id: `x${i}`, kind: "discover", title: "t", summary: {}, created_at: `2026-11-${String(i + 1).padStart(2, "0")}T00:00:00Z` }));
  assert.equal(activityFeed({ analyses: many }, t, "en").length, 6);
  assert.deepEqual(activityFeed({}, t, "en"), []);
});

test("the dashboard suggests a next step from facts only, and nothing when there is nothing to suggest", () => {
  assert.deepEqual(nextStep({ properties: 0, analyses: 0, unlinked: 0 }), { key: "next_add_property" });
  assert.deepEqual(nextStep({ properties: 1, analyses: 0, unlinked: 0 }), { key: "next_first_analysis" });
  assert.deepEqual(nextStep({ properties: 1, analyses: 3, unlinked: 2 }), { key: "next_unlinked", params: { n: 2 } });
  assert.equal(nextStep({ properties: 1, analyses: 3, unlinked: 0 }), null);
});

test("a property's yearly use is shown with where it came from, or as not provided: never an estimate", () => {
  const t = tFor("en");
  assert.equal(energyUseLine({ annual_kwh: null }, t, "en"), "Yearly use not provided");
  assert.equal(energyUseLine({ annual_kwh: "4200.5", consumption_source: "from_bills" }, t, "en"), "4,200.5 kWh a year, from your bills");
  assert.equal(energyUseLine({ annual_kwh: 3000, consumption_source: null }, t, "en"), "3,000 kWh a year, entered by you");
  assert.equal(energyUseLine({ annual_kwh: null }, tFor("ru"), "ru"), "Годовое потребление не указано");
});

test("the method version is shown in words, in the person's language, and a part it does not know is kept as it was saved", () => {
  assert.equal(methodLine("econ 2026-11-05.1; assess 1; asOf 2026-11-06", tFor("en")), "financial model 2026-11-05.1, check 1, data as of 2026-11-06");
  assert.equal(methodLine("econ 2026-11-05.1; asOf 2026-11-06", tFor("ro")), "calcul financiar 2026-11-05.1, date la 2026-11-06");
  assert.equal(methodLine("econ 2026-11-05.1; asOf 2026-11-06", tFor("ru")), "финансовая модель 2026-11-05.1, данные на 2026-11-06");
  assert.equal(methodLine("future 7; econ 1", tFor("en")), "future 7, financial model 1");
  assert.equal(methodLine("", tFor("en")), "");
  assert.equal(methodLine(null, tFor("en")), "");
});

test("JSON placed in a page cannot close the script tag or break out of it", () => {
  const evil = { a: "</script><script>alert(1)</script>", b: "<!--", c: "&", ls: String.fromCharCode(0x2028), ps: String.fromCharCode(0x2029), ok: "Ștefan, Москва" };
  const s = safeJson(evil);
  assert.ok(!s.includes("<") && !s.includes(">") && !s.includes("&"));
  assert.ok(!s.includes(String.fromCharCode(0x2028)) && !s.includes(String.fromCharCode(0x2029)));
  assert.deepEqual(JSON.parse(s), evil, "and it reads back exactly");
});

test("a property's place on the way to solar comes from its own rows only, with one next step", async () => {
  const { journeyOf, JOURNEY } = await import("./views.js");
  const p = { id: "p1", characteristics: {} };
  const an = (kind, property_id = "p1") => ({ kind, property_id });
  assert.deepEqual(JOURNEY, ["explore", "offer", "compare", "solar"]);
  assert.equal(journeyOf(p, []).stage, "explore");
  assert.equal(journeyOf(p, []).next.action, "discover", "nothing yet: start with an estimate");
  assert.equal(journeyOf(p, [an("discover")]).next.action, "verify", "an estimate made: check an offer next");
  assert.equal(journeyOf(p, [an("verify", "other"), an("verify", null)]).stage, "explore", "another property's offers do not count");
  const one = journeyOf(p, [an("verify"), an("discover")]);
  assert.deepEqual([one.stage, one.index, one.offers, one.estimates, one.next.key], ["offer", 1, 1, 1, "jn_next_offer"]);
  const two = journeyOf(p, [an("verify"), an("verify"), an("verify")]);
  assert.deepEqual([two.stage, two.next.key, two.next.params.n], ["compare", "jn_next_compare", 3]);
  assert.equal(journeyOf({ id: "p1", characteristics: { solarKwp: 5.5 } }, [an("verify")]).stage, "solar", "panels in place, whatever was checked before");
  assert.equal(journeyOf({ id: "p1", characteristics: { solarKwp: 0 } }, []).stage, "explore", "zero kWp is no system");
});

test("a bill's price keeps two decimals; months are named in each language; kWh is written the language's way", () => {
  assert.equal(fmtPrice(2.7, "en"), "2.70");
  assert.equal(fmtPrice(1113.75, "en"), "1,113.75");
  assert.equal(fmtPrice(null, "en"), "");
  assert.equal(fmtMonth("2026-11", "en"), "November 2026");
  assert.equal(fmtMonth("2026-11-01", "ro"), "noiembrie 2026");
  assert.match(fmtMonth("2026-11", "ru"), /^ноябрь 2026$/);
  assert.deepEqual([unitKwh("ro"), unitKwh("en"), unitKwh("ru")], ["kWh", "kWh", "кВт·ч"]);
});
