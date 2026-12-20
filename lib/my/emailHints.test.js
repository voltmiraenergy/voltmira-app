// lib/my/emailHints.test.js: the typo question and the "Open Gmail" button on the My VoltMira sign-in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { suggestEmail, mailAppFor } from "./emailHints.js";

test("one slip away from a common provider is offered back, swapped letters included", () => {
  assert.equal(suggestEmail("ana@gmial.com"), "ana@gmail.com");
  assert.equal(suggestEmail("ana@gmal.com"), "ana@gmail.com");
  assert.equal(suggestEmail("ana@gmail.con"), "ana@gmail.com");
  assert.equal(suggestEmail("ana@gmail.co"), "ana@gmail.com");
  assert.equal(suggestEmail(" Ion.Popescu@Yandx.ru "), "Ion.Popescu@yandex.ru");
  assert.equal(suggestEmail("ion@hotmial.com"), "ion@hotmail.com");
  assert.equal(suggestEmail("ion@outlok.com"), "ion@outlook.com");
});

test("real domains are never corrected: known providers, Moldovan and Romanian domains, short ones, anything two slips away", () => {
  for (const ok of ["ana@gmail.com", "ana@mail.com", "ana@ymail.com", "ana@mail.ru", "ana@yahoo.ro", "ana@mail.md", "ana@mail.ro",
    "ana@voltmira.com", "ana@example.test", "ana@moldtelecom.md", "ana@yahoo.fr", "ana@bk.ru", "ana@outlook.de"]) {
    assert.equal(suggestEmail(ok), null, ok);
  }
  for (const bad of ["", "ana", "@gmial.com", "ana@", null, undefined]) assert.equal(suggestEmail(bad), null, String(bad));
});

test("the web mail of a known provider, nothing for the rest", () => {
  assert.deepEqual(mailAppFor("ana@gmail.com"), { name: "Gmail", url: "https://mail.google.com/mail/" });
  assert.equal(mailAppFor("ana@Mail.RU").name, "Mail.ru");
  assert.equal(mailAppFor("ana@hotmail.com").name, "Outlook");
  assert.equal(mailAppFor("ana@icloud.com").name, "iCloud Mail");
  assert.equal(mailAppFor("ana@yandex.ru").name, "Yandex Mail");
  for (const none of ["ana@mail.md", "ana@example.test", "ana@voltmira.com", "", "ana"]) assert.equal(mailAppFor(none), null, none);
  for (const a of ["a@gmail.com", "a@mail.ru", "a@proton.me", "a@rambler.ru"]) assert.match(mailAppFor(a).url, /^https:\/\//, a);
});
