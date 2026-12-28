// Drawing only. The seven example contacts Studio has on Monday, 28 December 2026, in the order the dashboard's own rules
// put them: today's visit, new ones, the visit that needs its offer. Nothing here is a real person.
window.SET = {
  at: "/leads", only: "În desen merg doar Contactele.",
  ideas: [["contacte-1.html", "1. The list and the contact"], ["contacte-2.html", "2. Shorter cards"]],
  days: [["", "A normal day"], ["quiet", "Nobody waiting"], ["many", "A hundred contacts"], ["new", "A new company"]],
};
window.CONTACTS = (() => {
  const at = (lat, lon, more = {}) => ({ lat, lon, ...more });
  // kind: what stands next. new | today | visited | visit | again | offer
  const base = [
    { id: "bivol", name: "Ion Bivol", phone: "+373 68 512 003", mail: "ion.bivol@example.com", src: "Telegram", kind: "today", now: true, wait: "azi",
      tag: "Vizită azi", line: "Vizită azi, la 09:00", more: "la 09:00, Str. Costiujeni 14, Codru", stage: "Vizită azi",
      say: "Te așteaptă <b>azi, la 09:00</b>, pe Str. Costiujeni 14, în Codru.", visit: "azi, la 09:00",
      note: "A trimis poza facturii pe Telegram, 850 lei pe lună, casă în Codru.", bill: "850", addr: "Str. Costiujeni 14, Codru", place: at(46.9741046, 28.8340021, {}) },
    { id: "cebotari", name: "Grigore Cebotari", phone: "+373 69 122 145", mail: "", src: "Viber", hot: true, kind: "new", now: true, wait: "1 zi", tier: "warn",
      tag: "Contact nou", line: "Contact nou, vrea 6 kW acum", more: "vrea 6 kW acum, întreabă de rate", stage: "Contact nou, de pe Viber",
      say: "A scris <b>ieri</b>. Nu i-a răspuns încă nimeni.",
      est: ["6 kW", "118.000 lei", "6,8 ani"], when: "Vrea sistemul acum și întreabă de rate.",
      note: "Vrea 6 kW + baterie, a scris pe Viber.", bill: "1.400", addr: "", place: at(47.033, 28.799, { from: "estimate" }) },
    { id: "cazacu", name: "Natalia Cazacu", phone: "", mail: "natalia.cazacu@example.com", src: "Formular site", hot: true, kind: "new", now: true, wait: "2 zile", tier: "warn",
      tag: "Contact nou", line: "Contact nou, vrea 5 kW în 3 luni", more: "vrea 5 kW în 3 luni", stage: "Contact nou, din formularul de pe site",
      say: "A completat formularul acum <b>2 zile</b>. Nu i-a răspuns încă nimeni.",
      est: ["5 kW", "99.500 lei", "7,4 ani"], when: "Vrea sistemul în 3 luni.",
      note: "Formular pe site, acoperiș 120 m² în Chișinău.", bill: "900", addr: "", place: at(46.9872, 28.805, { from: "estimate" }) },
    { id: "rosca", name: "Mihai Roșca", phone: "+373 79 908 441", mail: "mihai.rosca@example.com", src: "Instagram", kind: "visited", now: true, wait: "2 zile", tier: "warn",
      tag: "De făcut oferta", line: "Vizita a fost sâmbătă, urmează oferta", more: "vizita a fost sâmbătă, la 11:00", stage: "După vizită",
      say: "Vizita a fost <b>sâmbătă, la 11:00</b>. Trimite oferta cât discuția e proaspătă.", visit: "sâmbătă, la 11:00",
      note: "Vrea și încărcător EV inclus în ofertă.", bill: "", addr: "Str. Mihai Eminescu 8, Ialoveni", place: at(46.9502526, 28.7812229, {}) },
    { id: "ganea", name: "Victor Ganea", phone: "+373 68 877 214", mail: "", src: "Facebook", kind: "new", now: true, wait: "12 zile", tier: "late",
      tag: "Contact nou", line: "Contact nou, vrea mai târziu", more: "vrea mai târziu", stage: "Contact nou, de pe Facebook",
      say: "A venit acum <b>12 zile</b>. Nu i-a răspuns încă nimeni.", when: "Vrea sistemul mai târziu.",
      note: "A comentat la postarea cu proiectul din Ungheni.", bill: "350", addr: "", place: null },
    { id: "vasilache", name: "Sergiu Vasilache", phone: "+373 60 190 322", mail: "", src: "Recomandare", kind: "visit", now: false, wait: "",
      tag: "Vizită mâine", line: "Vizită mâine, la 10:00", more: "la 10:00, Str. Ștefan cel Mare 71, Bălți", stage: "Vizită stabilită",
      say: "Vizita e <b>mâine, la 10:00</b>, pe Str. Ștefan cel Mare 71, în Bălți.", visit: "mâine, la 10:00", town: "Bălți",
      note: "Recomandat de un vecin din Bălți.", bill: "", addr: "Str. Ștefan cel Mare 71, Bălți", place: at(47.7699361, 27.9444221, {}) },
    { id: "sirbu", name: "Dumitru Sîrbu", phone: "+373 67 841 208", mail: "", src: "Apel la rece", kind: "offer", now: false, wait: "",
      tag: "Are ofertă", line: "Are ofertă, deschisă de 3 ori", more: "124.740 lei, deschisă de 3 ori", stage: "Are ofertă",
      say: "Oferta de <b>124.740 lei</b> a fost deschisă de 3 ori, ultima oară ieri.",
      note: "Apel la rece, interesat pentru primăvară.", bill: "", addr: "Str. Gribov 9, Durlești", place: at(47.02216, 28.759735, { exact: true }) },
  ];

  /** A hundred: the seven above and 93 more, always the same ones. */
  function many() {
    let s = 7; const rnd = (n) => { s = (s * 48271) % 2147483647; return s % n; }, pick = (a) => a[rnd(a.length)];
    const F = "Andrei Maria Vasile Elena Nicolae Ana Gheorghe Tatiana Sergiu Olga Ion Irina Victor Svetlana Pavel Doina Petru Cristina Anatol Lilia".split(" ");
    const L = "Rusu Munteanu Ceban Cojocaru Lungu Moraru Popa Țurcan Croitoru Botnari Balan Sandu Bologan Guțu Ursu Vrabie Negru Codreanu Frunză Ciobanu".split(" ");
    const T = "Chișinău Orhei Bălți Ungheni Cahul Soroca Hîncești Ialoveni Strășeni Criuleni".split(" "), SRC = ["Viber", "Facebook", "Formular site", "Telegram", "Recomandare", "Apel la rece"];
    const out = [], seen = new Set(base.map((c) => c.name));
    for (let i = 0; out.length < 93; i++) {
      const name = `${pick(F)} ${pick(L)}`; if (seen.has(name)) continue; seen.add(name);
      const n = out.length, town = pick(T), kw = 4 + rnd(9), src = pick(SRC), phone = `+373 60 000 ${String(100 + n)}`, days = 1 + rnd(20), late = days > 2;
      const kind = n < 29 ? "new" : n < 45 ? "visit" : "offer", d = pick(["mâine", "miercuri", "joi", "luni"]), h = pick(["10:00", "12:00", "14:00", "16:00"]);
      out.push({ id: "x" + n, name, phone, mail: "", src, kind, now: kind === "new", wait: kind === "new" ? (days === 1 ? "1 zi" : `${days} ${days > 19 ? "de zile" : "zile"}`) : "", tier: late ? "late" : "warn", days,
        ...(kind === "new" ? { tag: "Contact nou", line: `Contact nou, vrea ${kw} kW`, more: `vrea ${kw} kW, în ${town}`, stage: "Contact nou", say: `A venit acum <b>${days === 1 ? "o zi" : days + (days > 19 ? " de zile" : " zile")}</b>. Nu i-a răspuns încă nimeni.` }
          : kind === "visit" ? { tag: "Vizită", line: `Vizită ${d}, la ${h}`, more: `${d}, la ${h}, ${town}`, stage: "Vizită stabilită", say: `Vizita e <b>${d}, la ${h}</b>, în ${town}.`, visit: `${d}, la ${h}` }
            : { tag: "Are ofertă", line: `Are ofertă, ${kw} kW`, more: `${kw} kW, în ${town}`, stage: "Are ofertă", say: `Are o ofertă de <b>${kw} kW</b>.` }),
        note: "", bill: String(400 + rnd(20) * 50).replace(/(\d)(\d{3})$/, "$1.$2"), addr: "", place: null });
    }
    // the dashboard's own order (lib/dashboardMoves.js): today's visit, then new ones, the hot and the fresh first
    const age = (c) => c.days || parseInt(c.wait, 10) || 0, rank = (c) => (c.kind === "today" ? 94 : c.kind === "visited" ? 77 : 70 + (c.hot ? 12 : 0) - Math.min(age(c), 20) * 0.5), all = [...base, ...out];
    return [...all.filter((c) => c.now).sort((a, b) => rank(b) - rank(a)), ...all.filter((c) => !c.now)];
  }
  /** Everyone answered: what is left are the visits to come and those who have an offer. */
  const quiet = () => {
    const by = Object.fromEntries(base.map((c) => [c.id, c]));
    return [by.vasilache,
      { ...by.bivol, kind: "visit", now: false, wait: "", tag: "Vizită joi", line: "Vizită joi, la 09:00", stage: "Vizită stabilită", say: "Vizita e <b>joi, la 09:00</b>, pe Str. Costiujeni 14, în Codru.", visit: "joi, la 09:00", town: "Codru" },
      { ...by.ganea, kind: "again", now: false, wait: "", tier: "", tag: "De sunat luni", line: "De sunat luni, 4 ianuarie", more: "4 ianuarie, vrea mai târziu", stage: "De sunat din nou", say: "Apare din nou în capul listei <b>luni, 4 ianuarie</b>." },
      by.sirbu];
  };
  const list = (day) => (day === "new" ? [] : day === "quiet" ? quiet() : day === "many" ? many() : base).map((c) => ({ ...c }));
  // days that make sense from Monday, 28 December; tomorrow at 10:00 is taken by the visit in Bălți
  const VISIT = ["mâine, la 14:00", "miercuri, la 10:00", "joi, la 10:00"], AGAIN = ["mâine", "miercuri, 30 decembrie", "luni, 4 ianuarie"];
  const SOURCES = ["Formular site", "Viber", "Telegram", "WhatsApp", "Facebook", "Instagram", "Google", "Recomandare", "Apel la rece", "Altul"];
  return { list, VISIT, AGAIN, SOURCES };
})();
