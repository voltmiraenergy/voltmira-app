// Drawing only. The example jobs Studio has on Monday, 28 December 2026: the same steps, visits, invoices and sums as the demo
// company's. Nothing in it is a real person.
window.SET = {
  at: "/jobs", only: "În desen merg doar Lucrările.",
  ideas: [["lucrari-1.html", "1. By who has to act"], ["lucrari-2.html", "2. The board, tidied"]],
  days: [["", "A normal day"], ["quiet", "Nothing to do"], ["many", "Thirty jobs"], ["new", "A new company"]],
};
window.JOBS = (() => {
  const at = (lat, lon, more = {}) => ({ lat, lon, ...more });
  const STEPS = [["contract", "Contract", "Contract"], ["deposit", "Avans", "Avans"], ["permit", "Dosar de racordare", "Dosar"], ["order", "Echipament", "Echipament"], ["install", "Montaj", "Montaj"], ["grid", "Contor și contract", "Contor"], ["commission", "Predare", "Predare"]];
  const de = (n) => (n > 0 && (n % 100 === 0 || n % 100 > 19) ? " de" : ""), zile = (n) => (n === 1 ? "o zi" : `${n}${de(n)} zile`);
  const lei = (n) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} lei`;
  // the days of the week on show: 0 is today, Monday
  const WEEK = ["luni 28", "marți 29", "miercuri 30", "joi 31", "vineri 1", "sâmbătă 2", "duminică 3"];
  const CREWS = { A: { name: "Echipa A", who: "Vadim, Sergiu" }, B: { name: "Echipa B", who: "Ion, Petru, Radu" } };
  const CHECKS = ["Sosit, clientul întâlnit", "Șine și panouri montate", "Partea DC cablată și verificată", "Partea AC și protecțiile conectate", "Împământare și protecție la trăsnet", "Testat, invertorul produce", "Etichete și avertizări puse", "Șantier curățat, clientului i s-a arătat aplicația"];
  const PAPERS = [["Cererea completată", "făcută de Studio din datele ofertei"], ["Cererea semnată de client", ""], ["Copia buletinului", ""], ["Dovada proprietății", "de la cadastru"], ["Schița amplasării", "făcută de Studio din planul acoperișului"], ["Anexa tehnică", "cu schema monofilară"]];
  // three payments, 50% when signed, 40% when installed, 10% when connected. st: paid, due (issued, in time), late, todo
  const pay = (price, a, b, c) => [["la semnare", 50, a], ["la montaj", 40, b], ["la racordare", 10, c]].map(([w, p, x]) => ({ w, p, sum: Math.round((price * p) / 100), st: "todo", ...(x || {}) }));
  const paid = (on) => ({ st: "paid", on });
  const base = () => [
    { id: "bejan", name: "Casa Bejan", town: "Ungheni", who: "Sergiu Bejan", phone: "+373 60 000 005", addr: "Str. Mihai Eminescu 12, Ungheni", price: 223740, kw: 6, panels: 13, batt: 10, step: "commission", since: 10, op: "Premier Energy", checks: 8, place: at(47.2095685, 27.8017952),
      at: { contract: "20 nov.", deposit: "24 nov.", permit: "3 dec.", order: "8 dec.", install: "12 dec.", grid: "18 dec." }, pays: pay(223740, paid("24 nov."), paid("16 dec."), { st: "late", n: 3, on: "25 dec.", no: "STC-2026-0013", proof: true }) },
    { id: "butuceni", name: "Pensiunea Butuceni", town: "Orhei", who: "Ana Cojocaru", phone: "+373 60 000 012", addr: "Str. Vasile Lupu 41, Orhei", price: 410850, kw: 15, panels: 33, batt: 10, step: "install", since: 6, op: "Premier Energy", checks: 2, place: at(47.3795153, 28.8245367),
      at: { contract: "6 dec.", deposit: "10 dec.", permit: "18 dec.", order: "22 dec." }, pays: pay(410850, paid("10 dec.")) },
    { id: "munteanu", name: "Casa Munteanu", town: "Ialoveni", who: "Vlad Munteanu", phone: "+373 60 000 006", addr: "Str. Mihai Eminescu 8, Ialoveni", price: 103950, kw: 5, panels: 11, step: "permit", since: 14, op: "Premier Energy", ref: "VM-P-261214-47AC", filed: "14 dec.", papers: 6, place: at(46.9502526, 28.7812229),
      at: { contract: "27 oct.", deposit: "3 nov.", order: "15 nov." }, pays: pay(103950, paid("3 nov.")) },
    { id: "damian", name: "Casa Damian", town: "Durlești", who: "Alina Damian", phone: "+373 60 000 013", addr: "Str. Trandafirilor 8, Durlești", price: 124740, kw: 6, panels: 13, step: "deposit", since: 6, op: "Premier Energy", papers: 2, place: at(47.0213136, 28.7740148),
      at: { contract: "22 dec." }, pays: pay(124740, { st: "due", n: 1, on: "29 dec.", no: "STC-2026-0015" }) },
    ...[["andries", "Vila Andrieș", "Codru", "Radu Andrieș", 187110, 9], ["grosu", "Casa Grosu", "Strășeni", "Vasile Grosu", 244530, 7], ["rusu", "Casa Rusu", "Chișinău", "Andrei Rusu", 265320, 8]].map(([id, name, town, who, price, kw]) => ({ id, name, town, who, price, kw, step: "done", at: {}, pays: [] })),
  ];
  const visits = () => [
    { d: 0, from: "08:00", to: "17:00", job: "butuceni", crew: "A", what: "Montaj", note: "Acoperiș din țiglă, schela de la client" },
    { d: 1, from: "08:00", to: "15:00", job: "butuceni", crew: "A", what: "Montaj" },
    { d: 1, from: "10:00", to: "11:30", name: "Vila Popescu", crew: "B", what: "Vizită tehnică" },
    { d: 2, from: "09:00", to: "16:00", job: "damian", crew: "B", what: "Montaj", note: "Invertor în garaj" },
    { d: 3, from: "13:00", to: "15:00", job: "bejan", crew: "A", what: "Verificare după racordare" },
  ];
  const MONTHS = [["iul.", 0], ["aug.", 0], ["sept.", 0], ["oct.", 187110], ["nov.", 163845], ["dec.", 294921]];

  /** Thirty jobs: made-up names, spread over the steps the way a busy firm's would be. */
  function many() {
    let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647), pick = (a) => a[Math.floor(rnd() * a.length)], out = base().slice(0, 4);
    const N = ["Rotari", "Moraru", "Cazacu", "Ursu", "Gîscă", "Plămădeală", "Țurcanu", "Lungu", "Botnaru", "Cojocari", "Negru", "Balan", "Rusnac", "Popa", "Ceban", "Vieru", "Croitoru", "Guțu", "Sandu", "Bostan", "Frunză", "Stratan", "Dodon-Ceaicovschi", "Melnic", "Postolachi", "Verdeș"], F = ["Ion", "Maria", "Vasile", "Elena", "Nicolae", "Tatiana"], T = ["Chișinău", "Orhei", "Bălți", "Cahul", "Soroca", "Ungheni", "Hîncești"], order = STEPS.map((x) => x[0]);
    N.forEach((n, i) => {
      const step = order[1 + (i * 5) % 6], k = order.indexOf(step), kw = pick([5, 6, 8, 10, 12, 20]), price = kw * 20790, since = 1 + Math.floor(rnd() * 17), at = Object.fromEntries(order.slice(0, k).map((x, j) => [x, `${2 + j * 3} dec.`])), town = pick(T);
      const p = pay(price, k > 1 ? paid("5 dec.") : { st: "due", n: 1 + (i % 6), on: `${29 + (i % 3)} dec.`, no: `STC-2026-0${120 + i}` }, k > 4 ? (i % 7 === 5 ? { st: "late", n: 2 + (i % 5), on: "22 dec.", no: `STC-2026-0${120 + i}` } : paid("19 dec.")) : null, k > 5 ? { st: "due", n: 5, on: "2 ian.", no: `STC-2026-0${150 + i}` } : null);
      out.push({ id: `m${i}`, name: `Casa ${n}`, town, who: `${pick(F)} ${n}`, phone: "+373 60 000 0" + (20 + i), addr: `Str. Independenței ${3 + i}, ${town}`, price, kw, panels: Math.round((kw * 1000) / 460), step, since, op: pick(["Premier Energy", "RED Nord"]), papers: step === "permit" ? pick([4, 6, 6]) : 2, filed: "10 dec.", checks: 0, at, pays: p });
    });
    return out;
  }
  const day = new URLSearchParams(location.search).get("day") || "", jobs = day === "new" ? [] : day === "many" ? many() : base(), plan = day === "new" ? [] : visits();
  if (day === "quiet") { const [b, u, m, d] = jobs; b.pays[2] = { ...b.pays[2], ...paid("27 dec."), proof: false }; m.since = 4; m.filed = "24 dec."; d.pays[0].n = 5; d.pays[0].on = "2 ian."; plan.shift(); u.checks = 0; }
  if (day === "many") plan.push(...[[0, "09:00", "12:00", "m3", "B"], [1, "13:00", "17:00", "m9", "B"], [2, "08:00", "16:00", "m15", "A"], [3, "08:00", "12:00", "m21", "B"], [4, "09:00", "15:00", "m3", "A"], [4, "10:00", "16:00", "m9", "B"]].map(([d, from, to, job, crew]) => ({ d, from, to, job, crew, what: "Montaj" })));
  return { STEPS, WEEK, CREWS, CHECKS, PAPERS, MONTHS, jobs, visits: plan, lei, zile, de };
})();
