// the clients on the dashboard's map: each once, who waits first, and a place that never claims more than is known
import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOf, leadKey, lookupText, mapClients, placeOf, projectKey, visitDays } from "./clientMap.js";
import { geoKey } from "./roofSite.js";

const NOW = Date.parse("2026-12-27T09:00:00Z");
const P = (id, o = {}) => ({ id, title: `Casa ${id}`, status: "sent", market: "MD", updated_at: "2026-12-20T10:00:00Z", ...o });
const l = (id, o = {}) => ({ id, name: `Client ${id}`, status: "new", created_at: "2026-12-26T10:00:00Z", ...o });
const all = (o) => mapClients({ now: NOW, isLive: (p) => !!p.commissioned_at, ...o });

test("every open client once: contacts, offers, jobs and running systems; lost and archived ones are not clients", () => {
  const got = all({
    projects: [P("a"), P("b", { status: "won" }), P("c", { status: "won", commissioned_at: "2026-05-01" }), P("d", { status: "lost" }), P("e", { status: "draft" })],
    leads: [l("1"), l("2", { status: "archived" }), l("3", { status: "converted" }), l("4", { status: "contacted" }), l("5", { status: null })],
  });
  assert.deepEqual(Object.fromEntries(got.map((c) => [c.key, c.kind])), {
    "p:a": "offer", "p:b": "job", "p:c": "system", "p:e": "offer", "l:1": "lead", "l:4": "lead", "l:5": "lead",
  });
  assert.equal(leadKey("1"), "l:1");
  assert.equal(projectKey("a"), "p:a");
});

test("who waits comes first, in the to-do list's own order; the rest by the day they last changed", () => {
  const got = all({
    projects: [P("a", { updated_at: "2026-12-25T10:00:00Z" }), P("b"), P("c", { updated_at: "2026-12-26T12:00:00Z" })],
    leads: [l("1")],
    moves: [{ key: "lead:1", client: "l:1" }, { key: "stock:p:9" }, { key: "hot:b", client: "p:b" }],
  });
  assert.deepEqual(got.map((c) => c.key), ["l:1", "p:b", "p:c", "p:a"]);
  assert.deepEqual(got.map((c) => c.move?.key || ""), ["lead:1", "hot:b", "", ""]);
});

test("the visits to come, a contact's and the crews', by day and hour; a visit under way still counts", () => {
  const got = all({
    projects: [P("a", { status: "won" }), P("b")],
    leads: [l("1", { visit_at: "2026-12-28T08:00:00Z" }), l("2", { visit_at: "2026-12-27T07:30:00Z" }), l("3", { visit_at: "2026-12-26T08:00:00Z" })],
    linkedLeads: [l("9", { project_id: "b", visit_at: "2026-12-29T08:00:00Z" })],
    visits: [
      { project_id: "a", kind: "install", crew_id: "k1", starts_at: "2026-12-27T06:00:00Z", ends_at: "2026-12-27T15:00:00Z" },
      { project_id: "a", kind: "survey", crew_id: "k2", starts_at: "2026-12-28T06:00:00Z", ends_at: "2026-12-28T07:00:00Z" },
      { project_id: "a", kind: "survey", crew_id: "k2", starts_at: "2026-12-20T06:00:00Z", ends_at: "2026-12-20T07:00:00Z" },
    ],
  });
  const days = visitDays(got);
  assert.deepEqual(days.map((d) => [d.day, d.items.map((i) => i.key + " " + i.kind)]), [
    ["2026-12-27", ["p:a install", "l:2 visit"]],
    ["2026-12-28", ["p:a survey", "l:1 visit"]],
    ["2026-12-29", ["p:b visit"]],
  ]);
});

test("only a place somebody pointed at is the house", () => {
  const pinned = P("a", { address: "Str. Cartușa 45, Durlești, Chișinău", lat: 47.02194, lon: 28.75955 });
  const got = placeOf({ kind: "offer", row: pinned });
  assert.equal(got.how, "pin");
  assert.deepEqual(got.at, [47.02194, 28.75955]);
  assert.equal(got.town.ro, "Durlești");
  // the offer took its place over from the contact, whose own came from the address they typed
  const lead = l("1", { lat: 47.02194, lon: 28.75955 });
  assert.equal(placeOf({ kind: "offer", row: pinned, lead }).how, "street");
  assert.equal(placeOf({ kind: "offer", row: pinned, lead: l("1", { estimate: { lat: 47.02194, lon: 28.75955 } }) }).how, "street");
  // or it is exactly what a map service answered for the address
  assert.equal(placeOf({ kind: "offer", row: pinned }, new Map([[geoKey(pinned.address), [47.02194, 28.75955]]])).how, "street");
  assert.equal(placeOf({ kind: "lead", row: l("1", { address: "Str. Cartușa 45, Durlești", lat: 47.02194, lon: 28.75955 }) }).how, "street");
  // pinned without an address: the town it stands in
  assert.equal(placeOf({ kind: "offer", row: P("b", { lat: 46.9905, lon: 28.86 }) }).town.ro, "Chișinău");
});

