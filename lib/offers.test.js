import test from "node:test";
import assert from "node:assert/strict";
import { VIEWS, answered, inView, offerKind, orderOffers, storyOf, validity } from "./offers.js";
import { buildMoves } from "./dashboardMoves.js";
import { mdDayKey } from "./tz.js";

const NOW = Date.parse("2026-12-28T06:00:00Z"), TODAY = "2026-12-28";
const ago = (days) => new Date(NOW - days * 864e5).toISOString();
const f = { tr: (k) => k, when: String, dur: String, day: mdDayKey, visit: String, date: String, channel: () => "", via: () => "" };
const P = (id, more = {}) => ({ id, title: "Casa " + id, status: "sent", updated_at: ago(1), created_at: ago(40), kw: 6, market: "MD", ...more });
/** The page's own way in: the to-do rows of the open offers, then the order. */
function order(projects, stats = {}, lastEvent = {}, said = {}) {
  const S = new Map(Object.entries(stats));
  const moves = buildMoves({ projects: projects.filter((p) => ["draft", "sent"].includes(p.status)), stats: S, lastEvent: new Map(Object.entries(lastEvent)), now: NOW, todayKey: TODAY, f });
  return orderOffers(projects, moves, { stats: S, todayKey: TODAY, said: new Map(Object.entries(said)) });
}
const kinds = (rows) => rows.map((x) => `${x.p.id}:${x.kind}${x.now ? "!" : ""}`);

test("those who wait come first, in the dashboard's order; then the rest, the signed and the lost", () => {
  const rows = order([
    P("lost-old", { status: "lost", updated_at: ago(60) }), P("lost-new", { status: "lost", updated_at: ago(2) }),
    P("won-old", { status: "won", won_at: ago(90) }), P("won-new", { status: "won" }),
    P("fresh"), P("wait"), P("quiet"), P("unread"), P("hot"), P("live"), P("call", { next_follow_up: TODAY }),
    P("later", { next_follow_up: "2027-01-04" }), P("draft", { status: "draft", updated_at: ago(0) }), P("left", { status: "draft", updated_at: ago(9) }),
  ], {
    "won-old": { acceptedAt: ago(90) }, "won-new": { acceptedAt: ago(4) },
    fresh: { opens: 0, sentAt: ago(1) }, wait: { opens: 2, lastOpen: ago(5), sentAt: ago(9) }, quiet: { opens: 1, lastOpen: ago(15), sentAt: ago(18) },
    unread: { opens: 0, sentAt: ago(35) }, hot: { opens: 4, lastOpen: ago(1), sentAt: ago(12) }, live: { opens: 1, lastOpen: ago(0), sentAt: ago(2) },
    call: { opens: 2, lastOpen: ago(6), sentAt: ago(9) }, later: { opens: 4, lastOpen: ago(1), sentAt: ago(12) },
  }, { live: new Date(NOW - 3e4).toISOString() });
  assert.deepEqual(kinds(rows), ["live:live!", "hot:hot!", "call:call!", "unread:unread!", "quiet:quiet!", "left:draft!",
    "draft:draft", "later:again", "wait:wait", "fresh:fresh", "won-new:won", "won-old:won", "lost-new:lost", "lost-old:lost"]);
});

test("a day set on the offer holds it back, whatever the client did before; on the day it is first again", () => {
  const st = { a: { opens: 4, lastOpen: ago(1), sentAt: ago(12) } };
  assert.deepEqual(kinds(order([P("a", { next_follow_up: "2026-12-29" })], st)), ["a:again"]);
  assert.deepEqual(kinds(order([P("a", { next_follow_up: TODAY })], { a: { opens: 4, lastOpen: ago(5), sentAt: ago(12) } })), ["a:call!"]);
  assert.deepEqual(kinds(order([P("a", { status: "draft", updated_at: ago(9), next_follow_up: "2026-12-29" })])), ["a:again"]);
});

test("a signed or a lost offer never waits here, and an unknown status is a draft", () => {
  assert.deepEqual(offerKind(P("a", { status: "won", next_follow_up: TODAY }), {}, null, TODAY), { kind: "won", now: false });
  assert.deepEqual(offerKind(P("a", { status: "lost" }), { opens: 9 }, null, TODAY), { kind: "lost", now: false });
  assert.deepEqual(offerKind(P("a", { status: null }), null, null, TODAY), { kind: "draft", now: false });
  // another of the dashboard's rows still puts it among those who wait, under its own name
  assert.deepEqual(offerKind(P("a"), { opens: 2 }, { kind: "gap" }, TODAY), { kind: "wait", now: true });
});

