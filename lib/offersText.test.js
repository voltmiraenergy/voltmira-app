import test from "node:test";
import assert from "node:assert/strict";
import { OFFERS_TEXT, oft, storyWords } from "./offersText.js";
import { ME, storyOf } from "./offers.js";
import { lct } from "./contactText.js";

const names = (s) => [...new Set([...s.matchAll(/\{(\w+)/g)].map((m) => m[1]))].sort().join();

test("every line has three languages, the same gaps and bold parts, and none of the marks the brand leaves out", () => {
  for (const [k, e] of Object.entries(OFFERS_TEXT)) {
    assert.equal(e.length, 3, k);
    for (const s of e) {
      assert.ok(s.trim(), k);
      assert.equal(names(s), names(e[0]), k);
      assert.equal(s.split("**").length % 2, 1, k);
      assert.equal(s.split("**").length, e[0].split("**").length, k);
      // only the messages greet the client with an exclamation mark, as a letter does
      assert.doesNotMatch(s, /[\u2014\u2013\u00B7\u2713\u2714]/, k);
      if (!/^hello/.test(k)) assert.doesNotMatch(s, /!/, k);
    }
  }
});

test("counts take the form their language asks for, and a number stays with its word", () => {
  assert.equal(oft("count", "ro", { n: 1 }), "o ofertă");
  assert.equal(oft("count", "ro", { n: 7 }), "7\u00a0oferte");
  assert.equal(oft("count", "ro", { n: 24 }), "24\u00a0de oferte");
  assert.equal(oft("count", "ru", { n: 3 }), "3\u00a0оферты");
  assert.equal(oft("li_read", "ro", { n: 4, when: "ieri" }), "**Deschisă de 4\u00a0ori**, ultima oară ieri");
  assert.equal(oft("li_unread_over", "ro", { dur: lct("dur_day", "ro", { n: 35 }) }), "**Nedeschisă** de 35\u00a0de zile, a expirat");
  assert.equal(oft("say_quiet", "ro", { who: "Maria Ciobanu", n: 1, dur: lct("dur_day", "ro", { n: 20 }) }), "Maria Ciobanu a deschis oferta o dată, apoi **liniște de 20\u00a0de zile**.");
  assert.equal(oft("sum_wait", "ro", { n: 1 }), "O ofertă te așteaptă.");
  assert.equal(oft("sum_n", "ru", { n: 5 }), "За последние два дня ваши оферты открывали 5\u00a0клиентов.");
  assert.equal(oft("h_open", "ro", { n: 1 }), "A deschis oferta");
  assert.equal(oft("h_open", "ro", { n: 3 }), "A deschis oferta de 3\u00a0ori");
  assert.equal(oft("h_open", "en", { n: 2 }), "Opened the offer 2\u00a0times");
});

test("no line is about a man or a woman", () => {
  for (const [k, e] of Object.entries(OFFERS_TEXT)) {
    assert.doesNotMatch(e[0], /\b(sunată|contactat|interesat|el\/ea)\b/i, k);
    // Russian verbs in the past would: "{who} открыл" is one kind of person, "{who}: оферту открыли" anyone
    assert.doesNotMatch(e[2], /\{(who|a)\} (открыл|подписал|прочитал|отправил|обновил)/, k);
  }
});

test("the story: what the reader did is said to them, a colleague goes by name, and a reason is a word", () => {
  const at = (d, key, more = {}) => ({ at: d + "T10:00:00Z", key, ...more });
  const rows = storyOf([at("2025-12-30", "made"), at("2026-12-16", "sent", { by: ME, v: "WhatsApp" }), at("2026-12-17", "sent", { by: "Elena Vasilache" }), at("2026-12-18", "renew"),
    at("2026-12-26", "decline", { v: "price" }), at("2026-12-27", "open"), at("2026-12-27", "open"), at("2026-12-28", "open")]);
  const say = (lang) => storyWords(rows, { todayKey: "2026-12-28", lang }).map((x) => `${x.when}: ${x.text}`);
  assert.deepEqual(say("ro"), ["azi: A deschis oferta", "ieri: A deschis oferta de 2\u00a0ori", "alaltăieri: A refuzat oferta: prețul", "18 dec.: Oferta a fost actualizată",
    "17 dec.: Elena Vasilache a trimis oferta", "16 dec.: Ai trimis oferta pe WhatsApp", "30 dec. 2025: Oferta a fost începută"]);
  assert.deepEqual(say("en").slice(0, 3), ["today: Opened the offer", "yesterday: Opened the offer 2\u00a0times", "2 days ago: Declined the offer: the price"]);
  assert.equal(say("en")[5], "16 Dec: You sent the offer by WhatsApp");
  assert.equal(say("ru")[4], "17 дек.: Elena Vasilache: оферта отправлена");
  // a reason nobody knows is still a reason
  assert.equal(storyWords(storyOf([at("2026-12-28", "decline", { v: "??" })]), { todayKey: "2026-12-28", lang: "ro" })[0].text, "A refuzat oferta: alt motiv");
});

test("a message to the client is formal, and ends in the link alone", () => {
  for (const k of ["msg_send", "msg_back"]) {
    for (const lang of ["ro", "en", "ru"]) {
      const s = oft(k, lang, { hello: oft("hello", lang, { client: "Ion Popescu" }), company: "Solar SRL", url: "https://voltmira.com/p/abc" });
      assert.match(s, / https:\/\/voltmira\.com\/p\/abc$/, `${k} ${lang}`);
      assert.match(s, /Ion Popescu/);
    }
    assert.doesNotMatch(OFFERS_TEXT[k][0], /\b(îți|tău|ta|ai)\b/i, k);
  }
  assert.equal(oft("hello_0", "ro"), "Bună ziua!");
});
