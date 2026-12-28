// The dashboard's words (lib/dashText.js): three languages, the same things filled in, whole sentences for every number.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DASH_TEXT, dt as tied, keepNumbers, listOf } from "./dashText.js";

// the words with plain spaces, as they are read
const dt = (...a) => tied(...a).replace(/\u00a0/g, " ");

const names = (s) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort();

test("every line is said in Romanian, English and Russian, with the same things filled in", () => {
  for (const [k, e] of Object.entries(DASH_TEXT)) {
    assert.equal(e.length, 3, k);
    for (const s of e) assert.ok(typeof s === "string" && s.trim() === s && s, k);
    assert.deepEqual(names(e[1]), names(e[0]), k + " en");
    assert.deepEqual(names(e[2]), names(e[0]), k + " ru");
  }
});

test("house rules: no long dash, middle dot, tick or arrow; bold marks come in pairs", () => {
  for (const [k, e] of Object.entries(DASH_TEXT)) for (const s of e) {
    assert.doesNotMatch(s, /[\u2014\u2013\u00B7\u2022\u2713\u2714\u2192]/, k);
    // a plural choice carries its own pairs
    assert.equal((s.match(/\*\*/g) || []).length % 2, 0, k);
  }
});

test("numbers read as people say them", () => {
  assert.equal(dt("mv_hot", "ro", { n: 4, when: "ieri" }), "Deschisă de **4 ori**, ultima oară **ieri**. Se decide acum: sună azi.");
  assert.equal(dt("mv_hot", "ro", { n: 1, when: "ieri" }), "Deschisă o dată, ultima oară **ieri**. Se decide acum: sună azi.");
  assert.equal(dt("mv_hot", "ro", { n: 24, when: "ieri" }).slice(0, 23), "Deschisă de **24 de ori");
  assert.equal(dt("mv_hot", "ru", { n: 3, when: "вчера" }).slice(0, 18), "Открыто **3 раза**");
  assert.equal(dt("mv_quiet", "en", { n: 2, dur: "9 days" }), "Opened 2 times, then **silent for 9 days**.");
  assert.equal(dt("sum_money", "ro", { n: 1 }), "o factură de încasat");
  assert.equal(dt("sum_money", "ro", { n: 21 }), "21 de facturi de încasat");
  assert.equal(dt("f_out_u", "ro", { n: 3, m: 1 }), "3 oferte, 1 nedeschisă");
  assert.equal(dt("f_win_s", "ro", { w: 3, l: 1 }), "3 semnate, 1 pierdută");
  assert.equal(dt("f_out_s", "ro", { n: 1 }), "1 ofertă la client");
  assert.equal(dt("mp_n", "ro", { n: 1 }), "1 client");
  assert.equal(dt("mp_n", "ro", { n: 21 }), "21 de clienți");
  assert.equal(dt("wk_n", "ru", { day: "вторник", n: 2 }), "вторник: 2 дела");
  // nothing is left unfilled and no word is empty, for any count in any language
  for (const lang of ["ro", "en", "ru"]) for (const n of [0, 1, 2, 5, 11, 20, 21, 22, 25, 101]) {
    for (const k of Object.keys(DASH_TEXT)) {
      const v = Object.fromEntries(names(DASH_TEXT[k][0]).map((x) => [x, ["n", "m", "w", "l", "p"].includes(x) ? n : "x"]));
      const s = dt(k, lang, v);
      assert.doesNotMatch(s, /[{}|#]|undefined|null| {2}/, `${k} ${lang} ${n}: ${s}`);
    }
  }
});

test("a number stays on the line of its word", () => {
  assert.equal(tied("f_out_u", "ro", { n: 3, m: 1 }), "3\u00a0oferte, 1\u00a0nedeschisă");
  assert.equal(tied("mv_quiet", "ru", { n: 2, dur: "9 дней" }), "Открыто 2\u00a0раза, потом **тишина 9\u00a0дней**.");
  assert.equal(keepNumbers("31.780 lei, 14:00 azi, 97%"), "31.780\u00a0lei, 14:00\u00a0azi, 97%");
  assert.equal(tied("f_owed_l", "ru", { n: 2, m: 1 }), "2\u00a0счёта выставлено, просрочено:\u00a01");
});

test("a summary is one sentence with the parts joined as people join them", () => {
  const parts = [dt("sum_money", "ro", { n: 1 }), dt("sum_talk", "ro", { n: 3 }), dt("sum_jobs", "ro", { n: 2 })];
  assert.equal(dt("sum", "ro", { list: listOf(parts, "ro") }), "Te așteaptă o factură de încasat, 3 clienți de contactat și 2 lucrări de dus mai departe.");
  assert.equal(listOf(["a", "b"], "ru"), "a и b");
  assert.equal(listOf(["a", "b", "c"], "en"), "a, b and c");
});
