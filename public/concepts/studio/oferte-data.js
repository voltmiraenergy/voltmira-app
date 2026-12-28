// Drawing only. The 18 example offers Studio has on Monday, 28 December 2026, with the same prices, openings and dates.
// What a card or a page says is worked out from them here, the way Studio would. Nothing in it is a real person.
window.SET = {
  at: "/projects", only: "În desen merg doar Ofertele.",
  ideas: [["oferte-1.html", "1. Side by side, by stage"], ["oferte-2.html", "2. Short cards"]],
  days: [["", "A normal day"], ["quiet", "Nobody waiting"], ["many", "A hundred offers"], ["new", "A new company"]],
};
window.OFFERS = (() => {
  const at = (lat, lon, more = {}) => ({ lat, lon, ...more });
  const TEAM = { AM: "Andrei Mocanu", EV: "Elena Vasilache", RC: "Radu Cebanu", CL: "Cristina Lupu" }, ME = "AM";

  /* ---- Romanian, the way Studio already writes it */
  const de = (n) => (n > 0 && (n % 100 === 0 || n % 100 > 19) ? " de" : "");
  const zile = (n) => (n === 1 ? "o zi" : `${n}${de(n)} zile`);
  const ori = (n) => (n === 1 ? "o dată" : `de ${n}${de(n)} ori`);
  const ago = (n) => (n === 0 ? "azi" : n === 1 ? "ieri" : n === 2 ? "alaltăieri" : `acum ${zile(n)}`);
  const TODAY = new Date(2026, 11, 28, 12);
  const date = (n, short) => { const d = new Date(TODAY); d.setDate(d.getDate() - n); return d.toLocaleDateString("ro-RO", { day: "numeric", month: short ? "short" : "long", ...(d.getFullYear() === 2026 || (!short && n < 0) ? {} : { year: "numeric" }) }); };
  const lei = (n) => `${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} lei`;
  const kw = (o) => `${o.kw} kW${o.batt ? ", cu baterie" : ""}`;
  const TH = ["", "", "doua", "treia", "patra", "cincea", "șasea", "șaptea", "opta", "noua", "zecea"], nth = (n) => `a ${TH[n] || `${n}-a`} oară`;
  const minutes = (s) => (s < 60 ? "sub un minut" : s < 105 ? "un minut și jumătate" : `${Math.round(s / 60)} minute`);

  /* days ago: made, sent, last (the last opening), won. kind says whose turn it is */
  const base = [
    { id: "popescu", name: "Vila Popescu", town: "Chișinău", who: "Ion Popescu", phone: "+373 60 000 004", addr: "Str. Cartușa 45, Durlești", owner: "EV", price: 223740, kw: 6, panels: 13, batt: 10, back: "9,3 ani", stage: "sent", made: 20, sent: 12, last: 1, opens: 4, secs: 188, tog: 2, place: at(47.02194, 28.75955, { exact: true, roof: "popescu" }) },
    { id: "sirbu", name: "Casa Sîrbu", town: "Chișinău", who: "Dumitru Sîrbu", phone: "+373 67 841 208", addr: "Str. Gribov 9, Durlești", owner: "CL", price: 124740, kw: 6, panels: 13, back: "6,0 ani", stage: "sent", made: 13, sent: 5, last: 1, opens: 3, secs: 141, place: at(47.02216, 28.759735, { exact: true }) },
    { id: "agro", name: "Depozit Agro", town: "Cahul", who: "Agroterra SRL", phone: "", addr: "Str. Republicii 12, Cahul", owner: "CL", price: 519750, kw: 25, panels: 54, back: "5,9 ani", stage: "sent", made: 43, sent: 35, opens: 0, place: at(45.9347417, 28.2420868) },
    { id: "cricova", name: "Vinăria Cricova, depozit", town: "", who: "Vinuri de Cricova SRL", phone: "+373 60 000 008", addr: "Str. Ștefan cel Mare 1, Cricova", owner: "RC", price: 831600, kw: 40, panels: 87, back: "5,8 ani", stage: "sent", made: 26, sent: 18, last: 15, opens: 1, secs: 47, place: at(47.1468228, 28.8570365) },
    { id: "verde", name: "Pensiune Verde", town: "Bălți", who: "Maria Ciobanu", phone: "+373 60 000 009", addr: "Str. Pușkin 10, Bălți", owner: "EV", price: 348480, kw: 12, panels: 26, batt: 10, back: "7,6 ani", stage: "sent", made: 34, sent: 26, last: 20, opens: 1, secs: 47, tog: 2, place: at(47.7573771, 27.9185537) },
    { id: "ciobanu", name: "Casa Ciobanu", town: "Hîncești", who: "Mihai Ciobanu", phone: "+373 60 000 010", addr: "Str. Mihai Eminescu 8, Hîncești", owner: "RC", price: 103950, kw: 5, panels: 11, back: "6,0 ani", stage: "draft", made: 6, place: at(46.8047871, 28.5512317) },
    { id: "orhei", name: "Fermă Solar", town: "Orhei", who: "Petru Lungu", phone: "+373 60 000 011", addr: "Str. Vasile Lupu 15, Orhei", owner: "AM", price: 415800, kw: 20, panels: 43, back: "6,0 ani", stage: "draft", made: 3, place: at(47.3751463, 28.8223008) },
    { id: "hala", name: "Hala Industrială", town: "Bălți", who: "SC Metalux SRL", phone: "+373 60 000 014", addr: "Str. Ștefan cel Mare 71, Bălți", owner: "RC", price: 623700, kw: 30, panels: 65, back: "5,9 ani", stage: "sent", made: 17, sent: 9, last: 2, opens: 2, secs: 94, place: at(47.7699361, 27.9444221) },
    { id: "complex", name: "Complex Comercial", town: "Chișinău", who: "Nord Group SRL", phone: "", addr: "bd. Dacia 45, Chișinău", owner: "AM", price: 1039500, kw: 50, panels: 109, back: "5,9 ani", stage: "draft", made: 1, place: at(46.9810112, 28.8672035) },
    { id: "damian", name: "Casa Damian", town: "Durlești", who: "Alina Damian", phone: "+373 60 000 013", addr: "Str. Trandafirilor 8, Durlești", owner: "EV", price: 124740, kw: 6, panels: 13, back: "6,0 ani", stage: "won", made: 22, sent: 14, last: 5, opens: 3, secs: 141, won: 6, job: "la avans", place: at(47.0213136, 28.7740148) },
    { id: "butuceni", name: "Pensiunea Butuceni", town: "Orhei", who: "Ana Cojocaru", phone: "+373 60 000 012", addr: "Str. Vasile Lupu 41, Orhei", owner: "AM", price: 410850, kw: 15, panels: 33, batt: 10, back: "7,2 ani", stage: "won", made: 38, sent: 30, last: 21, opens: 7, secs: 329, won: 22, job: "la montaj", place: at(47.3795153, 28.8245367) },
    { id: "bejan", name: "Casa Bejan", town: "Ungheni", who: "Sergiu Bejan", phone: "+373 60 000 005", addr: "Str. Mihai Eminescu 12, Ungheni", owner: "RC", price: 223740, kw: 6, panels: 13, batt: 10, back: "9,3 ani", stage: "won", made: 53, sent: 45, last: 37, opens: 4, secs: 188, won: 38, job: "la predare", place: at(47.2095685, 27.8017952) },
    { id: "munteanu", name: "Casa Munteanu", town: "Ialoveni", who: "Vlad Munteanu", phone: "+373 60 000 006", addr: "Str. Mihai Eminescu 8, Ialoveni", owner: "EV", price: 103950, kw: 5, panels: 11, back: "6,0 ani", stage: "won", made: 78, sent: 70, last: 61, opens: 3, secs: 141, won: 62, job: "la racordare", place: at(46.9502526, 28.7812229) },
    { id: "andries", name: "Vila Andrieș", town: "Codru", who: "Radu Andrieș", phone: "+373 60 000 002", addr: "Str. Costiujeni 14, Codru", owner: "EV", price: 187110, kw: 9, panels: 20, back: "6,0 ani", stage: "won", made: 108, sent: 100, last: 91, opens: 5, secs: 235, won: 92, job: "", place: at(46.9741046, 28.8340021) },
    { id: "grosu", name: "Casa Grosu", town: "Strășeni", who: "Vasile Grosu", phone: "+373 60 000 001", addr: "Str. Mihai Eminescu 5, Strășeni", owner: "AM", price: 244530, kw: 7, panels: 15, batt: 10, back: "8,8 ani", stage: "won", made: 408, sent: 400, last: 389, opens: 4, secs: 188, won: 390, job: "", place: at(47.1517775, 28.6189607) },
    { id: "rusu", name: "Casa Rusu", town: "Chișinău", who: "Andrei Rusu", phone: "+373 60 000 003", addr: "Str. Alba Iulia 75, Chișinău", owner: "AM", price: 265320, kw: 8, panels: 17, batt: 10, back: "8,4 ani", stage: "won", made: 468, sent: 460, last: 449, opens: 6, secs: 282, won: 450, job: "", place: at(47.0356494, 28.7677052) },
    { id: "lazar", name: "Vila Lazăr", town: "Soroca", who: "Cristian Lazăr", phone: "+373 60 000 016", addr: "Str. Independenței 30, Soroca", owner: "EV", price: 207900, kw: 10, panels: 22, back: "6,0 ani", stage: "lost", made: 63, sent: 55, last: 50, opens: 1, secs: 47, place: at(48.1558, 28.2849) },
    { id: "rotaru", name: "Casa Rotaru", town: "Chișinău", who: "Elena Rotaru", phone: "+373 60 000 017", addr: "Str. Alba Iulia 120, Chișinău", owner: "CL", price: 145530, kw: 7, panels: 15, back: "6,0 ani", stage: "lost", made: 96, sent: 88, last: 80, opens: 2, secs: 94, place: at(47.0389, 28.7602) },
  ];

  const LINE = { hot: "eye", wait: "eye", quiet: "eye", unread: "eye-off", fresh: "send", draft: "pencil", won: "signature", lost: "file-x", again: "phone-forwarded", resent: "send" };
  /** Whose turn it is, by the rules the dashboard already has: read since yesterday, silent for a week, never opened for
      three days, a draft left alone for three days. */
  function turn(o) {
    if (o.stage === "won" || o.stage === "lost") return [o.stage, false];
    if (o.plan) return [o.plan.kind, false];
    if (o.stage === "draft") return ["draft", o.made >= 3];
    if (!o.opens) return o.sent >= 3 ? ["unread", true] : ["fresh", false];
    if (o.last < 2) return ["hot", true];
    return o.last > 7 && o.sent > 7 ? ["quiet", true] : ["wait", false];
  }
  /** Everything a card, a column and the offer's page say about it. */
  function tell(o) {
    const [kind, now] = turn(o), from = o.renew ?? o.sent, over = o.stage === "sent" && from > 30, by = o.owner === ME ? "Ai" : `${TEAM[o.owner]} a`;
    const full = o.town ? `${o.name}, ${o.town}` : o.name, who = o.who || "Clientul";
    const on = (n) => (n > 40 ? `pe ${date(n)}` : ago(n)), expired = `A expirat pe ${date(from - 30)}.`, till = o.stage === "sent" ? date(from - 30) : "";
    let tag, more, say, stage = o.stage === "draft" ? "Ciornă" : `La client din ${date(o.sent)}`;
    if (kind === "draft") { tag = "Ciornă"; more = o.made >= 2 ? `neatinsă de ${zile(o.made)}` : `începută ${ago(o.made)}`; say = o.made >= 3 ? `Neatinsă de <b>${zile(o.made)}</b>. Termin-o și trimite-o.` : `Începută <b>${ago(o.made)}</b>. Clientul nu a primit-o încă.`; }
    else if (kind === "fresh") { tag = `Trimisă ${ago(o.sent)}`; more = "încă nedeschisă"; say = `Trimisă <b>${ago(o.sent)}</b>. Clientul nu a deschis-o încă.`; }
    else if (kind === "unread") { tag = "Nedeschisă"; more = `de ${zile(o.sent)}${over ? ", a expirat" : ""}`; say = `Trimisă ${ago(o.sent)} și <b>niciodată deschisă</b>.${over ? ` ${expired}` : ""}`; }
    else if (kind === "quiet") { tag = `Deschisă ${ori(o.opens)}`; more = `apoi liniște de ${zile(o.last)}`; say = `${who} a deschis oferta ${ori(o.opens)}, apoi <b>liniște de ${zile(o.last)}</b>.${over ? ` ${expired}` : ""}`; }
    else if (kind === "hot" || kind === "wait") { tag = `Deschisă ${ori(o.opens)}`; more = o.opens > 1 ? `ultima oară ${ago(o.last)}` : ago(o.last); say = `${who} a deschis oferta <b>${ori(o.opens)}</b>${o.opens > 1 ? `, ultima oară <b>${ago(o.last)}</b>` : ` <b>${ago(o.last)}</b>`}.${o.tog ? ` S-a uitat ${ori(o.tog)} la varianta cu baterie.` : ""}${kind === "wait" ? " Azi nu ai nimic de făcut." : ""}`; }
    else if (kind === "again") { tag = o.phone ? "De sunat" : "De revenit"; more = o.plan.day; say = `Apare din nou în capul listei <b>${o.plan.day}</b>.`; }
    else if (kind === "resent") { tag = "Retrimisă azi"; more = `revii la ea ${o.plan.day}`; say = `Ai retrimis linkul azi. Apare din nou în capul listei <b>${o.plan.day}</b>.`; }
    else if (kind === "won") { tag = o.won ? "Semnată" : "Semnată azi"; more = `${o.won ? `pe ${date(o.won, o.won > 361)}, ` : ""}${o.job.replace(" ", "\u00a0") || "finalizată"}`; say = `${who} a semnat ${o.won ? `pe <b>${date(o.won)}</b>` : "<b>azi</b>"}. ${o.job ? `Lucrarea e ${o.job}.` : "Sistemul e montat și produce."}`; stage = "Semnată"; }
    else { tag = "Pierdută"; more = o.opens ? `deschisă ${ori(o.opens)}` : "nedeschisă"; say = `${who} ${o.opens ? `a deschis oferta ${ori(o.opens)}, ${o.opens > 1 ? "ultima oară " : ""}${on(o.last)}` : "nu a deschis oferta"}. ${o.gone === 0 ? "Ai închis-o azi." : "Oferta e închisă."}`; stage = "Pierdută"; }
    const past = [], on2 = (n, text, k = 0) => past.push([n < 3 ? ago(n) : date(n, true), text, n - k / 10]);
    if (o.gone === 0) on2(0, "Ai marcat-o pierdută", 2);
    if (o.plan?.kind === "resent") on2(0, "Ai retrimis linkul", 1);
    if (o.stage === "won") on2(o.won, `${who} a semnat oferta`, 1);
    if (o.opens && o.stage !== "draft") on2(o.last, o.opens > 1 ? `A deschis oferta ${nth(o.opens)}` : "A deschis oferta");
    if (o.stage !== "draft") on2(o.sent, `${by} trimis oferta`);
    on2(o.made, `${by} început oferta`, -1);
    past.sort((x, y) => x[2] - y[2]);
    const told = kind === "hot" || kind === "wait", read = o.opens && o.stage !== "draft" ? `A citit-o ${minutes(o.secs || 40)}${o.opens > 1 ? " în total" : ""}${o.tog && !told ? ` și s-a uitat ${ori(o.tog)} la varianta cu baterie` : ""}.` : "";
    return Object.assign(o, { kind, now, full, tag, more, brief: kind === "hot" || kind === "wait" ? ago(o.last) : more, say, stageText: stage, icon: LINE[kind], till, over, past, read, ini: o.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase(), sum: lei(o.price), sys: kw(o), join: (kind === "won" && o.won) || kind === "again" || kind === "unread" ? " " : ", " });
  }

  /** A hundred: the eighteen above and 82 more, always the same ones. */
  function many() {
    let s = 11; const rnd = (n) => { s = (s * 48271) % 2147483647; return s % n; }, pick = (a) => a[rnd(a.length)];
    const F = "Andrei Maria Vasile Elena Nicolae Ana Gheorghe Tatiana Sergiu Olga Ion Irina Victor Svetlana Pavel Doina Petru Cristina Anatol Lilia".split(" ");
    const L = "Rusu Ceban Cojocaru Lungu Moraru Popa Țurcan Croitoru Botnari Balan Sandu Bologan Guțu Ursu Vrabie Negru Codreanu Frunză Platon Stratan".split(" ");
    const T = "Chișinău Orhei Bălți Ungheni Cahul Soroca Hîncești Ialoveni Strășeni Criuleni".split(" "), out = [], seen = new Set(base.map((o) => o.name + o.town));
    for (let i = 0; out.length < 82; i++) {
      const last = pick(L), town = pick(T), name = `${pick(["Casa", "Casa", "Vila"])} ${last}`; if (seen.has(name + town)) continue; seen.add(name + town);
      const n = out.length, size = 4 + rnd(9), batt = rnd(3) ? 0 : 10, stage = n < 11 ? "draft" : n < 41 ? "sent" : n < 74 ? "won" : "lost";
      const sent = stage === "won" || stage === "lost" ? 40 + rnd(260) : 1 + rnd(28), made = stage === "draft" ? rnd(14) : sent + 1 + rnd(9), opens = stage === "won" ? 2 + rnd(5) : rnd(5), gone = Math.min(sent, 1 + rnd(20));
      out.push({ id: "x" + n, name, town, who: `${pick(F)} ${last}`, phone: rnd(5) ? `+373 60 000 ${100 + n}` : "", addr: "", owner: pick(Object.keys(TEAM)), price: size * 20790 + (batt ? 99000 : 0), kw: size, panels: Math.round(size / 0.46), batt, back: batt ? "8,9 ani" : "6,0 ani", stage, made, sent, opens, last: opens ? sent - gone : null, secs: opens * 47, tog: batt && opens > 2 ? 1 : 0, ...(stage === "won" ? { won: Math.max(3, sent - 8), job: sent < 110 ? pick(["la avans", "la montaj", "la racordare", "la predare"]) : "" } : {}), place: null });
    }
    return [...base, ...out];
  }
  /** Everyone was called or written to: what is left can wait. */
  const quiet = () => base.filter((o) => !["agro", "cricova", "verde", "ciobanu", "orhei"].includes(o.id)).map((o) => ({ ...o, ...(o.id === "popescu" ? { plan: { kind: "again", day: "mâine" } } : o.id === "sirbu" ? { plan: { kind: "again", day: "joi, 31 decembrie" } } : {}) }));

  // most urgent first, by the dashboard's own weights: read yesterday, never opened, silent, unfinished
  const RANK = { hot: 90, unread: 70, quiet: 60, draft: 50, again: 40, resent: 38, wait: 36, fresh: 34, won: 20, lost: 10 };
  const rank = (o) => (o.now ? 1000 : 0) + RANK[o.kind] * 5 + (o.kind === "hot" ? o.opens : o.kind === "won" ? -o.won / 100 : o.kind === "lost" ? -(o.last || o.sent) / 100 : o.kind === "draft" ? Math.min(o.made, 9) / 10 : Math.min(o.last || o.sent, 40) / 10);
  const list = (day) => (day === "new" ? [] : day === "quiet" ? quiet() : day === "many" ? many() : base).map((o) => tell({ ...o })).sort((a, b) => rank(b) - rank(a));
  const DAYS = ["mâine", "miercuri, 30 decembrie", "luni, 4 ianuarie"], LATER = ["miercuri, 30 decembrie", "joi, 31 decembrie", "luni, 4 ianuarie"];
  return { list, tell, rank, lei, de, ago, TEAM, DAYS, LATER };
})();
