// lib/my/copy.test.js: the words of the workspace. Three languages, the same keys, the same placeholders; the site's design rules; no raw key can reach a
// page because every key the pages ask for is checked to exist, and an unknown key throws.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { COPY, COPY_KEYS, tFor, pick, fill } from "./copy.js";
import { MY_LANGS } from "./lang.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(jsx?|mjs)$/.test(e.name)) out.push(p);
  }
  return out;
}

test("Romanian, English and Russian have exactly the same keys, none empty", () => {
  assert.deepEqual(MY_LANGS, ["ro", "en", "ru"]);
  for (const l of MY_LANGS) {
    assert.deepEqual(Object.keys(COPY[l]), COPY_KEYS, l);
    for (const [k, v] of Object.entries(COPY[l])) assert.ok(typeof v === "string" && v.trim().length > 0, `${l} ${k} is empty`);
  }
  assert.ok(COPY_KEYS.length > 250, "the workspace has its words");
});

test("a text carries the same placeholders in every language", () => {
  for (const k of COPY_KEYS) {
    const want = placeholders(COPY.en[k]);
    for (const l of ["ro", "ru"]) assert.deepEqual(placeholders(COPY[l][k]), want, `${k} in ${l}`);
  }
});

test("a language is not left in English: Romanian and Russian differ from the English except for names, figures and shared terms", () => {
  const SAME = new Set(["title_discover", "login_email_ph", "op_premier", "op_rednord", "dash_meta", "kind_verify"]);
  for (const k of COPY_KEYS) {
    if (SAME.has(k)) continue;
    assert.notEqual(COPY.ro[k], COPY.en[k], `ro ${k} is still English`);
    assert.notEqual(COPY.ru[k], COPY.en[k], `ru ${k} is still English`);
    assert.ok(!/[а-яА-ЯёЁ]/.test(COPY.ro[k]) && !/[ăâîșțĂÂÎȘȚ]/.test(COPY.ru[k]), `${k}: the wrong script`);
  }
  for (const k of COPY_KEYS) assert.ok(/[а-яё]/i.test(COPY.ru[k]) || SAME.has(k) || /^[\d\sA-Za-z|:.,/{}()-]+$/.test(COPY.ru[k]), `ru ${k} has no Cyrillic`);
});

test("the site's design rules hold in every language: no em dash, no middle dot as a separator, no check mark, no status dot", () => {
  const BAD = new RegExp("[" + String.fromCharCode(0x2014, 0x2713, 0x2714, 0x2705, 0x25cf, 0x2022, 0x25cb) + "]");
  const MIDDLE = String.fromCharCode(0x00b7);
  for (const l of MY_LANGS) {
    for (const [k, v] of Object.entries(COPY[l])) {
      assert.ok(!BAD.test(v), `${l} ${k}`);
      // the one middle dot allowed is inside the unit of energy, Russian "кВт·ч", where it is the unit's own spelling
      assert.ok(!v.replaceAll("кВт" + MIDDLE + "ч", "").includes(MIDDLE), `${l} ${k}: a middle dot`);
      assert.ok(!/\b(certified|guaranteed|compliant|approved)\b/i.test(v) || /not an? (energy performance )?certificate|nu este un certificat/i.test(v), `${l} ${k}: a claim the product does not make`);
    }
  }
});

test("nothing in the workspace says certificate, certified, guaranteed or approved: a property profile is the person's own record", () => {
  // A product's warranty is a fact about the person's own equipment, not a promise of ours: Russian "гарантия" (and its forms, "гарантийный")
  // is the only word for it, so it passes; "гарантирован..." (guaranteed) and every other claim are still caught.
  const claims = /(certificat|сертификат|certified|guarantee|garantat|гарант(?!ия|ии|ию|ией|ийн))/i;
  assert.ok(claims.test("результат гарантирован") && !claims.test("Гарантия до") && !claims.test("гарантийный срок"));
  for (const k of COPY_KEYS) {
    for (const l of MY_LANGS) {
      const v = COPY[l][k];
      if (claims.test(v)) assert.ok(/(nu este un certificat|not an energy performance certificate|не является энергетическим сертификатом|not an official certificate|nu este un certificat oficial|не официальный сертификат)/i.test(v), `${l} ${k}: ${v}`);
    }
  }
});

