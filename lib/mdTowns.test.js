// the town an address names, from the list kept in the app: spelling, shared names, nothing guessed
import { test } from "node:test";
import assert from "node:assert/strict";
import { hubOf, fold, townOf, townName, mapTowns } from "./mdTowns.js";

const name = (address, o = {}) => { const t = townOf({ address, ...o }); return t ? `${t.ro}/${t.raion}` : null; };

test("the town after the street, in any spelling", () => {
  assert.equal(name("Str. Alba Iulia 75, Chișinău"), "Chișinău/chisinau");
  assert.equal(name("str. alba iulia 75, chisinau"), "Chișinău/chisinau");
  assert.equal(name("bd. Ștefan cel Mare și Sfânt 162, Chișinău MD-2004, Republica Moldova"), "Chișinău/chisinau");
  assert.equal(name("Str. Mihai Eminescu 8, Hâncești"), "Hîncești/hincesti");
  assert.equal(name("Str. Mihai Eminescu 8, Hancesti"), "Hîncești/hincesti");
  assert.equal(name("mun. Chişinău, str. Independenței 4"), "Chișinău/chisinau");
  assert.equal(name("ул. Пушкина 10, Кишинев"), "Chișinău/chisinau");
  assert.equal(name("г. Бельцы, ул. Пушкина 10"), "Bălți/balti");
  assert.equal(name("ул. Национальная 3, Унгень"), "Ungheni/ungheni");
  assert.equal(name("str. Alba Iulia 75 Chișinău"), "Chișinău/chisinau");
  assert.equal(name("Vadul lui Vodă"), "Vadul lui Vodă/chisinau");
  // no comma, brackets, the country at the end
  assert.equal(name("mun. Chișinău str. Alba Iulia 75"), "Chișinău/chisinau");
  assert.equal(name("or. Durlești str. Cartușa 45"), "Durlești/chisinau");
  assert.equal(name("str. Alba Iulia 75 Chisinau Moldova"), "Chișinău/chisinau");
  assert.equal(name("Orhei Moldova"), "Orhei/orhei");
  assert.equal(name("Chișinău (Botanica), str. Independenței 4"), "Botanica/chisinau");
});

test("the smaller place wins when a larger one near it is named too", () => {
  assert.equal(name("Str. Cartușa 45, Durlești, Chișinău"), "Durlești/chisinau");
  assert.equal(name("Chișinău, Durlești, str. Cartușa 45"), "Durlești/chisinau");
  // a district of the city, not the town of that name 110 km away
  assert.equal(name("str. Alecu Russo 1, sectorul Rîșcani, Chișinău"), "Rîșcani/chisinau");
  assert.equal(name("Str. Independenței 1, Rîșcani"), "Rîșcani/riscani");
});

test("a name shared by several villages needs the rest of the address", () => {
  assert.equal(name("s. Costești, Ialoveni"), "Costești/ialoveni");
  assert.equal(name("Costești, r-nul Hîncești"), "Costești/hincesti");
  assert.equal(name("с. Костешты, Яловенский район"), null, "an adjective is no district name: nothing is guessed");
  assert.equal(name("Florești, Anenii Noi"), "Florești/anenii-noi");
  assert.equal(name("Florești"), "Florești/floresti", "a district's main town is what people mean");
  assert.equal(name("Hîrtop"), null, "eight villages");
  assert.equal(name("Str. Ștefan cel Mare 3, Costești"), null, "a town in the north and a village of ten thousand near Chișinău");
  assert.equal(name("Str. Ștefan cel Mare 3, Costești", { district: "Ialoveni" }), "Costești/ialoveni", "the district the contact chose");
  assert.equal(name("Str. Costiujeni 14, Codru"), "Codru/chisinau");
});

test("the title when the address names no town, never the client's name", () => {
  assert.equal(name("", { title: "Casa Bejan, Ungheni" }), "Ungheni/ungheni");
  assert.equal(name("Str. Mihai Eminescu 12", { title: "Casa Bejan, Ungheni" }), "Ungheni/ungheni");
  assert.equal(name("", { title: "Soroca" }), null);
  assert.equal(name("", { title: "Casa Orhei" }), null);
  assert.equal(name("", {}), null);
  assert.equal(townOf(), null);
});

test("a street is not a town", () => {
  assert.equal(name("Strada Orhei 5"), null);
  assert.equal(name("Str. Orhei"), null);
  assert.equal(name("Calea Ieșilor 10"), null);
  assert.equal(name("Str. Unirii 5, Iași"), null, "Romania's towns are not in the list");
});

test("names for the map: the cities first, in the reader's language", () => {
  const all = mapTowns();
  assert.equal(all.length, 68);
  assert.deepEqual(all.filter((t) => t.big).map((t) => t.ro).sort(), ["Bălți", "Chișinău"]);
  assert.ok(all.slice(0, 14).every((t) => t.rank === 0));
  assert.equal(townName(townOf({ address: "Orhei" }), "ru"), "Оргеев");
  assert.equal(townName(townOf({ address: "Orhei" }), "en"), "Orhei");
  assert.ok(all.every((t) => t.lat > 45.4 && t.lat < 48.6 && t.lon > 26.5 && t.lon < 30.2));
});

test("several places at once are called by the main town of their district", () => {
  const hub = (address) => hubOf(townOf({ address }))?.ro ?? null;
  assert.equal(hub("Str. Cartușa 45, Durlești, Chișinău"), "Chișinău");
  assert.equal(hub("Codru"), "Chișinău");
  assert.equal(hub("Orhei"), "Orhei");
  assert.equal(hub("Florești, Anenii Noi"), "Anenii Noi");
  assert.equal(hubOf(null), null);
  // every name on the map knows its district: the client map ranks its towns by it
  assert.ok(mapTowns().every((t) => t.raion));
});

test("one spelling for every way a name is typed", () => {
  assert.equal(fold("Hâncești"), fold("HÎNCEŞTI"));
  assert.equal(fold("Кишинёв"), fold("кишинев"));
  assert.equal(fold("Str.  Ștefan-cel Mare"), "str stefan cel mare");
});
