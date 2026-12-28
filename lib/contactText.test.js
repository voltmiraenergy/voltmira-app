import test from "node:test";
import assert from "node:assert/strict";
import { CONTACT_TEXT, dayWhen, lct, visitWhen } from "./contactText.js";

const names = (s) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort().join();

test("every line has three languages, the same gaps and bold parts, and none of the marks the brand leaves out", () => {
  for (const [k, e] of Object.entries(CONTACT_TEXT)) {
    assert.equal(e.length, 3, k);
    for (const s of e) {
      assert.ok(s.trim(), k);
      assert.equal(names(s), names(e[0]), k);
      assert.equal(s.split("**").length % 2, 1, k);
      assert.doesNotMatch(s, /[\u2014\u2013\u00B7\u2713\u2714!]/, k);
    }
  }
});

test("counts take the form their language asks for, and a number stays with its word", () => {
  assert.equal(lct("wait_day", "ro", { n: 1 }), "1\u00a0zi");
  assert.equal(lct("wait_day", "ro", { n: 12 }), "12\u00a0zile");
  assert.equal(lct("wait_day", "ro", { n: 20 }), "20\u00a0de zile");
  assert.equal(lct("wait_day", "ru", { n: 21 }), "21\u00a0день");
  assert.equal(lct("wait_hour", "ru", { n: 3 }), "3\u00a0часа");
  assert.equal(lct("sum_many", "ro", { n: 3, dur: lct("dur_day", "ro", { n: 12 }) }), "3\u00a0contacte noi așteaptă răspuns, cel mai vechi de 12\u00a0zile.");
  assert.equal(lct("sum_one", "ro", { dur: lct("dur_day", "ro", { n: 1 }) }), "Un contact nou așteaptă răspuns de o zi.");
});

test("no line is about a man or a woman, and none names what the reader never sees", () => {
  for (const [k, e] of Object.entries(CONTACT_TEXT)) {
    assert.doesNotMatch(e[0], /\b(contactată|interesată|sunată|fiecare din ei|el\/ea)\b/i, k);
    assert.doesNotMatch(e[2], /(написал|заполнил|пришёл|звонил)(а)?\b\s+\*\*/, k);
  }
});

test("a visit and a day read as a person would say them", () => {
  const T = "2026-12-28", v = (iso, l = "ro") => visitWhen(iso, T, l);
  assert.equal(v("2026-12-28T07:00:00Z"), "azi, la 09:00");
  assert.equal(v("2026-12-29T08:00:00Z"), "mâine, la 10:00");
  assert.equal(v("2026-12-26T09:00:00Z"), "sâmbătă, la 11:00");
  assert.equal(v("2027-01-11T08:00:00Z"), "luni, 11\u00a0ianuarie, la 10:00");
  assert.equal(v("2026-12-30T08:00:00Z", "ru"), "среда, 10:00");
  assert.equal(dayWhen("2027-01-04", T, "ro"), "luni, 4 ianuarie");
  assert.equal(dayWhen("2027-01-04", T, "ru"), "4 января");
  assert.equal(dayWhen("2026-12-29", T, "en"), "tomorrow");
});
