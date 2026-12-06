import { test } from "node:test";
import assert from "node:assert/strict";
import { redact, unmaskItem, summarize, isValidIban } from "./redact.js";

const masked = (s, opts) => redact(s, opts).text;
const kinds = (s) => Object.keys(summarize(redact(s).items)).sort();

test("IBANs are masked only when their checksum is right", () => {
  assert.equal(isValidIban("MD24 AG00 0225 1000 1310 4168"), true);
  assert.equal(isValidIban("RO49 AAAA 1B31 0075 9384 0000"), true);
  assert.equal(isValidIban("GB82 WEST 1234 5698 7654 32"), true);
  assert.equal(isValidIban("MD24 AG00 0225 1000 1310 4169"), false);
  assert.equal(masked("IBAN: MD24AG000225100013104168 la BC Exemplu"), "IBAN: [iban 1] la BC Exemplu");
  assert.equal(masked("Cont RO49 AAAA 1B31 0075 9384 0000."), "Cont [iban 1].");
  assert.equal(masked("Model SUN2000-6KTL-L1 si JKM550M72HL4V raman"), "Model SUN2000-6KTL-L1 si JKM550M72HL4V raman", "a product code is not an IBAN");
});

test("an IBAN is masked even when the next word could pass for part of it", () => {
  assert.equal(masked("IBAN MD24AG000225100013104168 IDNP 2003600123456"), "IBAN [iban 1] IDNP [id 1]");
  assert.equal(masked("Cont MD24 AG00 0225 1000 1310 4168 MAIB"), "Cont [iban 1] MAIB");
  assert.equal(masked("MD24AG000225100013104168 SRL"), "[iban 1] SRL");
  assert.equal(masked("RO49 AAAA 1B31 0075 9384 0000 BCR"), "[iban 1] BCR");
  assert.equal(masked("MD24AG000225100013104167 IDNP"), "MD24AG000225100013104167 IDNP", "a wrong checksum is still not an IBAN");
});

test("an identifier does not take the number that starts the next line", () => {
  assert.equal(masked("IDNO: 1003600123456\n1 | Panou 550 W | 12"), "IDNO: [id 1]\n1 | Panou 550 W | 12");
  assert.equal(masked("IDNP 2003 6001 23456 la data"), "IDNP [id 1] la data");
});

test("emails are masked wherever they sit", () => {
  assert.equal(masked("scrie la ion.popescu@exemplu.md sau vanzari@firma-solara.ro."), "scrie la [email 1] sau [email 2].");
});

test("phone numbers in the formats used in Moldova, Romania and Russia", () => {
  for (const p of ["+373 69 123 456", "+373 22 123456", "00373 69123456", "069 123 456", "0 69 123 456", "0721 234 567", "0721234567", "+40 721 234 567", "+7 912 345-67-89", "8 (912) 345-67-89", "+380 50 123 45 67"])
    assert.equal(masked(`Contact ${p} luni`), "Contact [phone 1] luni", p);
  assert.equal(masked("Tel: 022 123 456, mobil 069123456"), "Tel: [phone 1], mobil [phone 2]");
});

test("labelled identifiers are masked, their label stays", () => {
  assert.equal(masked("IDNO 1003600012345 / cod fiscal: 1003600123456"), "IDNO [id 1] / cod fiscal: [id 2]");
  assert.equal(masked("CNP 1850101123456, CUI RO 12345678"), "CNP [id 1], CUI [id 2]");
  assert.equal(masked("ИНН 7707083893"), "ИНН [id 1]");
  assert.equal(masked("Contract nr. AB-2026/117 din 2026-03-01"), "Contract nr. [contract 1] din 2026-03-01");
  assert.equal(masked("Cod loc de consum: 1234567890123"), "Cod loc de consum: [contract 1]");
  assert.equal(masked("Договор № 45/2026"), "Договор № [contract 1]");
  assert.equal(masked("Contractul este valabil 12 luni"), "Contractul este valabil 12 luni", "a word after the label that is not an identifier is left");
});

