// lib/gridLetter.js: the letter a developer sends the grid operator before the
// application for a connection approval: how much power can this point take,
// what stands in the way, what it would cost and how long. Filled from the
// plant itself (lib/plantFinance.js, lib/gridNear.js) and, when it is on, from
// the operator's own lists (lib/gridQueue.js queueAt). In Romanian for the
// operator, or in English for a partner to read.
//
// The client signs and sends it; nothing is sent from here. What the plant does
// not say is left between [brackets], never guessed, and listed in `missing`.
// It asks; it is not the application, and says so. Pure; no I/O.
import { chosenPoint, optionRoute } from "./gridNear.js";
import { plantMwCf } from "./gridOptions.js";
import { plantExport } from "./plantFinance.js";

export const LETTER_LANGS = ["ro", "en"];
export const LETTER_OPERATORS = ["Î.S. Moldelectrica", "Premier Energy Distribution", "RED Nord"];

const T = {
  ro: {
    to: "Către", from: "De la", date: "Data", subject: "Subiect",
    subj: "solicitare de informații privind racordarea la rețea a centralei {name}",
    hello: "Bună ziua,",
    intro: "Pregătim centrala electrică {name}{place} și, înainte de a depune cererea pentru {ar}, vă rugăm să ne spuneți în ce condiții ar putea fi racordată la rețeaua dumneavoastră.",
    ar_md: "avizul de racordare", ar_x: "avizul de racordare",
    place: " din {x}", data: "Datele proiectului",
    d_solar: "Panouri fotovoltaice: {dc} MWp, cu invertoare de {ac} MW", d_wind: "Turbine eoliene: {mw} MW, {n} buc.", d_wind_one: "Turbină eoliană: {mw} MW, 1 buc.",
    d_bess: "Stocare în baterii: {mw} MW, {mwh} MWh", d_out: "Puterea maximă pe care am livra-o în rețea: {mw} MW",
    d_site: "Amplasament: {x}", d_coord: "{lat} N, {lon} E (WGS 84)",
    d_point: "Punctul la care ne gândim: {x}", d_sub: "stația {name}, {kv} kV", d_line: "linia {name}, {kv} kV", d_near: "din apropiere de {x}", d_far: ", la circa {km} km de amplasament",
    ask: "Vă rugăm să ne răspundeți la următoarele întrebări:",
    q1: "Ce putere se poate livra astăzi în rețea în acest punct, fără lucrări de întărire?",
    q2: "Dacă {mw} MW nu încap, ce linii sau transformatoare s-ar supraîncărca și ce putere ar fi posibilă?",
    q3: "Ce lucrări ar fi necesare pentru toată puterea, cu un cost și un termen orientative?",
    q4: "Există în apropiere alt punct sau alt nivel de tensiune cu mai multă capacitate liberă?",
    q5: "Ne-am putea racorda mai devreme cu o putere limitată sau în condiții flexibile, și care ar fi acestea?",
    q6: "Cum se ia în calcul bateria: ce putere am putea lua din rețea pentru încărcare și în ce condiții?",
    q7: "Ce documente și ce studii trebuie să însoțească cererea pentru această putere?",
    queue: "În listele publicate de Moldelectrica (registrul din {d1} și lista de așteptare din {d2}) am găsit la această stație {a} și {w}. Vă rugăm să ne spuneți dacă răspunsul ține cont de ele.",
    n_a: "{n} avize de racordare, {mw} MW", n_a_one: "un aviz de racordare, {mw} MW", n_a_0: "niciun aviz de racordare", n_w: "{n} solicitări în așteptare, {mw} MW", n_w_one: "o solicitare în așteptare, {mw} MW", n_w_0: "nicio solicitare în așteptare",
    not: "Aceasta este o solicitare de informații, nu cererea pentru {ar}.",
    thanks: "Vă mulțumim. Dacă aveți nevoie de alte date, vi le trimitem.",
    bye: "Cu respect,", sign: "[numele, funcția și semnătura]", contact: "[adresa, telefonul și e-mailul firmei]",
    b_sender: "[firma care solicită]", b_name: "[numele centralei]", b_site: "[localitatea și coordonatele]", b_power: "[puterea]", b_point: "[punctul de racordare]", b_op: "[operatorul de rețea]",
  },
  en: {
    to: "To", from: "From", date: "Date", subject: "Subject",
    subj: "request for information on connecting the {name} plant to the grid",
    hello: "Hello,",
    intro: "We are preparing the {name} power plant{place} and, before we apply for {ar}, we would like to ask on what terms it could be connected to your network.",
    ar_md: "the connection approval (aviz de racordare)", ar_x: "the connection approval",
    place: " in {x}", data: "The project",
    d_solar: "Solar panels: {dc} MWp, with {ac} MW of inverters", d_wind: "Wind turbines: {mw} MW, {n} units", d_wind_one: "Wind turbine: {mw} MW, 1 unit",
    d_bess: "Battery storage: {mw} MW, {mwh} MWh", d_out: "The most we would send into the grid: {mw} MW",
    d_site: "Site: {x}", d_coord: "{lat} N, {lon} E (WGS 84)",
    d_point: "The point we have in mind: {x}", d_sub: "{name} substation, {kv} kV", d_line: "the {name} line, {kv} kV", d_near: "near {x}", d_far: ", about {km} km from the site",
    ask: "Could you please answer these questions:",
    q1: "How much power can be sent into the grid at this point today, with no reinforcement?",
    q2: "If {mw} MW does not fit, which lines or transformers would be overloaded, and what power would be possible?",
    q3: "What works would the full power need, with an indicative cost and time?",
    q4: "Is there another point nearby, or another voltage, with more free capacity?",
    q5: "Could we connect earlier with limited power or on flexible terms, and what would those be?",
    q6: "How is the battery taken into account: how much power could we draw from the grid to charge it, and on what terms?",
    q7: "Which documents and studies must come with the application for this power?",
    queue: "In the lists Moldelectrica publishes (the register of {d1} and the waiting list of {d2}) we found {a} and {w} at this substation. Please tell us whether your answer takes them into account.",
    n_a: "{n} connection approvals, {mw} MW", n_a_one: "one connection approval, {mw} MW", n_a_0: "no connection approval", n_w: "{n} waiting requests, {mw} MW", n_w_one: "one waiting request, {mw} MW", n_w_0: "no waiting request",
    not: "This is a request for information, not the application for {ar}.",
    thanks: "Thank you. If you need any other details, we will send them.",
    bye: "Yours sincerely,", sign: "[name, position and signature]", contact: "[the company's address, phone and e-mail]",
    b_sender: "[the company that applies]", b_name: "[the plant's name]", b_site: "[the locality and coordinates]", b_power: "[the power]", b_point: "[the connection point]", b_op: "[the grid operator]",
  },
};

