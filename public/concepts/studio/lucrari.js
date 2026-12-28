// Drawing only. What the two ideas for Lucrări share: whose turn it is on each job, the job's own page, the money, the week,
// and what every press does. Each idea only says how its list looks (window.LU.mount).
(() => {
  const D = window.JOBS; Object.values(D.CREWS).forEach((c) => { c.name = c.name.replace(" ", "\u00a0"); });
  const { ico, esc, nb } = window.CLIENT, { STEPS, WEEK, CREWS, CHECKS, PAPERS, lei, zile } = D, { say, day, small } = window.SHELL;
  const S = { jobs: D.jobs, visits: D.visits, view: "jobs", open: null, step: null, ask: null, ended: false };
  const ORDER = STEPS.map((s) => s[0]), nameOf = (k) => STEPS.find((s) => s[0] === k)?.[1] || "Gata", get = (id) => S.jobs.find((j) => j.id === id), full = (j) => (j.town ? `${j.name}, ${j.town}` : j.name);
  const ini = (n) => n.split(/[\s-]+/).filter((w) => /^[A-ZĂÂÎȘȚ]/.test(w)).slice(0, 2).map((w) => w[0]).join(""), tone = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) % 6;
  const tile = (j, n = 40) => `<span class="av-sq av-c${tone(full(j))}" style="width:${n}px;height:${n}px;font-size:${Math.round(n * 0.36)}px;border-radius:8px" aria-hidden="true">${ini(j.name)}</span>`;
  const b = (label, act, cls = "", icon = "") => `<button type="button" class="dx-btn ${cls}" data-act="${act}">${icon ? ico(icon, 16) : ""}${label}</button>`;
  const late = (j) => j.pays.find((p) => p.st === "late"), due = (j) => j.pays.find((p) => p.st === "due"), visitsOf = (j) => S.visits.filter((v) => v.job === j.id).sort((a, z) => a.d - z.d || a.from.localeCompare(z.from));
  const when = (v) => (v.d === 0 ? `azi la ${v.from}` : v.d === 1 ? `mâine la ${v.from}` : `${WEEK[v.d].split(" ")[0]} la ${v.from}`), soon = (n) => (n === 0 ? "azi" : n === 1 ? "mâine" : `în ${zile(n)}`);

  /** Whose turn it is, one sentence, and the one or two things to press. who: you, operator, client, plan (nothing to do now), done */
  function turn(j) {
    const l = late(j), v = visitsOf(j), [next] = v; let t;
    if (j.step === "done") return { who: "done", icon: "check", line: "<b>Predată</b>, producția e în Service", acts: "" };
    if (l && l.proof) t = { who: "you", rank: 0, hot: true, icon: "receipt-text", line: `<b>Dovada plății a venit</b>, factura e întârziată de ${zile(l.n)}`, acts: b("Marchează încasată", "paid", "primary", "check") + b("Vezi dovada", "proof") };
    else if (l) t = { who: "client", rank: 1, hot: true, icon: "receipt-text", line: `<b>Factură întârziată de ${zile(l.n)}</b>, ${lei(l.sum)}`, acts: b("Amintește-i", "remind", "primary", "send") + b("Sună", "call") };
    else if (j.step === "deposit") { const p = due(j) || j.pays[0]; t = { who: "client", rank: p.n < 2 ? 2 : 6, icon: "receipt-text", line: `<b>Avansul e scadent ${soon(p.n ?? 7)}</b>, ${lei(p.sum)}`, acts: b("Trimite linkul de plată", "link", "primary", "send") + b("A plătit", "paid") }; }
    else if (j.step === "permit") {
      const miss = PAPERS.length - (j.papers ?? 6), over = j.since > 10;
      t = miss ? { who: "you", rank: 3, icon: "file-text", line: `<b>${miss === 1 ? "Lipsește un act" : `Lipsesc ${miss} acte`}</b> din dosar`, acts: b("Deschide dosarul", "open", "primary", "file-text") }
        : { who: "operator", rank: over ? 1 : 7, hot: over, icon: "clock", line: `<b>La ${j.op} de ${zile(j.since)}</b>, de obicei până la 10`, acts: b("Avizul a venit", "next", "primary", "check") + b("Deschide dosarul", "open") };
    } else if (j.step === "order") t = { who: "you", rank: 4, icon: "receipt-text", line: `<b>Echipamentul nu e comandat</b>, de ${zile(j.since)}`, acts: b("E comandat", "next", "primary", "check") + b("Vezi lista", "open") };
    else if (j.step === "install") {
      t = next && next.d === 0 ? { who: "you", rank: 2, icon: "hard-hat", line: `<b>${CREWS[next.crew].name} e azi pe șantier</b>, ${j.checks} din 8 verificări`, acts: b("Fișa de șantier", "open", "primary", "list-checks") + b("E montat", "next") }
        : next ? { who: "plan", rank: 5, icon: "calendar-check", line: `<b>Montaj ${when(next)}</b>, cu ${CREWS[next.crew].name}`, acts: "" }
          : { who: "you", rank: 3, icon: "calendar-plus", line: "<b>Montajul nu e planificat</b>", acts: b("Planifică montajul", "plan", "primary", "calendar-plus") };
    } else if (j.step === "grid") { const over = j.since > 14; t = { who: "operator", rank: over ? 1 : 7, hot: over, icon: "clock", line: `<b>Contorul, la ${j.op} de ${zile(j.since)}</b>, de obicei până la 14`, acts: b("E racordat", "next", "primary", "check") + b("Vezi pașii", "open") }; }
    else t = next ? { who: "plan", rank: 5, icon: "calendar-check", line: `<b>Predare ${when(next)}</b>, cu ${CREWS[next.crew].name}`, acts: "" } : { who: "you", rank: 3, icon: "signature", line: `<b>Gata de predat</b>, de ${zile(j.since)}`, acts: b("Am predat lucrarea", "next", "primary", "check") + b("Planifică vizita", "plan") };
    return t;
  }
  const line = (j, t = turn(j)) => `<p class="lu-line${t.hot ? " hot" : ""} w-${t.who}">${ico(t.icon, 16)}<span>${nb(t.line)}</span></p>`;
  /** Seven slanted pieces, the logo's own shape: green is done, amber is where the job stands. */
  const track = (j) => { const k = j.step === "done" ? 7 : ORDER.indexOf(j.step); return `<span class="lu-track" role="img" aria-label="Pasul ${Math.min(7, k + 1)} din 7: ${nameOf(j.step)}">${STEPS.map(([s], i) => `<i class="${i === k ? "on" : i < k || j.at[s] ? "ok" : ""}"></i>`).join("")}</span>`; };
  const live = () => S.jobs.filter((j) => j.step !== "done"), ended = () => S.jobs.filter((j) => j.step === "done");

  /* ---- the head, the same over the jobs and the money */
  function summary() {
    const l = live(), you = l.filter((j) => turn(j).who === "you").length, op = l.filter((j) => { const t = turn(j); return t.who === "operator" && t.hot; });
    if (!S.jobs.length) return "";
    const a = you === 0 ? "Nicio lucrare nu te așteaptă acum." : you === 1 ? "O lucrare te așteaptă pe tine." : `${you}${D.de(you)} lucrări te așteaptă pe tine.`;
    return a + (op.length === 1 ? ` ${op[0].name} stă de prea mult timp la ${op[0].op}.` : op.length ? ` ${op.length} stau de prea mult timp la operator.` : "");
  }
  const head = () => { const n = S.jobs.filter(late).length; return `<header class="c2-head lu-head"><div><h1>Lucrări</h1><p>${nb(summary())}</p></div><div class="lu-tools"><div class="lu-seg" role="tablist" aria-label="Lucrări sau bani"><button type="button" role="tab" data-view="jobs" aria-selected="${S.view === "jobs"}">Lucrări</button><button type="button" role="tab" data-view="cash" aria-selected="${S.view === "cash"}">Încasări${n ? `<span class="lu-n" aria-label="${n} întârziate">${n}</span>` : ""}</button></div><button type="button" class="dx-new" data-act="plan">${ico("calendar-plus", 17)}Planifică o vizită</button></div></header>`; };

  /* ---- the week: one calendar, by day */
  const visit = (v, team = true) => { const j = v.job && get(v.job), n = j ? j.name : v.name; return `<li><button type="button" class="lu-v c-${v.crew}" ${j ? `data-open="${j.id}"` : `data-say="oferta ${esc(n)}"`}><time>${team ? "" : `<i>${v.d === 0 ? "azi" : v.d === 1 ? "mâine" : WEEK[v.d]}, </i>`}${v.from}</time><b>${esc(n)}</b><small>${v.what === "Verificare după racordare" ? "Verificare" : v.what}${team ? `, ${CREWS[v.crew].name}` : ""}</small></button></li>`; };
  function week() {
    return `<section class="lu-week${S.week ? " all" : ""}" aria-label="Săptămâna echipelor">${WEEK.map((w, d) => { const l = S.visits.filter((v) => v.d === d).sort((a, z) => a.from.localeCompare(z.from)); return `<div class="${d === 0 ? "now" : ""}${d > 4 ? " end" : ""}${l.length ? "" : " free"}"><h3>${d === 0 ? "Azi, " : ""}${w}</h3><ul>${l.slice(0, 3).map((v) => visit(v)).join("")}</ul>${l.length > 3 ? `<button type="button" class="lu-free" data-say="ziua întreagă">Încă ${l.length - 3}</button>` : ""}${l.length ? "" : `<button type="button" class="lu-free" data-act="plan" data-d="${d}" aria-label="Planifică o vizită ${w}">${ico("plus", 15)}Liber</button>`}</div>`; }).join("")}<button type="button" class="lu-all" data-week aria-expanded="${Boolean(S.week)}">${S.week ? "Doar azi și mâine" : "Toată săptămâna"}${ico("chevron-down", 16)}</button></section>`;
  }
  function crews() {
    return `<section class="lu-crews" aria-label="Săptămâna echipelor"><h2>Săptămâna echipelor<button type="button" class="ct-link" data-say="săptămâna următoare">Săptămâna următoare</button></h2><div class="lu-grid"><span></span>${WEEK.map((w, d) => `<h3 class="${d === 0 ? "now" : ""}">${d === 0 ? "Azi" : w}</h3>`).join("")}${Object.entries(CREWS).map(([k, c]) => `<div class="lu-crew c-${k}"><b>${c.name}</b><small>${c.who}</small></div>${WEEK.map((w, d) => `<ul class="${d === 0 ? "now" : ""}">${S.visits.filter((v) => v.crew === k && v.d === d).map((v) => visit(v, false)).join("") || `<li><button type="button" class="lu-add" data-act="plan" data-d="${d}" data-crew="${k}" aria-label="Planifică ${c.name}, ${w}">${ico("plus", 15)}</button></li>`}</ul>`).join("")}`).join("")}</div></section>`;
  }

  /* ---- the money: late first */
  function cash() {
    const all = S.jobs.flatMap((j) => j.pays.map((p) => ({ j, p }))), of = (st) => all.filter((x) => x.p.st === st), sum = (l) => l.reduce((a, x) => a + x.p.sum, 0), L = of("late").sort((a, z) => z.p.n - a.p.n), U = of("due").sort((a, z) => a.p.n - z.p.n), T = of("todo"), week = U.filter((x) => x.p.n < 8), top = Math.max(...D.MONTHS.map((m) => m[1])), extra = S.got || 0;
    const fact = (n) => (n === 0 ? "nicio factură" : n === 1 ? "o factură" : `${n}${D.de(n)} facturi`), num = (k, v, s, c = "") => `<div class="of-st ${c}"><span>${k}</span><b>${nb(lei(v))}</b><small>${s}</small></div>`;
    const row = ({ j, p }) => `<li class="lu-pay" data-id="${j.id}">${tile(j)}<div><h3><button type="button" data-open="${j.id}">${esc(full(j))}</button></h3><p>${p.p}% ${p.w}, factura <span class="lu-no">${p.no}</span></p></div><div class="lu-sum"><b>${nb(lei(p.sum))}</b><small class="${p.st === "late" ? "red" : ""}">${p.st === "late" ? `întârziată de ${zile(p.n)}` : `scadentă ${soon(p.n)}`}</small></div>${p.proof ? `<p class="lu-line hot">${ico("receipt-text", 16)}<span><b>Dovada plății a venit.</b> Verifică banii în cont.</span></p>` : ""}<div class="lu-acts">${b("Marchează încasată", "paid", p.st === "late" ? "primary" : "", "check")}${p.proof ? b("Vezi dovada", "proof") : b(p.st === "late" ? "Amintește-i" : "Trimite linkul de plată", p.st === "late" ? "remind" : "link", "", "send")}</div></li>`;
    const next = live().map((j) => ({ j, l: j.pays.filter((p) => p.st === "todo") })).filter((x) => x.l.length).sort((a, z) => z.l[0].sum - a.l[0].sum);
    return `<div class="of-page"><section class="of-band lu-band" aria-label="Banii pe scurt">${num("Întârziate", sum(L), fact(L.length), L.length ? "is-late" : "")}${num("De încasat în 7 zile", sum(week), fact(week.length))}${num("La etapele următoare", sum(T), "se emit singure")}${num("Încasat în decembrie", D.MONTHS[5][1] + extra, `${2 + (S.gotN || 0)} plăți`)}</section></div>
      <div class="lu-two"><div>${L.length ? `<section><h2>Întârziate<span>${L.length}</span></h2><ul class="lu-list">${L.map(row).join("")}</ul></section>` : ""}${U.length ? `<section><h2>De încasat<span>${U.length}</span></h2><ul class="lu-list">${U.map(row).join("")}</ul></section>` : ""}${!L.length && !U.length ? `<section><h2>De încasat</h2><p class="lu-nil">Nicio factură neplătită.</p></section>` : ""}</div>
      <aside><section><h2>Încasat pe luni</h2><ol class="lu-bars">${D.MONTHS.map(([m, v], i) => { const n = v + (i === 5 ? extra : 0); return `<li class="${i === 5 ? "now" : ""}"><span>${m}</span><i style="--w:${((n / Math.max(top, top + extra)) * 100).toFixed(1)}%"></i><b>${nb(lei(n))}</b></li>`; }).join("")}</ol></section>
      <section><h2>Se emit la pașii următori</h2><ul class="lu-next">${next.slice(0, 6).map(({ j, l }) => `<li><button type="button" data-open="${j.id}"><b>${esc(j.name)}</b><span>${l.map((p) => `${nb(lei(p.sum))} ${p.w}`).join(", ")}</span></button></li>`).join("")}</ul>${next.length > 6 ? `<button type="button" class="ct-link" data-say="lista întreagă">Încă ${next.length - 6}</button>` : ""}</section>
      <details class="lu-how"><summary>Cum funcționează etapele${ico("chevron-down", 16)}</summary><p>Prețul se împarte în trei: 50% la semnare, 40% la montaj, 10% la racordare. Când bifezi pasul, factura pleacă singură la client, cu datele pentru transfer. Reamintirile se opresc când o marchezi încasată.</p><button type="button" class="ct-link" data-say="planul de plată, în Setări">Schimbă etapele</button></details></aside></div>`;
  }

  /* ---- one job's page */
  function step(j, k) {
    const done = Boolean(j.at[k]), cur = j.step === k, p = { contract: j.pays[0], install: j.pays[1], grid: j.pays[2] }[k], v = visitsOf(j), rows = (l) => `<ul class="jp-rows">${l.map(([ok, t, s, act]) => `<li class="${ok ? "ok" : ""}"><i>${ok ? ico("check", 14) : ""}</i><span><b>${t}</b>${s ? `<small>${s}</small>` : ""}</span>${act || ""}</li>`).join("")}</ul>`;
    const willBill = p && p.st === "todo" && !done ? `<p class="jp-bill">${ico("receipt-text", 16)}<span>La acest pas se emite factura de <b>${nb(lei(p.sum))}</b>.</span></p>` : "";
    const go = (label) => (cur ? `<div class="jp-go"><button type="button" class="dx-new" data-act="next">${label}</button>` : ""), end = (more = "") => (cur ? `${more}</div>` : "");
    if (k === "contract") return `<p>Semnat pe ${j.at.contract}. Oferta semnată și contractul sunt în Documente.</p><div class="jp-go"><button type="button" class="dx-btn" data-say="contractul semnat">Vezi contractul</button></div>`;
    if (k === "deposit") { const a = j.pays[0]; return done ? `<p>Încasat pe ${j.at.deposit}: ${nb(lei(a.sum))}.</p>` : `<p>Factura <b>${a.no}</b>, <b>${nb(lei(a.sum))}</b>, e la client și e scadentă ${soon(a.n)}, pe ${a.on}</p><div class="jp-go"><button type="button" class="dx-new" data-act="link">${ico("send", 17)}Trimite linkul de plată</button><button type="button" class="dx-btn" data-act="paid">A plătit</button><button type="button" class="dx-btn" data-act="call">Sună</button></div>`; }
    if (k === "permit") {
      const n = done ? 6 : j.papers ?? 6, filed = done || (cur && n === 6);
      const stages = [[filed, "Cererea e depusă", done ? "" : filed ? `pe ${j.filed} la ${j.op}${j.ref ? `, referința ${j.ref}` : ""}` : "după ce ai toate actele"], [done, "Avizul de racordare", done ? `primit pe ${j.at.permit}` : filed ? `de ${zile(j.since)}, de obicei până la 10` : ""]];
      const papers = `<h4>Actele<span>${n} din ${PAPERS.length} gata</span></h4>${rows(PAPERS.map(([t, s], i) => [i < n, t, s, i < n ? `<button type="button" class="ct-link" data-say="${esc(t.toLowerCase())}">Vezi</button>` : cur ? `<button type="button" class="dx-btn" data-act="paper">${i === 1 || i === 2 || i === 3 ? "Cere-l pe WhatsApp" : "Fă-l acum"}</button>` : ""]))}`;
      const at = `<h4>La operator</h4>${rows(stages)}${cur && filed && j.since > 10 ? `<p class="jp-warn">${ico("phone", 16)}<span>A trecut de termenul obișnuit. Merită un telefon la ${j.op}.</span></p>` : ""}${cur ? (filed ? go("Avizul a venit") + end(`<button type="button" class="dx-btn" data-say="lista actelor cerute">Mai cer acte</button><button type="button" class="dx-btn" data-say="motivul refuzului">Au refuzat</button>`) : `<div class="jp-go"><button type="button" class="dx-btn" disabled>Depune cererea</button></div>`) : ""}`;
      return filed && !done ? at + papers : papers + at; // what is still open comes first
    }
    if (k === "order") return `${rows([[done, `${j.panels} panouri Phono Solar 460 W`, ""], [done, "Invertor Deye", ""], ...(j.batt ? [[done, `Baterie Deye, ${j.batt} kWh`, ""]] : []), [done, "Prinderi K2 pentru țiglă", ""]])}${done ? `<p>Comandat pe ${j.at.order}.</p>` : go("Echipamentul e comandat") + end(`<button type="button" class="dx-btn" data-say="lista ca fișier">Descarcă lista</button>`)}`;
    if (k === "install") return `${v.length && !done ? `<p>${v.filter((x) => x.what === "Montaj").map((x) => `<b>${when(x)}</b>, ${CREWS[x.crew].name}${x.note ? `. ${x.note}` : ""}`).join("<br>")}</p>` : ""}<h4>Pe șantier<span>${done ? 8 : j.checks || 0} din 8</span></h4><ul class="jp-checks">${CHECKS.map((c, i) => { const ok = done || i < (j.checks || 0); return `<li><button type="button" data-act="check" data-i="${i}" aria-pressed="${ok}"${cur ? "" : " disabled"}><i>${ok ? ico("check", 14) : ""}</i>${c}</button></li>`; }).join("")}</ul>${willBill}${go("Sistemul e montat") + end(v.length ? "" : `<button type="button" class="dx-btn" data-act="plan">Planifică montajul</button>`)}`;
    if (k === "grid") return `${rows([[done, "Contorul bidirecțional", done ? "" : cur ? `la ${j.op}, de obicei până la 14 zile` : ""], [done, "Contractul de prosumator", "semnat cu furnizorul"]])}${willBill}${go("Sistemul e racordat") + end()}`;
    return `${rows([[done || j.checks === 8, "Fișa de șantier", "8 verificări"], [done, "Dosarul de predare", "garanții, scheme, date de acces"], [done, "Semnătura clientului", ""]])}${go("Am predat lucrarea") + end(`<button type="button" class="dx-btn" data-say="dosarul de predare">Vezi dosarul de predare</button>`)}`;
  }
  function jobPage(j, { back = "Lucrări", side = false } = {}) {
    const t = turn(j), k = S.step || (j.step === "done" ? "commission" : j.step), got = j.pays.filter((p) => p.st === "paid").reduce((a, p) => a + p.sum, 0), v = visitsOf(j), at = STEPS.findIndex((s) => s[0] === k), n = STEPS.filter(([s]) => j.at[s]).length;
    const st = { paid: (p) => `încasată pe ${p.on}`, due: (p) => `scadentă ${soon(p.n)}`, late: (p) => `întârziată de ${zile(p.n)}`, todo: (p) => `se emite ${p.w}` };
    return `<article class="jp${side ? " in-side" : ""}" data-id="${j.id}"><header class="jp-band on-deep"><div class="jp-pic${j.place ? "" : " none"}"><div class="jp-cut"><div class="jp-sat"></div></div>${j.place && !j.place.exact ? `<p class="cp-where">Știm doar strada<button type="button" data-say="harta, ca să marchezi casa">Marchează casa</button></p>` : ""}<span class="cp-credit">Imagini Esri, Maxar</span></div><div class="jp-in"><div class="jp-bar"><button type="button" class="jp-back" data-act="back">${ico(side ? "x" : "chevron-left", 19)}${side ? `<span class="sr">Închide</span>` : back}</button><button type="button" class="jp-off" data-say="oferta semnată">Oferta</button></div>
      <h2 tabindex="-1">${esc(full(j))}</h2><p>${esc(j.who)}, ${esc(j.addr || "")}${j.phone ? ` <a href="tel:${j.phone.replace(/ /g, "")}" data-act="call">${j.phone.replace(/ /g, "\u00a0")}</a>` : ""}</p>
      <dl><div><dt>Preț</dt><dd>${nb(lei(j.price))}</dd></div><div><dt>Încasat</dt><dd>${nb(lei(got))}</dd></div><div><dt>Sistem</dt><dd>${nb(`${j.kw} kW`)}</dd></div>${v[0] ? `<div><dt>Următoarea vizită</dt><dd>${when(v[0])}</dd></div>` : ""}</dl></div></header>
      <nav class="jp-steps" aria-label="Pașii lucrării">${STEPS.map(([s, , short], i) => `<button type="button" data-step="${s}" class="${j.at[s] ? "ok" : ""}${j.step === s ? " cur" : ""}" aria-pressed="${s === k}"><i>${j.at[s] ? ico("check", 14) : i + 1}</i><span>${short}</span></button>`).join("")}</nav>
      <div class="jp-two"><section class="jp-main"><h3>${nameOf(k)}<small>${j.at[k] ? `făcut pe ${j.at[k]}` : j.step === k ? { you: "e rândul tău", operator: "la operator", client: "la client", plan: "planificat" }[t.who] || "" : `pasul ${at + 1} din 7`}</small></h3>${step(j, k)}</section>
      <aside><section><h3>Bani</h3><ul class="jp-money">${j.pays.map((p) => `<li class="p-${p.st}"><i style="--p:${p.p}%"></i><b>${nb(lei(p.sum))}</b><small>${st[p.st](p)}</small>${p.proof ? `<div class="lu-acts">${b("Marchează încasată", "paid", "primary", "check")}${b("Vezi dovada", "proof")}</div>` : ""}</li>`).join("")}</ul></section>
      <section><h3>Vizite<button type="button" class="ct-link" data-act="plan">Planifică</button></h3>${v.length ? `<ul class="jp-visits">${v.map((x) => `<li><b>${x.d === 0 ? "Azi" : x.d === 1 ? "Mâine" : WEEK[x.d]}, ${x.from}</b><span>${x.what}, ${CREWS[x.crew].name}</span></li>`).join("")}</ul>` : `<p class="lu-nil">Nicio vizită planificată.</p>`}</section></aside></div><p class="sr" role="status">${n} din 7 pași făcuți</p></article>`;
  }

  /* ---- what a press does: the job moves on, the line below says so, "Anulează" puts it back */
  let paint = () => {};
  function record(text, change) {
    const was = structuredClone({ jobs: S.jobs, visits: S.visits, got: S.got, gotN: S.gotN, step: S.step }); change(); S.ask = null; paint({ focus: true });
    say(text, () => { Object.assign(S, was); paint({ focus: true }); });
  }
  const bills = (j) => { const p = { install: j.pays[1], grid: j.pays[2] }[j.step]; return p && p.st === "todo" ? p : null; };
  function forward(j) {
    const p = bills(j), was = nameOf(j.step);
    record(p ? `${was}: gata. Factura de ${lei(p.sum)} e la client.` : `${was}: gata, la ${full(j)}.`, () => {
      j.at[j.step] = "28 dec."; if (p) Object.assign(p, { st: "due", n: 7, on: "4 ian.", no: "STC-2026-0016" }); if (j.step === "install") { j.checks = 8; S.visits = S.visits.filter((v) => v.job !== j.id || v.what !== "Montaj"); }
      j.step = ORDER.find((s) => !j.at[s]) || "done"; j.since = 0; j.filed = j.filed || "28 dec."; S.step = null;
    });
  }
  function pay(j) {
    const p = late(j) || due(j); if (!p) return;
    record(`${lei(p.sum)} încasați de la ${j.name}.`, () => { p.st = "paid"; p.on = "28 dec."; p.proof = false; S.got = (S.got || 0) + p.sum; S.gotN = (S.gotN || 0) + 1; if (j.step === "deposit") { j.at.deposit = "28 dec."; j.step = ORDER.find((s) => !j.at[s]); j.since = 0; S.step = null; } });
  }
  function dialog() {
    const a = S.ask, el = document.querySelector(".lu-ask"); if (el) el.remove(); if (!a) return;
    const j = get(a.id), o = document.createElement("div"); o.className = "overlay lu-ask";
    const opt = (l, on) => l.map(([v, t]) => `<option value="${v}"${v === on ? " selected" : ""}>${esc(t)}</option>`).join("");
    o.innerHTML = `<form class="modal" role="dialog" aria-modal="true" aria-labelledby="lu-h">${a.kind === "bill" ? `<h4 id="lu-h">${j.step === "install" ? "Sistemul e montat?" : "Sistemul e racordat?"}</h4><p class="sub">Clientul primește acum factura de <b>${nb(lei(bills(j).sum))}</b>, cu 7\u00a0zile pentru plată.</p>` : `<h4 id="lu-h">Planifică o vizită</h4><div class="lu-form"><label>Lucrarea<select name="job">${opt(live().map((x) => [x.id, full(x)]), a.id || live()[0]?.id)}</select></label><label>Ziua<select name="d">${opt(WEEK.map((w, i) => [String(i), i === 0 ? `azi, ${w}` : w]), String(a.d ?? 1))}</select></label><label>Ora<input name="from" type="time" value="09:00" required></label><label>Echipa<select name="crew">${opt(Object.entries(CREWS).map(([k, c]) => [k, `${c.name}: ${c.who}`]), a.crew || "A")}</select></label></div>`}<div class="modal-acts"><button type="button" class="dx-btn" data-act="no-ask">Înapoi</button><button class="dx-new">${a.kind === "bill" ? "Da, emite factura" : "Pune în calendar"}</button></div></form>`;
    document.querySelector(".app").append(o); const f = o.firstChild; f.querySelector(a.kind === "bill" ? "[data-act]" : "select").focus();
    f.onsubmit = (e) => { e.preventDefault(); const g = Object.fromEntries(new FormData(f)); if (a.kind === "bill") { forward(j); return; } const x = get(g.job); record(`Vizită la ${x.name}, ${when({ d: +g.d, from: g.from })}, cu ${CREWS[g.crew].name}.`, () => S.visits.push({ d: +g.d, from: g.from, job: x.id, crew: g.crew, what: x.step === "commission" ? "Predare" : "Montaj" })); };
    o.onclick = (e) => { if (e.target === o || e.target.closest("[data-act='no-ask']")) { S.ask = null; dialog(); back?.focus?.(); } };
  }
  let back = null; const ask = (a) => { back = document.activeElement; S.ask = a; dialog(); };

  function mount({ root, wrap, side, list, inSide = false }) {
    const go = (h, push = true) => { if (push) history.pushState({ lu: 1 }, "", h ? `#${h}` : location.pathname + location.search); read(); };
    let from = null, top = 0;
    function read(focus = true) { const h = decodeURIComponent(location.hash.slice(1)), was = S.open; S.view = h === "cash" ? "cash" : S.view === "cash" && get(h) && !inSide ? S.view : get(h) && S.view === "cash" ? "cash" : "jobs"; S.open = get(h) ? h : null; if (S.open !== was) S.step = null; paint({ opened: S.open !== was, focus }); }
    let drawn = "";
    paint = (how = {}) => {
      dialog(); const j = get(S.open), sidey = inSide && !small.matches, roll = side.querySelector(".jp-roll")?.scrollTop || 0; wrap.innerHTML = `<div class="lu-in">${head()}${!S.jobs.length ? none() : S.view === "cash" ? cash() : list()}</div>`;
      const was = root.classList.contains("open"); root.classList.toggle("open", Boolean(j)); wrap.inert = Boolean(j) && !sidey; side.inert = !j;
      if (j) {
        side.innerHTML = `<div class="jp-roll">${jobPage(j, { side: sidey, back: S.view === "cash" ? "Încasări" : "Lucrări" })}</div>`; const box = side.querySelector(".jp-sat");
        if (j.place) requestAnimationFrame(() => box.isConnected && window.HOUSE.house(box, j.place, { z: 17, scale: 1.3, fx: 0.5, fy: 0.5 }));
        side.querySelector(".jp-roll").scrollTop = how.opened ? 0 : roll; if (small.matches && how.opened && !was) { top = scrollY; } if (how.focus && (how.opened || drawn !== j.id + j.step)) side.querySelector("h2").focus({ preventScroll: true });
        const c = side.querySelector(".jp-steps [aria-pressed=true]"), n = c?.parentElement; if (n) n.scrollLeft = c.offsetLeft - (n.clientWidth - c.offsetWidth) / 2; drawn = j.id + j.step;
      } else { side.innerHTML = ""; if (was) { if (small.matches) scrollTo(0, top); (wrap.querySelector(`[data-open="${from}"]`) || wrap.querySelector("h1"))?.focus?.({ preventScroll: true }); } }
    };
    const none = () => `<section class="lu-none"><h2>Prima lucrare apare aici când un client semnează</h2><ol>${[["Clientul semnează", "Oferta devine lucrare, iar factura de avans pleacă la client."], ["Vezi cine are de făcut", "Tu, operatorul sau clientul, și de câte zile."], ["Echipele știu unde merg", "Fiecare vizită e în calendar, cu fișa de șantier pe telefon."]].map(([a, t], i) => `<li><i>${i + 1}</i><b>${a}</b><span>${t}</span></li>`).join("")}</ol><button type="button" class="dx-btn" data-say="Oferte">Vezi ofertele</button></section>`;
    root.addEventListener("click", (e) => {
      const on = (s) => e.target.closest(s); let x;
      if ((x = on("[data-view]"))) { if ((S.view === "cash") !== (x.dataset.view === "cash")) { S.view = "jobs"; go(x.dataset.view === "cash" ? "cash" : ""); root.querySelector(`[data-view="${x.dataset.view}"]`)?.focus(); } return; }
      if ((x = on("[data-step]"))) { S.step = x.dataset.step; paint(); side.querySelector(`[data-step="${S.step}"]`)?.focus({ preventScroll: true }); return; }
      if ((x = on("[data-say]"))) { say(`În Studio, aici se deschide ${x.dataset.say}.`); return; }
      if ((x = on("[data-week]"))) { S.week = !S.week; paint(); wrap.querySelector("[data-week]")?.focus({ preventScroll: true }); return; }
      if ((x = on("[data-ended]"))) { S.ended = !S.ended; paint(); wrap.querySelector("[data-ended]")?.focus(); return; }
      if ((x = on("[data-act]"))) {
        const a = x.dataset.act, j = get(x.closest("[data-id]")?.dataset.id); if (x.tagName === "A") e.preventDefault();
        if (a === "back") { if (history.state?.lu) history.back(); else { S.open = null; history.replaceState(null, "", location.pathname + location.search); read(); } return; }
        if (a === "plan") { ask({ kind: "visit", id: j?.id, d: x.dataset.d != null ? +x.dataset.d : undefined, crew: x.dataset.crew }); return; }
        if (!j) return;
        if (a === "open") { from = j.id; go(j.id); } else if (a === "next") { if (bills(j)) ask({ kind: "bill", id: j.id }); else forward(j); } else if (a === "paid") pay(j);
        else if (a === "check") { const i = +x.dataset.i; j.checks = i < j.checks ? i : i + 1; paint(); side.querySelector(`[data-i="${i}"]`)?.focus({ preventScroll: true }); }
        else if (a === "paper") record("Mesajul e pregătit. În desen, actul apare ca primit.", () => { j.papers += 1; if (j.papers === 6) { j.filed = "28 dec."; j.since = 0; } });
        else if (a === "call") say(`Se formează ${j.phone}.`); else if (a === "proof") say("În Studio, aici se deschide dovada trimisă de client."); else if (a === "link") say("În Studio, aici se deschide WhatsApp, cu linkul de plată scris."); else if (a === "remind") say("În Studio, aici se deschide WhatsApp, cu reamintirea scrisă.");
        return;
      }
      if ((x = on("[data-open]")) || (!e.target.closest("button, a, select") && (x = on("[data-card]")))) { from = x.dataset.open || x.dataset.card; go(from); }
    });
    window.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (S.ask) { S.ask = null; dialog(); back?.focus?.(); } else if (S.open && !small.matches) side.querySelector("[data-act=back]")?.click(); });
    window.addEventListener("popstate", () => read()); small.addEventListener("change", () => paint());
    window.SHELL.ready.then(() => { read(false); root.classList.add("ready"); });
    return { paint: () => paint(), go };
  }
  window.LU = { S, D, turn, line, track, tile, live, ended, full, week, crews, nameOf, mount, record, ask, bills, forward, get, day };
})();