test("an address already looked up shows its area, unless the answer came back from another village", () => {
  const row = P("a", { address: "Str. Mihai Eminescu 12, Ungheni" });
  const near = placeOf({ kind: "offer", row }, new Map([[geoKey(row.address), [47.2113, 27.8005]]]));
  assert.deepEqual([near.how, near.at], ["street", [47.2113, 27.8005]]);
  const far = placeOf({ kind: "offer", row }, new Map([[geoKey(row.address), [47.8, 28.9]]]));
  assert.equal(far.how, "town", "a street of the same name 90 km away is not theirs");
  assert.equal(far.town.ro, "Ungheni");
});

test("the town when only the town is known, the district when only that is, and nothing rather than a guess", () => {
  assert.equal(placeOf({ kind: "offer", row: P("a", { title: "Casa Bejan, Ungheni" }) }).how, "town");
  assert.equal(placeOf({ kind: "lead", row: l("1", { address: "Orhei" }) }).town.ro, "Orhei");
  const d = placeOf({ kind: "lead", row: l("1", { district: "ialoveni" }) });
  assert.equal(d.how, "district");
  assert.ok(d.at[0] > 46 && d.at[0] < 48 && d.at[1] > 28 && d.at[1] < 30, "latitude first");
  assert.equal(placeOf({ kind: "lead", row: l("1", { estimate: { lat: 47.0105, lon: 28.8638 } }) }).how, "estimate");
  assert.equal(placeOf({ kind: "offer", row: P("a") }), null);
  assert.equal(placeOf({ kind: "lead", row: l("1", { address: "Hîrtop" }) }), null, "eight villages of that name");
  assert.equal(placeOf({ kind: "offer", row: P("a", { market: "RO", address: "Str. Unirii 5, Iași" }) }), null, "Romania's towns are not in the list");
  assert.equal(placeOf({ kind: "offer", row: P("a", { lat: 0, lon: 0 }) }), null);
});

test("the circle is as large as what is known: none for the house, a street, a quarter, the town, the district", () => {
  const of = (c, looked) => areaOf(placeOf(c, looked));
  const row = P("a", { address: "Str. Mihai Eminescu 12, Ungheni" });
  const house = of({ kind: "offer", row: { ...row, lat: 47.2113, lon: 27.8005 } });
  const street = of({ kind: "offer", row }, new Map([[geoKey(row.address), [47.2113, 27.8005]]]));
  const quarter = of({ kind: "lead", row: l("1", { estimate: { lat: 47.0105, lon: 28.8638 } }) });
  const town = of({ kind: "offer", row }), city = of({ kind: "offer", row: P("b", { title: "Casa Rusu, Chișinău" }) });
  const district = of({ kind: "lead", row: l("1", { district: "ialoveni" }) });
  assert.equal(house, 0);
  assert.ok(street > 50 && street < quarter && quarter < town && town < city && city < district, [street, quarter, town, city, district].join(" < "));
  assert.equal(areaOf(null), 0);
});

test("an address is looked up only when it names a street, and always together with its town", () => {
  assert.equal(lookupText({ address: "Str. Alba Iulia 75, Chișinău" }), "Str. Alba Iulia 75, Chișinău");
  assert.equal(lookupText({ address: "Str. Mihai Eminescu 12", title: "Casa Bejan, Ungheni" }), "Str. Mihai Eminescu 12, Ungheni");
  assert.equal(lookupText({ address: "mun. Chișinău str. Alba Iulia 75" }), "mun. Chișinău str. Alba Iulia 75, Chișinău");
  assert.equal(lookupText({ address: "Orhei" }), "");
  assert.equal(lookupText({ address: "Chișinău, MD-2004" }), "", "a postal code is no street");
  assert.equal(lookupText({ address: "Str. Mihai Eminescu 12" }), "", "no town to check the answer against");
  assert.equal(lookupText({ address: "Str. Unirii 5, Iași", market: "RO" }), "Str. Unirii 5, Iași");
  assert.equal(lookupText({ address: "" }), "");
  assert.equal(lookupText(), "");
});