test("addresses after a label, and street words with a number", () => {
  assert.equal(masked("Adresa de instalare: Str. Exemplu 7, ap. 12, Chisinau | alt camp"), "Adresa de instalare: [address 1] | alt camp");
  assert.equal(masked("Адрес установки: ул. Пушкина 10, Кишинёв"), "Адрес установки: [address 1]");
  assert.match(masked("Locuinta pe Strada Stefan cel Mare 1, Chisinau"), /Locuinta pe \[address 1\], Chisinau/);
  assert.equal(masked("bd. Dacia 22/3 apt. 5"), "[address 1]");
  assert.equal(masked("MD-2012 si MD 2001"), "[postal 1] si [postal 2]");
});

test("names after a label, only the capitalised words", () => {
  assert.equal(masked("Client: Popescu Ion a semnat oferta"), "Client: [name 1] a semnat oferta");
  assert.equal(masked("Beneficiar: Ion Popescu"), "Beneficiar: [name 1]");
  assert.equal(masked("Заказчик: Иванов Иван Иванович, тел"), "Заказчик: [name 1], тел");
  assert.equal(masked("Domnul Popescu Ion, Doamna Maria Rusu"), "Domnul [name 1], Doamna [name 2]");
  assert.equal(masked("contact us for details"), "contact us for details", "no capital, not a name");
  assert.equal(masked("Client: nr 123"), "Client: nr 123");
});

test("long digit runs are masked, prices and technical values are not", () => {
  assert.equal(masked("cod 1234567890123 si 9876543210"), "cod [number 1] si [number 2]");
  for (const s of [
    "Total: 28 006 lei", "Pret 1.150,50 lei", "1150.50 EUR", "1 234 567,00 MDL", "550 W x 12 buc", "6 kW, 10.24 kWh", "JKM550M-72HL4-V", "SUN2000-6KTL-L1",
    "2026-03-01", "Garantie 12 ani", "8300 kWh/an", "+/-3%", "0.5 kW", "Oferta nr. 117/2026", "TVA 20%", "5.5 ani", "R7: Panou 550 W | 12 | 1150.5 | 13806",
  ]) assert.equal(masked(s), s, s);
});

test("what was masked can be put back, one piece at a time", () => {
  const r = redact("Client: Popescu Ion, tel. 069 123 456, ion@exemplu.md");
  assert.equal(r.text, "Client: [name 1], tel. [phone 1], [email 1]");
  assert.deepEqual(summarize(r.items), { name: 1, phone: 1, email: 1 });
  const back = unmaskItem(r.text, r.items.find((i) => i.type === "phone"));
  assert.equal(back, "Client: [name 1], tel. 069 123 456, [email 1]");
  assert.equal(r.items.find((i) => i.type === "email").original, "ion@exemplu.md");
});

test("a kind can be switched off", () => {
  assert.equal(masked("ion@exemplu.md", { skip: ["email"] }), "ion@exemplu.md");
});

test("nothing in, nothing out", () => {
  assert.deepEqual(redact(""), { text: "", items: [] });
  assert.deepEqual(redact(null), { text: "", items: [] });
  assert.deepEqual(kinds("no personal data here, 12 panels at 550 W"), []);
});

test("a whole proposal page keeps its figures and loses its person", () => {
  const page = [
    "Beneficiar: Popescu Ion, tel. 069 123 456, ion.popescu@exemplu.md",
    "Adresa de instalare: Str. Exemplu 7, Chisinau",
    "IDNP 2003600123456",
    "R2: Panou fotovoltaic 550 W | 12 | 1150.5 | 13806",
    "R3: Invertor hibrid 6 kW | 1 | 14200 | 14200",
    "Total de plata: 28006 lei (TVA inclus). IBAN MD24AG000225100013104168",
  ].join("\n");
  const out = redact(page).text;
  for (const gone of ["Popescu", "069 123", "exemplu.md", "Str. Exemplu", "2003600123456", "MD24AG"]) assert.equal(out.includes(gone), false, gone);
  for (const kept of ["R2: Panou fotovoltaic 550 W | 12 | 1150.5 | 13806", "R3: Invertor hibrid 6 kW | 1 | 14200 | 14200", "Total de plata: 28006 lei (TVA inclus)"]) assert.equal(out.includes(kept), true, kept);
});
