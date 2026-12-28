// Drawing only. What both drawings of the offer editor share: the three example offers, the figures (Studio's own calculation,
// editor-calc.js, run again at every key), the fields of the five steps, and the offer as the client sees it.
(() => {
  const { ico, esc, nb } = window.CLIENT, { calc, check, season, X } = window.CALC, day = new URLSearchParams(location.search).get("day") || "";
  const INV = [["Deye SUN-5K-SG04LP1-EU", "5 kW hybrid", 690, "Invertor hibrid, 5 kW", 5, 10], ["Deye SUN-6K-SG04LP3", "6 kW hybrid", 820, "Invertor hibrid, 6 kW", 6, 10], ["Huawei SUN2000-10KTL-M1", "10 kW", 980, "Invertor, 10 kW", 10, 10]];
  const TOWNS = [["Durlești, Chișinău", 47.0178, 28.763], ["Hîncești", 46.8296, 28.5906], ["Orhei", 47.3849, 28.8245], ["Cahul", 45.9042, 28.1994], ["Bălți", 47.7617, 27.9289], ["Strășeni", 47.1406, 28.6103]];
  const base = { phone: "", email: "", addr: "", place: null, kw: 0, inv: 0, batt: false, battKwh: 10, cons: 0, tariff: 3.564, yield: 1222, price: 0, notes: "", owner: "Elena Vasilache", follow: "", intro: "", monthly: false, twice: false, remind: true, sent: "", valid: "", news: "" };
  const DAYS = {
    "": { title: "Vila Popescu, Chișinău", client: "Ion Popescu", phone: "+373 60 000 004", addr: "Str. Cartușa 45, Durlești, Chișinău", place: { lat: 47.02194, lon: 28.75955, exact: true, roof: "popescu" }, kw: 6, batt: true, cons: 4800, sent: "16 decembrie", valid: "15 ianuarie 2027", news: "A deschis oferta de 4 ori, ultima oară ieri" },
    draft: { title: "Casa Ciobanu, Hîncești", client: "Mihai Ciobanu", phone: "+373 60 000 009", addr: "Hîncești", place: { lat: 46.8296, lon: 28.5906 }, kw: 5, cons: 5400, news: "Ciornă de 5 zile" },
    new: { title: "Maria Rotaru", client: "Maria Rotaru", news: "Ofertă nouă" },
  };
  const S = { ...base, ...DAYS[day in DAYS ? day : ""], step: "client", changed: [] };

  /* ---- numbers the way Studio writes them in Romanian */
  const num = (v, d = 0) => Number(v || 0).toLocaleString("ro-RO", { minimumFractionDigits: d, maximumFractionDigits: d }), lei = (v) => `${num(Math.round(v))}\u00a0lei`, yrs = (v) => (v == null ? "peste 25 de ani" : `${num(v, 1)}\u00a0ani`);
  const many = (n, one, few, de) => (n === 1 ? one : n % 100 > 0 && n % 100 < 20 ? `${num(n)}\u00a0${few}` : `${num(n)}\u00a0de\u00a0${de || few}`), read = (s) => { const t = String(s).trim().replace(/\s/g, ""); const v = Number(/,/.test(t) ? t.replace(/\./g, "").replace(",", ".") : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t); return Number.isFinite(v) && v > 0 ? v : 0; };

  /** Everything the page prints, from what is typed. */
  function fig() {
    const n = S.kw ? Math.max(1, Math.round((S.kw * 1000) / 460)) : 0, inv = INV[S.inv], packs = S.batt ? Math.max(1, Math.round(S.battKwh / 5.12)) : 0;
    const bom = n ? [{ kind: "panel", brand: "Phono Solar", model: "PS460L8GF-16/QNH", spec: "460 W", qty: n, unit_price: 72, type: "Panouri, 460 W" }, { kind: "inverter", brand: inv[0].split(" ")[0], model: inv[0].split(" ").slice(1).join(" "), spec: inv[1], qty: 1, unit_price: inv[2], type: inv[3] },
      ...(packs ? [{ kind: "battery", brand: "Deye", model: "SE-G5.1Pro", spec: "5.12 kWh LiFePO₄", qty: packs, unit_price: 1290, type: "Baterie, 5,12 kWh" }] : []), { kind: "mounting", brand: "K2 Systems", model: "SingleRail 48", spec: "roof, tile hooks", qty: Math.ceil(n / 2.2), unit_price: 60, type: "Montaj, cârlige pentru țiglă" }] : [];
    const own = bom.reduce((s, l) => s + l.qty * l.unit_price * X, 0), at = { kw: S.kw, batt: S.batt, battKwh: S.batt ? S.battKwh : 0, cons: S.cons || 1, tariff: S.tariff, yield: S.yield };
    if (!n) return { ok: false, n, bom, own: 0, checks: [], fit: S.cons ? Math.max(2, Math.round(S.cons / S.yield)) : 0 };
    const r = calc({ ...at, price: S.price }), std = S.price ? calc({ ...at, price: 0 }).mid.cost : r.mid.cost, checks = check(bom, S.kw, S.batt ? S.battKwh : 0, S.cons);
    return { ok: true, full: S.cons > 0, n, bom, own, std, ...r.mid, low: r.low, high: r.high, margin: r.mid.cost - own, checks, bad: checks.filter((c) => !c.ok), fit: S.cons ? Math.max(2, Math.round(S.cons / S.yield)) : 0, used: Math.min(S.cons, r.mid.self * r.mid.prod) };
  }

  /* ---- the five steps: what each holds, in one line, and what it still waits for */
  const STEPS = [["client", "Client și casa", "user"], ["consum", "Consum", "zap"], ["sistem", "Sistem", "sun"], ["pret", "Preț", "receipt-text"], ["oferta", "Trimitere", "send"]];
  const need = (k, f) => ({ client: !S.addr ? "Scrie adresa" : !S.place?.exact ? "Marchează casa" : "", consum: S.cons ? "" : "Scrie consumul", sistem: f.ok ? (f.bad.length ? "De verificat" : "") : "Alege puterea", pret: f.ok ? "" : "Vine din sistem", oferta: S.sent ? "" : "Netrimisă" })[k];
  const must = (k, f) => ({ client: !S.addr, consum: !S.cons, sistem: !f.ok, pret: false, oferta: false })[k];
  const sums = (k, f) => ({ client: [S.client, S.addr].filter(Boolean).join(", ") || "Nume, adresă, casa", consum: S.cons ? `${num(S.cons)}\u00a0kWh pe an, ${num(S.tariff, 2)}\u00a0lei pe kWh` : "Câți kWh pe an și la ce preț", sistem: f.ok ? `${many(f.n, "Un panou", "panouri")}, ${num(S.kw, S.kw % 1 ? 1 : 0)}\u00a0kW${S.batt ? `, baterie de ${num(S.battKwh, S.battKwh % 1 ? 1 : 0)}\u00a0kWh` : ", fără baterie"}` : "Panouri, invertor, baterie", pret: f.ok ? `${lei(f.cost)}, marja ta ${lei(f.margin)}` : "Prețul și marja ta", oferta: S.sent ? `Trimisă pe ${S.sent}, valabilă până pe ${S.valid}` : "Pe WhatsApp, Viber sau e-mail" })[k];
  const next = (f) => STEPS.map(([k]) => k).find((k) => must(k, f)) || "oferta";

  /* ---- fields */
  const fld = (label, inner, hint = "", cls = "") => `<div class="ef ${cls}"><label>${label}</label>${inner}${hint ? `<p class="ef-h">${hint}</p>` : ""}</div>`;
  const inp = (k, v, o = {}) => `<span class="ef-in${o.unit ? " u" : ""}"><input id="f-${k}" data-f="${k}" value="${esc(v)}" autocomplete="off"${o.mode ? ` inputmode="${o.mode}"` : ""}${o.type ? ` type="${o.type}"` : ""}${o.ph ? ` placeholder="${esc(o.ph)}"` : ""}${o.more || ""}>${o.unit ? `<em>${o.unit}</em>` : ""}</span>`;
  const F = (label, k, v, o = {}, hint = "", cls = "") => fld(label, inp(k, v, o), hint, cls).replace("<label>", `<label for="f-${k}">`);
  const fold = (t, s, inner) => `<details class="ed-fold"><summary><span><b>${t}</b><small>${s}</small></span>${ico("chevron-down", 18)}</summary><div>${inner}</div></details>`, same = "<p class=\"ef-h\">Aici rămân câmpurile de azi, neschimbate.</p>";
  const sw = (k, t, s) => `<div class="ed-sw"><span id="sw-${k}"><b>${t}</b><small>${s}</small></span><button type="button" role="switch" aria-checked="${S[k]}" aria-labelledby="sw-${k}" data-sw="${k}"></button></div>`;
  const live = (k) => `<span data-l="${k}"></span>`, btn = (t, i, a, cls = "") => `<button type="button" class="dx-btn ${cls}" data-do="${a}">${i ? ico(i, 16) : ""}${t}</button>`;

  /** The chart of the money, year by year: the expected line, with the careful and the good case as the band around it. */
  function chart(f) {
    const box = document.querySelector('[data-l="chart"]'), W = Math.max(280, Math.round(box?.parentNode.clientWidth ? box.parentNode.clientWidth - 40 : 600)), H = 218, L = 58, R = 12, T = 22, B = 26, from = (r) => [-f.cost, ...r]; f = { ...f, rows: from(f.rows), low: { rows: from(f.low.rows) }, high: { rows: from(f.high.rows) } };
    const n = f.rows.length - 1, lo = Math.min(...f.rows, ...f.low.rows), hi = Math.max(...f.high.rows), step = [5e4, 1e5, 2e5, 4e5, 8e5, 2e6, 5e6, 2e7].find((s) => (hi - lo) / s < 5) || 1e8, a = Math.floor(lo / step) * step, z = Math.ceil(hi / step) * step;
    const x = (i) => L + ((W - L - R) * i) / n, y = (v) => T + ((H - T - B) * (z - v)) / (z - a), path = (r) => r.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`), ticks = []; for (let v = a; v <= z + 1; v += step) ticks.push(v);
    const p = f.pay, px = p != null && p <= n ? x(p) : null, left = px != null && px > W * 0.62;
    return `<svg class="ed-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Câștigul adunat pe 25 de ani: sistemul s-a plătit în ${yrs(p)}">${ticks.map((v) => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="${v === 0 ? "zero" : "grid"}"/><text x="${L - 9}" y="${y(v) + 4}" text-anchor="end">${v === 0 ? "0" : Math.abs(v) >= 1e6 ? `${num(v / 1e6, v % 1e6 ? 1 : 0)} mil.` : `${num(v / 1000)} mii`}</text>`).join("")}
      <polygon class="band" points="${[...path(f.high.rows), ...path(f.low.rows).reverse()].join(" ")}"/><polyline class="line" points="${path(f.rows).join(" ")}"/>${[0, 5, 10, 15, 20, 25].map((i) => `<text x="${x(i)}" y="${H - 6}" text-anchor="${i === 0 ? "start" : i === n ? "end" : "middle"}">${i ? i : "azi"}</text>`).join("")}
      ${px != null ? `<line class="at" x1="${px}" x2="${px}" y1="${T}" y2="${y(0)}"/><circle cx="${px}" cy="${y(0)}" r="5"/><text class="lab" x="${px + (left ? -9 : 9)}" y="${T + 6}" text-anchor="${left ? "end" : "start"}">plătit în ${yrs(p)}</text>` : ""}</svg>`;
  }

  const FIELDS = {
    client: () => `<div class="ed-g"><h3>Clientul</h3><div class="ed-2">${F("Nume", "client", S.client, { ph: "Numele clientului" })}${F("Telefon", "phone", S.phone, { type: "tel", ph: "+373" })}</div>${F("E-mail", "email", S.email, { type: "email", ph: "Nu e obligatoriu" })}</div>
      <div class="ed-g"><h3>Casa</h3><div class="ed-addr">${F("Adresa", "addr", S.addr, { ph: "Stradă, număr, localitate", more: ' role="combobox" aria-expanded="false" aria-controls="ed-sug"' })}<ul id="ed-sug" role="listbox" aria-label="Adrese găsite" hidden></ul></div><div data-l="house"></div></div>
      ${fold("Notițe și responsabil", "Doar pentru firma ta", `${fld("Notițe", `<textarea id="f-notes" data-f="notes" rows="3" placeholder="Vrea baterie, de sunat joi">${esc(S.notes)}</textarea>`).replace("<label>", '<label for="f-notes">')}<div class="ed-2">${fld("Responsabil", `<select id="f-owner" data-f="owner">${["Elena Vasilache", "Andrei Mocanu", "Radu Cebanu"].map((n) => `<option${n === S.owner ? " selected" : ""}>${n}</option>`).join("")}</select>`).replace("<label>", '<label for="f-owner">')}${F("De revenit pe", "follow", S.follow, { type: "date" })}</div>`)}${fold("Vizita tehnică", "Acoperiș, umbrire, tablou și poze", same)}${fold("Țara și moneda", "Moldova, lei", same)}`,
    consum: () => `<div class="ed-g"><h3>Cât curent folosește</h3>${F("Consum pe an", "cons", S.cons ? num(S.cons) : "", { mode: "numeric", unit: "kWh", ph: "4.800" }, live("bill"), "big")}${sw("monthly", "Scriu consumul lună de lună", "12 valori de pe facturi, în locul celei anuale")}</div>
      <div class="ed-g"><h3>Cât plătește pentru el</h3>${F("Prețul curentului", "tariff", num(S.tariff, 2), { mode: "decimal", unit: "lei pe kWh" }, "Cu TVA, ca pe factură.", "big")}${sw("twice", "Preț diferit ziua și noaptea", "Clientul are contor cu două zone")}</div>`,
    sistem: () => `<div class="ed-g"><h3>Puterea</h3><div class="ed-kw"><button type="button" data-kw="-1" aria-label="Mai puțin cu 1 kW">${ico("minus", 20)}</button>${inp("kw", S.kw ? num(S.kw, S.kw % 1 ? 1 : 0) : "", { mode: "decimal", unit: "kW", ph: "0", more: ' aria-label="Puterea, în kW"' })}<button type="button" data-kw="1" aria-label="Mai mult cu 1 kW">${ico("plus", 20)}</button></div><p class="ef-h">${live("panels")}</p><div data-l="fit"></div></div>
      <div class="ed-g"><h3>Bateria</h3><div class="ed-seg" role="group" aria-label="Bateria"><button type="button" data-batt="0" aria-pressed="${!S.batt}">Fără baterie</button><button type="button" data-batt="1" aria-pressed="${S.batt}">Cu baterie</button></div><div data-l="batt"></div></div>
      <div class="ed-g"><div class="ed-gh"><h3>Echipamente</h3>${btn("Alege din listă", "plus", "list")}</div><div data-l="bom"></div></div><div data-l="checks"></div>${fold("Producția", "1.222 kWh pe an pentru fiecare kW, după soarele de la adresă (PVGIS)", same)}`,
    pret: () => `<div data-l="price"></div><div class="ed-g"><h3>Când își scoate banii</h3><p class="ef-h">${live("pay")}</p><div data-l="chart"></div></div>
      <div class="ed-g"><div class="ed-gh"><h3>O variantă de comparat</h3>${btn("Adaugă", "plus", "option")}</div><p class="ef-h">De exemplu fără baterie. Clientul le vede una lângă alta.</p></div>${fold("Mai multe cifre", "Pentru bancă, rata clientului, vânzarea surplusului", same)}`,
    oferta: () => `<div class="ed-g"><h3>Câteva rânduri de la tine</h3><textarea id="f-intro" data-f="intro" rows="4" maxlength="600" aria-label="Câteva rânduri de la tine" placeholder="Vă mulțumim că ne-ați arătat acoperișul. Cum am discutat, sistemul acoperă și boilerul.">${esc(S.intro)}</textarea><p class="ef-h">Apar sus, în locul frazei obișnuite.</p></div><div data-l="send"></div>
      ${S.sent ? `<div class="ed-g"><h3>Ce s-a întâmplat</h3><ol class="ed-story"><li><span>ieri</span>A deschis oferta, de 4 ori până acum</li><li><span>16 dec.</span>Oferta a fost trimisă</li><li><span>15 dec.</span>Oferta a fost creată</li></ol></div>` : ""}<div class="ed-g">${sw("remind", "Reamintiri automate", "Clientul primește un mesaj dacă nu răspunde")}</div>`,
  };

  /** The parts of the open step that follow the figures. */
  const PARTS = {
    house: () => (!S.addr ? "" : S.place?.exact ? `<div class="ed-note ok">${ico("house", 20)}<p><b>Acoperișul e desenat</b><small>Pe el sunt 13 panouri</small></p>${btn("Schimbă", "", "roof")}</div>` : `<div class="ed-note">${ico("map-pin", 20)}<p><b>Știm doar zona</b><small>Arată casa pe hartă și clientul își vede acoperișul în ofertă</small></p>${btn("Marchează casa", "", "mark", "primary")}</div>`) + (S.place?.exact ? `<div class="ed-note">${ico("image", 20)}<p><b>Ai o fotografie a acoperișului?</b><small>Intră în ofertă în locul imaginii din satelit</small></p>${btn("Adaugă", "", "photo")}</div>` : ""),
    bill: () => (S.cons ? `Cam ${num(S.cons / 12)}\u00a0kWh și ${lei((S.cons / 12) * S.tariff)} pe lună.` : "E pe factură. Dacă are doar o lună, înmulțește cu 12."),
    panels: (f) => (f.ok ? `${many(f.n, "Un panou", "panouri")} de 460\u00a0W. Produc ${num(f.prod)}\u00a0kWh pe an.` : "Scrie puterea, iar panourile se numără singure."),
    fit: (f) => (f.fit && (S.kw < f.fit * 0.8 || S.kw > f.fit * 1.75) ? `<div class="ed-note">${ico("sun", 20)}<p><b>${num(f.fit)}\u00a0kW ar acoperi consumul</b><small>${num(S.cons)}\u00a0kWh pe an</small></p>${btn(`Pune ${num(f.fit)}\u00a0kW`, "", "fit")}</div>` : ""),
    batt: () => (S.batt ? `<div class="ed-row">${F("Capacitate", "battKwh", num(S.battKwh, S.battKwh % 1 ? 1 : 0), { mode: "decimal", unit: "kWh" })}</div>` : ""),
    bom: (f) => (f.ok ? `<ul class="ed-bom">${f.bom.map((l) => `<li><p>${l.kind === "inverter" ? `<select data-f="inv" aria-label="Invertorul">${INV.map((v, i) => `<option value="${i}"${i === S.inv ? " selected" : ""}>${v[0]}</option>`).join("")}</select>` : `<b>${l.brand} ${l.model}</b>`}<small>${l.type}</small></p><span>${l.qty}</span><em>${lei(l.qty * l.unit_price * X)}</em></li>`).join("")}</ul><p class="ed-sum"><span>Te costă, fără manoperă</span><b>${lei(f.own)}</b></p>` : `<p class="ef-h">Se completează după putere.</p>`),
    checks: (f) => (!f.ok ? "" : `<details class="ed-check${f.bad.length ? " bad" : ""}"${f.bad.length ? " open" : ""}><summary>${ico(f.bad.length ? "wrench" : "list-checks", 20)}<b>${f.bad.length ? `${f.bad.length === 1 ? "O verificare cere" : `${f.bad.length} verificări cer`} atenție` : `Toate cele ${f.checks.length} verificări tehnice trec`}</b>${ico("chevron-down", 18)}</summary><ul>${f.checks.map((c) => `<li class="${c.ok ? "" : "bad"}"><p><b>${esc(c.label)}</b><small>${esc(c.warn || c.detail)}</small></p><em>${esc(c.value)}</em></li>`).join("")}</ul></details>`),
    price: (f) => (!f.ok ? `<div class="ed-g"><h3>Prețul ofertei</h3><p class="ef-h">Apare după ce alegi puterea sistemului.</p></div>` : `<div class="ed-g">${fld("Prețul ofertei, totul inclus, cu TVA", inp("price", num(Math.round(f.cost)), { mode: "numeric", unit: "lei" }), "", "big").replace("<label>", '<label for="f-price">')}<div data-l="std"></div><div class="ed-margin">${live("margin")}</div></div>`),
    std: (f) => (S.price && Math.abs(S.price - f.std) > 1 ? `<p class="ef-h">La prețurile din Setări ar fi ${lei(f.std)}. <button type="button" class="ct-link" data-do="std">Revino la el</button></p>` : `<p class="ef-h">Din Setări: 20.790\u00a0lei pe kW${S.batt ? " și bateria" : ""}. Îl poți schimba doar aici.</p>`),
    margin: (f) => `<span><b>${lei(Math.abs(f.margin))}</b> ${f.margin < 0 ? "sub costul echipamentelor" : `rămân după echipamente, ${num((100 * f.margin) / f.cost)}% din preț`}</span><small>Doar tu vezi asta. Manopera nu e scăzută.</small>`,
    pay: (f) => (!f.ok ? "Apare după ce alegi sistemul." : !S.cons ? "Apare după ce scrii consumul." : `În ${yrs(f.pay)}. Între ${num(f.high.pay, 1)} și ${yrs(f.low.pay)}, după cum merg soarele și prețul curentului.`),
    chart: (f) => (f.ok && S.cons ? chart(f) : ""),
    send: (f) => `<div class="ed-g"><h3>${S.sent ? (S.changed.length ? "Trimite versiunea nouă" : "Trimite din nou linkul") : "Trimite oferta"}</h3>${next(f) !== "oferta" ? `<p class="ef-h">Mai întâi: ${{ client: "adresa", consum: "consumul", sistem: "sistemul", pret: "prețul" }[next(f)]}.</p>` : `<div class="ed-send">${S.phone ? btn("WhatsApp", "message-circle", "send") + btn("Viber", "viber", "send") : ""}${btn("E-mail", "mail", "send")}${btn("Copiază linkul", "copy", "copy")}</div>`}</div>`,
  };

  /* ---- the offer, as the client's page shows it. Always light and always formal: it is the client's */
  const gap = (t) => `<i class="cl-gap">${t}</i>`, part = (k, name, inner, cls = "") => `<section class="cl-part ${cls}" data-part="${k}" data-name="${name}">${inner}</section>`;
  function offer(f) {
    const v = (k, t, miss) => (t ? `<b data-v="${k}">${t}</b>` : gap(miss)), pay = f.ok && S.cons, max = f.ok ? Math.max(...season) * (f.prod / season.reduce((a, b) => a + b)) : 0, tall = Math.max(max, S.cons / 12) || 1, one = f.ok ? f.prod / season.reduce((a, b) => a + b) : 0;
    return `<div class="cl">${part("oferta", "Mesajul tău", `<div class="cl-firm"><i>SC</i><p><b>SolarTech Chișinău</b><small>Elena Vasilache, +373 79 918 402</small></p></div>
      <img src="/landing/v15/photo/bldg-700.webp" width="700" height="525" alt=""><h2 data-v="title">${esc(S.title)}</h2><p class="cl-intro" data-v="intro">${S.intro ? esc(S.intro) : "Propunem un sistem fotovoltaic adaptat consumului și caracteristicilor proprietății dumneavoastră."}</p>`)}
      ${part("client", "Clientul", `<p class="cl-for">Pregătită pentru <span data-v="for">${esc([S.client || "client", S.addr].filter(Boolean).join(", "))}</span></p>`, "thin")}
      ${part("sistem", "Sistemul", `<dl class="cl-four"><div><dt>Putere instalată</dt><dd>${v("kw", f.ok && `${num(S.kw, 2)}\u00a0kWp`, "Alege puterea")}</dd></div><div><dt>Tip de sistem</dt><dd>${v("type", f.ok && (S.batt ? "Hibrid, cu baterie" : "Fără baterie"), "Din sistem")}</dd></div><div><dt>Panouri</dt><dd>${v("n", f.ok && num(f.n), "Din putere")}</dd></div><div><dt>Producție pe an</dt><dd>${v("prod", f.ok && `${num(f.prod)}\u00a0kWh`, "Din putere")}</dd></div></dl>`)}
      ${part("pret", "Prețul", `<div class="cl-price"><small>Investiție totală</small>${f.ok ? `<strong data-v="cost">${lei(f.cost)}</strong><small>Include TVA 20%: <span data-v="vat">${lei(f.cost / 6)}</span></small>` : gap("Prețul apare după ce alegi sistemul")}<p>Sistem complet: echipamente, montaj și punere în funcțiune</p><span class="cl-sign">Acceptați și semnați</span></div>`)}
      ${part("consum", "Economia", `<div class="cl-two"><p><small>Economie anuală estimată</small>${v("save", pay && lei(f.save), "Scrie consumul")}${pay ? `<small>circa <span data-v="mon">${lei(f.save / 12)}</span> pe lună</small>` : ""}</p><p><small>Amortizare estimată</small>${v("pay", pay && yrs(f.pay), "Din consum și preț")}${pay ? `<small>între ${num(f.high.pay, 1)} și ${yrs(f.low.pay)}</small>` : ""}</p></div>`)}
      ${part("sistem", "Echipamentele", `<h3>Proiectul sistemului</h3><div class="cl-sat" data-sat></div><p class="cl-cap">${S.place?.exact ? "Imagine din satelit a proprietății." : S.place ? "Imagine aproximativă a zonei." : ""}</p>${f.ok ? `<ul class="cl-kit">${f.bom.map((l) => `<li><p><small>${l.type.split(",")[0]}</small><b>${l.brand} ${l.model}</b></p><span>${l.kind === "mounting" ? "1 set" : `× ${l.qty}`}</span></li>`).join("")}</ul>` : gap("Echipamentele apar aici")}`)}
      ${part("consum", "Consumul", `<h3>Energia dumneavoastră, lună de lună</h3>${f.ok ? `<p class="cl-leg"><span>Producție</span><span>Consum</span></p><svg class="cl-bars" viewBox="0 0 336 132" role="img" aria-label="Producția și consumul în fiecare lună">${season.map((s, i) => `<rect class="p" x="${i * 28 + 5}" y="${(112 - (104 * s * one) / tall).toFixed(1)}" width="8" height="${((104 * s * one) / tall).toFixed(1)}" rx="2"/>${S.cons ? `<rect class="c" x="${i * 28 + 15}" y="${(112 - (104 * S.cons) / 12 / tall).toFixed(1)}" width="8" height="${((104 * S.cons) / 12 / tall).toFixed(1)}" rx="2"/>` : ""}<text x="${i * 28 + 14}" y="127" text-anchor="middle">${"IFMAMIIASOND"[i]}</text>`).join("")}</svg>` : gap("Graficul apare după ce alegi sistemul")}`)}
      ${part("pret", "Investiția", `<h3>Trei scenarii</h3>${pay ? `<table><thead><tr><th></th><th>Prudent</th><th>Așteptat</th><th>Optimist</th></tr></thead><tbody><tr><th>Economie, primul an</th>${[f.low, f, f.high].map((s) => `<td>${lei(s.save).replace("\u00a0", " ")}</td>`).join("")}</tr><tr><th>Amortizare</th>${[f.low, f, f.high].map((s) => `<td>${yrs(s.pay)}</td>`).join("")}</tr></tbody></table>` : gap("Apar din consum și preț")}`)}
      ${part("oferta", "Acceptarea", `<h3>Acceptarea ofertei</h3><p class="cl-intro">Prin semnătură, acceptați oferta cu sistemul, prețul și condițiile de pe această pagină.</p><span class="cl-sign">Acceptați și semnați</span><p class="cl-cap">Valabilă ${S.valid ? `până pe ${S.valid}` : "30 de zile de la trimitere"}</p>`)}</div>`;
  }

  /* ---- one picture of the house for each box; it is made again only when the place or the panels change */
  const boxes = new Map();
  function house(box, key, o, n) {
    const id = JSON.stringify([S.place, n]), old = boxes.get(key); if (!box) return; box.classList.toggle("none", !S.place);
    if (old && old.id === id) { if (old.el.parentNode !== box) box.replaceChildren(old.el); return; }
    const el = document.createElement("div"); box.replaceChildren(el); if (!S.place) { el.className = "ed-nohouse"; el.innerHTML = ico("house", 58); } else { window.HOUSE.house(el, S.place, o); [...el.querySelectorAll(".hs-panel")].slice(n).forEach((p) => p.remove()); } boxes.set(key, { el, id });
  }

  /* ---- one page: root is redrawn by `draw`, the figures by `paint` */
  function mount({ root, draw, paint }) {
    const say = (t, u) => window.SHELL.say(t, u), name = () => S.client.split(" ")[0] || "Clientul", all = () => { const f = fig(); live2(f); paint(f); }, step = () => { draw(); all(); };
    const live2 = (f) => root.querySelectorAll("[data-l]").forEach((e) => { const k = e.dataset.l; if (!PARTS[k] || (e.contains(document.activeElement) && e.querySelector("input") === document.activeElement && k !== "std")) return; const h = PARTS[k](f); if (e.dataset.h !== h) { const o = e.querySelector("details")?.open; e.innerHTML = h; e.dataset.h = h; const d = e.querySelector("details"); if (o && d) d.open = true; e.querySelectorAll("[data-l]").forEach((i) => { i.innerHTML = PARTS[i.dataset.l](f); }); } });
    const mark = (what) => { if (S.sent && !S.changed.includes(what)) S.changed.push(what); const s = root.querySelector("[data-saved]"); if (s) { s.textContent = "Se salvează"; clearTimeout(mark.t); mark.t = setTimeout(() => { root.querySelectorAll("[data-saved]").forEach((e) => { e.textContent = "Salvat"; }); }, 600); } };
    const WHAT = { client: "numele", phone: "", email: "", addr: "adresa", cons: "consumul", tariff: "prețul curentului", kw: "sistemul", battKwh: "bateria", inv: "invertorul", price: "prețul", intro: "mesajul tău" };
    const set = (k, v) => { S[k] = v; if (WHAT[k] !== "" && WHAT[k]) mark(WHAT[k]); };
    const towns = (q) => { const u = root.querySelector("#ed-sug"), i = root.querySelector("#f-addr"); if (!u) return; const p = (s) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""), l = q.trim().length > 1 ? TOWNS.filter(([n]) => p(n).includes(p(q.split(",").pop().trim()))) : []; u.hidden = !l.length; i.setAttribute("aria-expanded", String(!!l.length)); u.innerHTML = l.map(([n]) => `<li role="option" aria-selected="false"><button type="button" data-town="${n}">${ico("map-pin", 16)}${n}</button></li>`).join(""); };
    root.addEventListener("input", (e) => {
      const k = e.target.dataset?.f; if (!k) return; const v = e.target.value;
      if (["cons", "tariff", "battKwh"].includes(k)) set(k, read(v) || (k === "tariff" ? 0.01 : 0)); else if (k === "kw") set(k, Math.min(500, read(v))); else if (k === "price") set(k, read(v)); else if (k === "inv") set(k, Number(v)); else { if (k === "client" && S.title === S.client) S.title = v || "Ofertă nouă"; set(k, v); if (k === "addr") { S.place = S.place?.exact && v === DAYS[""].addr ? S.place : null; towns(v); } }
      all();
    });
    root.addEventListener("focusout", (e) => { const k = e.target.dataset?.f; if (k === "price" || k === "cons") { const v = read(e.target.value); if (v) e.target.value = num(v); } if (k === "tariff") e.target.value = num(S.tariff, 2); if (k) setTimeout(all); });
    root.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.querySelector("#ed-sug:not([hidden])")) { root.querySelector("#ed-sug").hidden = true; e.stopPropagation(); } if (e.key === "ArrowDown" && e.target.id === "f-addr") { const b = root.querySelector("#ed-sug button"); if (b) { e.preventDefault(); b.focus(); } } });
    root.addEventListener("click", (e) => {
      const x = e.target.closest("button, a"); if (!x) return; const d = x.dataset, f = fig();
      if (d.town) { const t = TOWNS.find(([n]) => n === d.town), i = root.querySelector("#f-addr"), street = i.value.includes(",") ? `${i.value.slice(0, i.value.lastIndexOf(",")).trim()}, ` : ""; i.value = street + t[0]; set("addr", i.value); S.place = { lat: t[1], lon: t[2] }; if (S.title === S.client) S.title = `${S.client}, ${t[0].split(", ").pop()}`; root.querySelector("#ed-sug").hidden = true; i.setAttribute("aria-expanded", "false"); i.focus(); all(); }
      else if (d.kw) { set("kw", Math.max(1, Math.min(500, Math.round(S.kw) + Number(d.kw)))); root.querySelector("#f-kw").value = num(S.kw); all(); }
      else if (d.batt) { set("batt", d.batt === "1"); if (WHAT.battKwh) mark("bateria"); root.querySelectorAll("[data-batt]").forEach((b) => b.setAttribute("aria-pressed", String((b.dataset.batt === "1") === S.batt))); if (S.batt && !S.battKwh) S.battKwh = 10; all(); }
      else if (d.sw) { S[d.sw] = !S[d.sw]; x.setAttribute("aria-checked", String(S[d.sw])); if (d.sw !== "remind" && S[d.sw]) say(d.sw === "monthly" ? "Aici apar cele 12 câmpuri, ca azi." : "Aici apar cele două prețuri, ca azi."); }
      else if (d.do === "fit") { set("kw", f.fit); root.querySelector("#f-kw").value = num(f.fit); all(); root.querySelector("#f-kw").focus({ preventScroll: true }); }
      else if (d.do === "std") { set("price", 0); all(); const i = root.querySelector("#f-price"); i.value = num(Math.round(fig().cost)); i.focus({ preventScroll: true }); }
      else if (d.do === "send") { if (next(f) !== "oferta") return; const was = { sent: S.sent, valid: S.valid, changed: [...S.changed] }; S.sent = "28 decembrie"; S.valid = "27 ianuarie 2027"; S.changed = []; step(); say(`Trimis. ${name()} vede acum versiunea aceasta.`, () => { Object.assign(S, was); step(); }); }
      else if (d.do) say({ copy: "Linkul e copiat.", roof: "Aici se deschide desenul acoperișului, ca azi.", mark: "Aici se deschide harta, ca azi.", photo: "Aici alegi fotografia.", list: "Aici se deschide lista de echipamente, ca azi.", option: "Aici apare varianta a doua, ca azi.", job: "Lucrarea o desenez la pasul următor.", more: "Aici rămân: PDF, factură, documente, salvează ca șablon.", oferte: "În desen merge doar editorul." }[d.do] || "");
      else return; e.preventDefault();
    });
    window.addEventListener("resize", () => { clearTimeout(mount.t); mount.t = setTimeout(all, 150); }); window.SHELL.ready.then(() => { step(); root.classList.add("ready"); }); return { all, step, say, name };
  }
  /** Marks what changed in the offer since it was last drawn, so the eye finds it. */
  function redraw(box, f, opts) {
    const old = new Map([...box.querySelectorAll("[data-v]")].map((e) => [e.dataset.v, e.textContent])), y = box.scrollTop; box.innerHTML = offer(f); house(box.querySelector("[data-sat]"), "offer", opts, f.n || 0); box.scrollTop = y;
    if (old.size) box.querySelectorAll("[data-v]").forEach((e) => { if (old.get(e.dataset.v) !== e.textContent) e.classList.add("chg"); });
  }
  /** What the picture shows when it is not the house itself. */
  const where = () => (S.place && !S.place.exact ? `<p class="ct-where ed-where"><span>Știm doar zona</span><button type="button" data-do="mark">Marchează casa</button></p>` : ""), AREA = { z: 16, scale: 1.3 };
  window.ED = { where, AREA, S, fig, STEPS, need, must, sums, next, FIELDS, mount, redraw, house, num, lei, yrs, day };
})();