test("a client who answered on the offer's page comes before the rest, until the installer sets a day", () => {
  const st = { a: { opens: 4, lastOpen: ago(1), sentAt: ago(12) }, b: { opens: 2, lastOpen: ago(5), sentAt: ago(9) }, c: { opens: 2, lastOpen: ago(5), sentAt: ago(9) }, d: { opens: 1, lastOpen: ago(0), sentAt: ago(2) } };
  const rows = [P("a"), P("b"), P("c"), P("d")];
  assert.deepEqual(kinds(order(rows, st, { d: new Date(NOW - 3e4).toISOString() }, { b: "no", c: "asked", d: "asked" })), ["d:live!", "c:asked!", "b:no!", "a:hot!"]);
  assert.deepEqual(kinds(order([P("a", { next_follow_up: "2027-01-04" })], st, {}, { a: "asked" })), ["a:again"]);
  assert.deepEqual(kinds(order([P("a", { next_follow_up: TODAY })], { a: st.b }, {}, { a: "asked" })), ["a:call!"]);
});

test("the answer that counts is the last one, after the offer was sent", () => {
  const sent = { sentAt: ago(9) }, at = (d) => ({ created_at: ago(d) });
  assert.equal(answered(P("a"), sent), null);
  assert.equal(answered(P("a"), sent, { decline: at(2) }), "no");
  assert.equal(answered(P("a"), sent, { request: at(3) }), "asked");
  assert.equal(answered(P("a"), sent, { decline: at(2), request: at(3) }), "no");
  assert.equal(answered(P("a"), sent, { decline: at(3), request: at(2) }), "asked");
  // a new version went out after the no
  assert.equal(answered(P("a"), sent, { decline: at(10) }), null);
  for (const status of ["draft", "won", "lost"]) assert.equal(answered(P("a", { status }), sent, { decline: at(2), request: at(3) }), null, status);
});

test("an offer is valid to the same moment as on the client's page", () => {
  assert.equal(validity(null, 30, NOW), null);
  assert.deepEqual(validity(ago(30), 30, NOW), { until: new Date(NOW).toISOString(), over: false });
  assert.equal(validity(new Date(NOW - 30 * 864e5 - 1).toISOString(), 30, NOW).over, true);
  assert.equal(validity(ago(20), 14, NOW).over, true);
  assert.equal(validity(ago(20), undefined, NOW).over, false);
});

test("the links of the older page still find the same offers", () => {
  const is = (view, p, st = null, more = {}) => inView(view, { p, st, over: false, ...more }, TODAY);
  assert.equal(is("hot", P("a"), { opens: 3 }), true);
  assert.equal(is("hot", P("a", { status: "won" }), { opens: 3 }), false);
  assert.equal(is("unopened", P("a"), { opens: 0, sentAt: ago(1) }), true);
  assert.equal(is("unopened", P("a"), null), false);
  assert.equal(is("stale", P("a"), {}, { over: true }), true);
  assert.equal(is("followup", P("a", { status: "draft", next_follow_up: "2026-12-20" })), true);
  assert.equal(is("followup", P("a", { next_follow_up: "2026-12-29" })), false);
  assert.equal(is("stuck", P("a"), null, { w: { stuck: true } }), true);
  assert.equal(is("unbilled", P("a", { status: "won" }), null, { w: { money: "unbilled" } }), true);
  assert.equal(is("unconnected", P("a", { status: "won" }), null, { w: { money: "unbilled" } }), false);
  assert.equal(is("ready", P("a", { status: "won" }), null, { w: { packable: true } }), true);
  for (const v of VIEWS) assert.equal(is(v, P("a", { status: "lost" })), false, v);
});

test("the story: the same thing on one day is one line, newest first, and its beginning is never cut", () => {
  const E = (at, key, more = {}) => ({ at: at + "T09:00:00Z", key, ...more });
  const s = storyOf([E("2026-12-08", "made"), E("2026-12-16", "sent", { by: "Elena" }), E("2026-12-27", "open"), E("2026-12-27", "open"), E("2026-12-20", "open"), { at: null, key: "open" }]);
  assert.deepEqual(s.map((x) => [x.day, x.key, x.n]), [["2026-12-27", "open", 2], ["2026-12-20", "open", 1], ["2026-12-16", "sent", 1], ["2026-12-08", "made", 1]]);
  // two people doing the same thing on one day stay two lines
  assert.equal(storyOf([E("2026-12-16", "sent", { by: "Elena" }), E("2026-12-16", "sent", { by: "Radu" })]).length, 2);
  const long = storyOf([E("2026-11-01", "made"), E("2026-11-02", "sent"), ...Array.from({ length: 20 }, (_, i) => E(`2026-12-${String(i + 1).padStart(2, "0")}`, "open"))]);
  assert.equal(long.length, 8);
  assert.deepEqual([long[0].day, ...long.slice(-2).map((x) => x.key)], ["2026-12-20", "sent", "made"]);
  // started and sent in the same minute: the start is at the bottom
  assert.deepEqual(storyOf([E("2026-12-16", "made"), E("2026-12-16", "sent")]).map((x) => x.key), ["sent", "made"]);
});