test("the translator fills placeholders, refuses an unknown key, and leaves nothing to chance", () => {
  const t = tFor("en");
  assert.equal(t("login_check_p", { email: "a@example.test" }), "We sent a link to a@example.test. Press it once and your account is open.");
  assert.equal(t("login_check_wait", { s: 42 }), "New link in 42 s");
  assert.equal(tFor("ro")("pager_page", { page: 2, pages: 5 }), "Pagina 2 din 5");
  assert.equal(tFor("ru")("pager_page", { page: 2, pages: 5 }), "Страница 2 из 5");
  assert.throws(() => t("no_such_key"), /unknown copy key/);
  assert.equal(tFor("xx")("nav_home"), "Panou", "an unknown language is Romanian, the primary one");
  assert.equal(fill("a {x} {y}", { x: 1 }), "a 1 {y}", "a placeholder with no value stays visible to the tests");
  assert.equal(fill("{n}", { n: 0 }), "0");
});

test("pick() gives a client component a plain object of the keys it asked for, by name or prefix", () => {
  const c = pick("en", "login_*", "cancel", "err_network");
  assert.ok(c.login_h && c.login_in_btn && c.cancel === "Cancel" && c.err_network);
  assert.ok(!("nav_home" in c) && !("err_generic" in c));
  assert.deepEqual(Object.keys(pick("ro", "nothing_*")), []);
  for (const v of Object.values(c)) assert.equal(typeof v, "string");
});

test("every key the pages and components ask for exists, so no raw key can be shown", () => {
  const keys = new Set(COPY_KEYS);
  const files = [...walk(path.join(ROOT, "app", "my")), path.join(ROOT, "lib", "my", "views.js")];
  const missing = [];
  const prefixes = (p) => COPY_KEYS.some((k) => k.startsWith(p));
  for (const f of files) {
    const src = fs.readFileSync(f, "utf8");
    const rel = path.relative(ROOT, f);
    for (const m of src.matchAll(/\bt\(\s*"([a-z0-9_]+)"\s*[,)]/g)) if (!keys.has(m[1])) missing.push(`${rel}: t("${m[1]}")`);
    for (const m of src.matchAll(/\bt\(\s*"([a-z0-9_]+_)"\s*\+/g)) if (!prefixes(m[1])) missing.push(`${rel}: t("${m[1]}" + ...)`);
    for (const m of src.matchAll(/\bt\(\s*`([a-z0-9_]+_)\$\{/g)) if (!prefixes(m[1])) missing.push(`${rel}: t(\`${m[1]}\${...}\`)`);
    // client components receive the copy as `c` or `copy`
    if (/copy: c\b/.test(src) || /\{ copy: c/.test(src)) {
      for (const m of src.matchAll(/\bc\.([a-z][a-z0-9]*(?:_[a-z0-9]+)+|cancel|save|delete|working|close|open|back|edit|none|yes)\b/g)) if (!keys.has(m[1])) missing.push(`${rel}: c.${m[1]}`);
      for (const m of src.matchAll(/\bc\["([a-z0-9_]+)"\]/g)) if (!keys.has(m[1])) missing.push(`${rel}: c["${m[1]}"]`);
      for (const m of src.matchAll(/\bc\[\s*"([a-z0-9_]+_)"\s*\+/g)) if (!prefixes(m[1])) missing.push(`${rel}: c["${m[1]}" + ...]`);
    }
    for (const m of src.matchAll(/\bpick\(\s*[A-Za-z.]+\s*,([^)]*)\)/g)) {
      for (const a of m[1].matchAll(/"([a-z0-9_]+\*?)"/g)) {
        const ok = a[1].endsWith("*") ? prefixes(a[1].slice(0, -1)) : keys.has(a[1]);
        if (!ok) missing.push(`${rel}: pick(... "${a[1]}")`);
      }
    }
  }
  assert.deepEqual(missing, []);
});