const fill = (s, v) => Object.entries(v).reduce((a, [k, x]) => a.split("{" + k + "}").join(String(x)), s);
const LOCALE = { ro: "ro-RO", en: "en-GB" };
const inMd = (p) => p.lat >= 45.4 && p.lat <= 48.55 && p.lon >= 26.55 && p.lon <= 30.25;

/** Who the letter goes to by default: the operator typed on the plant, else who runs Moldova's network at these voltages. */
export const letterOperator = (pl) => String(pl?.operator || "").trim() || (pl?.lat != null && inMd(pl) ? LETTER_OPERATORS[0] : "");

/**
 * The letter's parts.
 * @param {object} a
 * @param {object} a.pl        a normalised plant
 * @param {"ro"|"en"} [a.lang]
 * @param {string} [a.operator]
 * @param {string} [a.company]  who applies when the plant names no borrower
 * @param {object|null} [a.queue]  queueAt(): the projects at the chosen substation
 * @param {string} a.today     YYYY-MM-DD
 * @returns {{ blocks: {kind:"head"|"p"|"h"|"list"|"num", text?:string, items?:string[]}[], missing:string[] }}
 */
export function letterParts({ pl, lang = "ro", operator = "", company = "", queue = null, today }) {
  const t = T[lang] || T.ro;
  const n = (v, d = 2) => Number(v).toLocaleString(LOCALE[lang] || LOCALE.ro, { maximumFractionDigits: d });
  const day = (k) => new Date(`${k}T12:00:00Z`).toLocaleDateString(LOCALE[lang] || LOCALE.ro, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const missing = [];
  const need = (v, id, blank) => { if (v) return v; missing.push(id); return blank; };
  const sender = need(pl.borrower || company, "sender", t.b_sender);
  const name = need(pl.name, "name", t.b_name);
  const hasSite = pl.lat != null && pl.lon != null;
  const isMd = hasSite && inMd(pl);
  const ar = t[isMd ? "ar_md" : "ar_x"];

  const data = [];
  const ac = pl.solar ? plantExport(pl)?.acMw || pl.solar.acMw || 0 : 0;
  if (pl.solar) data.push(fill(t.d_solar, { dc: n(pl.solar.mwp), ac: ac > 0 ? n(ac) : t.b_power }));
  if (pl.solar && !(ac > 0)) missing.push("power");
  if (pl.wind) data.push(fill(pl.wind.turbines === 1 ? t.d_wind_one : t.d_wind, { mw: n(pl.wind.mw), n: pl.wind.turbines }));
  if (pl.bess) data.push(fill(t.d_bess, { mw: n(pl.bess.mw), mwh: n(pl.bess.mwh) }));
  const mw = pl.solar || pl.wind ? plantMwCf(pl).mw : pl.bess?.mw || 0;
  const mwText = mw > 0 ? n(mw) : t.b_power;
  if (!(mw > 0) && !missing.includes("power")) missing.push("power");
  data.push(fill(t.d_out, { mw: mwText }));
  const coord = hasSite ? fill(t.d_coord, { lat: pl.lat.toFixed(5), lon: pl.lon.toFixed(5) }) : "";
  data.push(fill(t.d_site, { x: need([pl.locality, coord].filter(Boolean).join(", "), "site", t.b_site) }));

  // the point the user chose; the nearest one the app falls back to is a guess, so it is not put in their mouth
  const chosen = pl.grid?.choice ? chosenPoint(pl.grid) : null;
  let point = "";
  if (chosen) {
    const nm = chosen.name || (chosen.place ? fill(t.d_near, { x: chosen.place }) : "");
    point = nm ? fill(chosen.kind === "line" ? t.d_line : t.d_sub, { name: nm, kv: chosen.kvAt }) : `${chosen.kvAt} kV, ${chosen.to.lat.toFixed(5)} N, ${chosen.to.lon.toFixed(5)} E`;
    point += fill(t.d_far, { km: n(optionRoute(pl.grid, chosen).km, 1) });
  }
  data.push(fill(t.d_point, { x: need(point, "point", t.b_point) }));

  const questions = [t.q1, fill(t.q2, { mw: mwText }), t.q3, t.q4, t.q5, ...(pl.bess ? [t.q6] : []), t.q7];
  const count = (c, k) => fill(c.n === 0 ? t[`${k}_0`] : c.n === 1 ? t[`${k}_one`] : t[k], { n: c.n, mw: n(c.mw) });
  const blocks = [
    { kind: "head", items: [`${t.to}: ${operator || t.b_op}`, `${t.from}: ${sender}`, t.contact, `${t.date}: ${day(today)}`, `${t.subject}: ${fill(t.subj, { name })}`] },
    { kind: "p", text: t.hello },
    { kind: "p", text: fill(t.intro, { name, place: pl.locality ? fill(t.place, { x: pl.locality }) : "", ar }) },
    { kind: "h", text: t.data }, { kind: "list", items: data },
    { kind: "p", text: t.ask }, { kind: "num", items: questions },
    ...(queue && chosen ? [{ kind: "p", text: fill(t.queue, { d1: day(queue.asOf), d2: day(queue.waitAsOf), a: count(queue.approved, "n_a"), w: count(queue.waiting, "n_w") }) }] : []),
    { kind: "p", text: fill(t.not, { ar }) }, { kind: "p", text: t.thanks },
    { kind: "p", text: t.bye }, { kind: "p", text: [t.sign, sender].join("\n") },
  ];
  missing.push("contact");
  return { blocks, missing };
}

/** The letter as plain text, for the box it is edited in. */
export function letterText(parts) {
  return parts.blocks.map((b) => (b.kind === "head" ? b.items.join("\n") : b.kind === "list" ? b.items.map((x) => `- ${x}`).join("\n")
    : b.kind === "num" ? b.items.map((x, i) => `${i + 1}. ${x}`).join("\n") : b.text)).join("\n\n")
    // a heading sits on its list
    .replace(new RegExp(`(^|\\n\\n)(${T.ro.data}|${T.en.data})\\n\\n`, "g"), "$1$2\n");
}

/** The text in the box, edits included, as the blocks of a Word document (lib/docx.js). */
export function letterBlocks(text) {
  const out = [];
  for (const para of String(text || "").replace(/\r/g, "").split(/\n{2,}/)) {
    let run = [];
    const flush = () => { if (run.length) { out.push({ bullets: run }); run = []; } };
    for (const line of para.split("\n")) {
      const item = line.match(/^- (.+)$/);
      if (item) { run.push(item[1]); continue; }
      flush();
      if (line.trim()) out.push({ p: line.trim() === T.ro.data || line.trim() === T.en.data ? { text: line, bold: true } : line });
    }
    flush();
  }
  return out;
}

/** The download's name: "scrisoare-operator-parc-hibrid.docx". */
export const letterFile = (name, lang = "ro") => `${lang === "en" ? "letter-to-operator" : "scrisoare-operator"}-${slug(name)}.docx`;
export const slug = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[țţ]/gi, "t").replace(/[șş]/gi, "s").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "plant";
