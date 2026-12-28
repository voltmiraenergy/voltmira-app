// Drawing only. What both ideas for Oferte share: the stages with their sums, the offer's page, and what its buttons do.
// Every button stands for something Studio already does with an offer: call, send the link again, plan a day, edit, mark
// signed (asks first, because it issues an invoice), mark lost, reopen, preview, PDF.
(() => {
  const { ico, esc, nb } = window.CLIENT, O = window.OFFERS, { say, day, small } = window.SHELL;
  const S = { all: O.list(day), open: null, ask: null, q: "", only: "", sort: "now" };
  const STAGES = [["draft", "Ciorne"], ["sent", "La clienți"], ["won", "Semnate"], ["lost", "Pierdute"]];
  const get = (id) => S.all.find((o) => o.id === id) || null;
  const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const oferte = (n) => (n === 1 ? "o ofertă" : `${n}${O.de(n)} oferte`);
  const sumOf = (list) => O.lei(list.reduce((a, o) => a + o.price, 0));
  const order = (a) => [...a].sort(S.sort === "sum" ? (x, y) => y.price - x.price : S.sort === "new" ? (x, y) => x.made - y.made : (x, y) => O.rank(y) - O.rank(x));
  const found = () => { const q = plain(S.q.trim()); return order(S.all.filter((o) => (!S.only || o.stage === S.only) && (!q || [o.full, o.who, o.phone, o.phone.replace(/ /g, ""), o.addr].some((v) => plain(v).includes(q))))); };
  const waiting = () => order(S.all.filter((o) => o.now));

  /* the same colour for the same name as everywhere in Studio (lib/Avatar.jsx); a drawn roof takes the place of the initials */
  const tone = (s) => { let h = 0x811c9dc5; for (const ch of s.trim().toLowerCase()) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h % 10; };
  const tile = (o, n = 40) => (o.place?.roof ? window.HOUSE.rowTile(o) : `<span class="av-sq av-c${tone(o.full)}" style="width:${n}px;height:${n}px;font-size:${Math.round(n * 0.36)}px;border-radius:8px" aria-hidden="true">${esc(o.ini)}</span>`);
  const by = (o) => `<span class="of-by" title="Se ocupă ${O.TEAM[o.owner]}"><span class="sr">Se ocupă ${O.TEAM[o.owner]}</span><i aria-hidden="true">${o.owner}</i></span>`;
  /* what the client did with it, in one line */
  const line = (o, more = o.more) => `<p class="of-line k-${o.kind}">${ico(o.icon, 16)}<span><b>${nb(o.tag)}</b>${o.join}${nb(esc(more))}</span></p>`;

  /** The four stages with how many and how much; a press shows only that stage, a second one shows all again. */
  const band = (extra = "") => `<div class="of-band ${extra}" role="group" aria-label="Etapele ofertelor">${STAGES.map(([k, name]) => { const l = S.all.filter((o) => o.stage === k); return `<button type="button" class="of-st" data-stage="${k}" aria-pressed="${S.only === k}"><span>${name}</span><b>${nb(sumOf(l))}</b><small>${l.length ? oferte(l.length) : "nicio ofertă"}</small></button>`; }).join("")}</div>`;

  /* ---- the offer's page */
  const btn = (label, icon, act, cls = "") => `<button type="button" class="ct-b ${cls}" data-act="${act}">${ico(icon, 17)}${label}</button>`;
  function reach(o) {
    const call = (cls) => (o.phone ? btn(`Sună <span>${esc(o.phone)}</span>`, "phone", "call", cls) : ""), chat = o.phone ? btn("WhatsApp", "message-circle", "wa") + btn("Viber", "viber", "vb") : "";
    const again = (cls) => btn(o.over ? "Retrimite cu termen nou" : "Retrimite linkul", "send", "send", cls);
    if (o.kind === "hot") return o.phone ? call("go") + chat : again("go");
    if (o.kind === "quiet") return o.phone ? call("go") + again() : again("go");
    if (o.kind === "unread") return again("go") + call();
    if (o.kind === "draft") return btn("Termină oferta", "pencil", "edit", "go") + btn("Trimite clientului", "send", "send");
    if (o.kind === "won") return btn(o.job ? "Deschide lucrarea" : "Deschide sistemul", "hard-hat", "job") + call();
    if (o.kind === "lost") return btn("Redeschide oferta", "rotate-ccw", "reopen") + call();
    return o.phone ? call() + chat : again();
  }

  function next(o) {
    const b = (label, icon, act, opens) => `<button type="button" class="ct-n${S.ask === act ? " on" : ""}" data-act="${act}"${opens ? ` aria-expanded="${S.ask === act}"` : ""}>${ico(icon, 18)}<span>${label}</span></button>`;
    const days = (key, list) => `<div role="group" aria-labelledby="ct-pick">${list.map((v) => `<button type="button" class="dx-btn" data-${key}="${v}">${cap(v)}</button>`).join("")}<label class="dx-btn ct-day">${ico("calendar-days", 16)}Altă zi<input type="date" aria-label="Altă zi" min="2026-12-29" data-own="${key}"></label></div>`;
    const via = [["WhatsApp", "message-circle"], ["Viber", "viber"], ["E-mail", "mail"], ["Copiază linkul", "link"]].map(([l, i]) => `<button type="button" class="ct-n" data-via="${l}">${ico(i, 18)}<span>${l}</span></button>`).join("");
    const back = `<button type="button" class="ct-link" data-act="no-ask">Înapoi</button>`;
    // sending, and marking signed, take the section over: nothing else is asked at the same time
    if (S.ask === "send") return `<section class="ct-next of-ask"><h3 id="ct-pick">${o.stage === "draft" ? "Cum o trimiți?" : "Cum o retrimiți?"}</h3><p>${o.stage === "draft" ? "Trece la clienți, iar aici vezi când o deschide." : o.over ? "Clientul primește același link, valabil încă 30 de zile." : "Clientul primește același link."}</p><div class="ct-row" role="group" aria-labelledby="ct-pick">${via}</div>${back}</section>`;
    if (S.ask === "later") return `<section class="ct-next asks"><h3 id="ct-pick">Când revii la ea?</h3><div class="ct-pick">${days("later", O.LATER)}</div></section>`;
    if (S.ask === "won") return `<section class="ct-next of-ask"><h3>Marchezi oferta ca semnată?</h3><p>Trece la Lucrări. ${nb(`Se emite factura 1 din 3: <b>${O.lei(o.price / 2)}</b>.`)}</p><div class="of-yes"><button type="button" class="dx-btn primary" data-act="won-yes">Marchează semnată</button><button type="button" class="dx-btn" data-act="no-ask">Înapoi</button></div></section>`;
    if (o.stage !== "sent") return "";
    const row = b("A semnat", "signature", "won", true) + b(o.phone ? "Sună din nou" : "Revino la ea", o.phone ? "phone-forwarded" : "clock", "again", true) + b("Modifică oferta", "pencil", "edit") + b("Nu mai vrea", "user-x", "lost");
    return `<section class="ct-next${o.called ? " asks" : ""}"><h3>${o.called === "wrote" ? "I-ai scris. Ce urmează?" : o.called ? "Cum a mers?" : "Ce urmează"}</h3><div class="ct-row">${row}</div>${S.ask === "again" ? `<div class="ct-pick"><p id="ct-pick">${o.phone ? "Când suni din nou?" : "Când revii la ea?"}</p>${days("again", O.DAYS)}</div>` : ""}</section>`;
  }

  const cell = (k, v, s) => `<div><dt>${k}</dt><dd>${nb(v)}${s ? `<small>${nb(s)}</small>` : ""}</dd></div>`;
  function offer(o) {
    const sys = [`${o.panels}${O.de(o.panels)} panouri`, o.batt ? `baterie de ${o.batt} kWh` : "fără baterie"].join(", "), l = (label, act) => `<button type="button" class="dx-btn" data-act="${act}">${label}</button>`;
    const until = o.stage === "draft" ? ["Valabilă", "30 de zile", "de la trimitere"] : o.stage === "sent" ? [o.over ? "A expirat pe" : "Valabilă până pe", o.till] : null;
    return `<section class="ct-wants of-off"><h3>Oferta</h3><dl>${cell("Preț", o.sum)}${cell("Sistem", `${o.kw} kW`, sys)}${cell("Se recuperează în", o.back)}${until ? cell(...until) : ""}</dl>
      <div class="of-links">${l("Vezi ca clientul", "view")}${o.stage === "sent" ? l("Copiază linkul", "copy") : ""}${l("PDF", "pdf")}${o.stage === "lost" ? l("Fă o copie", "dup") : ""}</div></section>`;
  }
  const story = (o) => `<section class="of-story"><h3>Ce s-a întâmplat</h3>${o.read ? `<p>${nb(o.read)}</p>` : ""}<ol>${o.past.map(([t, w]) => `<li><time>${nb(t)}</time><span>${esc(w)}</span></li>`).join("")}</ol></section>`;
  const client = (o) => { const v = (x) => (x ? esc(x) : "<i>lipsă</i>"); return `<section class="ct-info"><header><h3>Clientul</h3></header><dl><div><dt>Nume</dt><dd>${v(o.who)}</dd></div><div><dt>Telefon</dt><dd>${v(o.phone)}</dd></div><div><dt>Adresa</dt><dd>${v(o.addr)}</dd></div><div><dt>Se ocupă</dt><dd>${O.TEAM[o.owner]}</dd></div></dl></section>`; };

  function pic(o) {
    const words = !o.place ? "Nu știm încă unde e casa" : o.place.exact ? "" : "Zona adresei";
    return `<div class="ct-pic${o.place ? "" : " none"}"><div class="ct-cut">${o.place ? `<div class="ct-sat"></div>` : ico("house", 64)}</div>${words ? `<p class="ct-where"><span>${words}</span><button type="button" data-act="place">${o.place ? "Marchează casa" : "Adaugă adresa"}</button></p>` : ""}${o.place ? `<small>Imagini Esri, Maxar</small>` : ""}</div>`;
  }
  /** The offer's page. `back`: the bar on top with the way out and its name; `close`: the same as a cross; `foot`: the next one waiting. */
  function draw(el, o, { back = "", close = false, foot = null } = {}) {
    const stage = `<p class="cp-stage">${esc(o.stageText)}</p>`;
    const bar = back ? `<div class="ct-bar"><button type="button" class="ct-back" data-act="back">${ico("chevron-left", 20)}${back}</button></div>` : close ? `<div class="ct-bar">${stage}<button type="button" class="ct-x" data-act="back" aria-label="Închide" title="Închide">${ico("x", 20)}</button></div>` : "";
    el.innerHTML = `<article class="ct of" data-id="${o.id}" aria-label="${esc(o.full)}">${bar}<div class="ct-roll"><header class="ct-hero">${pic(o)}<div class="ct-say">${close ? "" : stage}<h2 tabindex="-1">${esc(o.full)}</h2><p class="ct-why">${nb(o.say)}</p><div class="ct-acts">${reach(o)}</div></div></header>${next(o)}${offer(o)}${story(o)}${client(o)}</div>
      ${foot ? `<footer class="ct-foot"><button type="button" class="dx-btn" data-act="following">Următoarea: ${esc(foot.full)}</button></footer>` : ""}</article>`;
    if (o.place) {
      const box = el.querySelector(".ct-sat"), narrow = el.clientWidth < 720;
      window.HOUSE.house(box, o.place, { fx: 0.5, fy: narrow ? 0.46 : 0.5, ...(o.place.exact ? { scale: narrow ? 2.2 : 2.7 } : { z: 17, scale: 1.3 }) });
    }
  }
  /** The next one waiting after this one, round the list. */
  const after = (id) => { const all = waiting(), i = all.findIndex((o) => o.id === id), w = all.filter((o) => o.id !== id); return !w.length ? null : i < 0 ? w[0] : all[(i + 1) % all.length]; };

  /* ---- what a press records: the offer changes, the line below says what, "Anulează" puts it back */
  let paint = () => {};
  function record(o, change, text, undo = true) {
    const was = { ...o }; S.ask = null; Object.assign(o, { called: "", plan: null }, change); O.tell(o); paint({ from: "record" });
    say(text, undo ? () => { for (const k of Object.keys(o)) delete o[k]; Object.assign(o, was); paint({ from: "undo" }); } : null);
  }
  const again = (o, v) => record(o, { plan: { kind: "again", day: v } }, `${o.name} revine în capul listei ${v}.`);
  const later = (o, v) => record(o, { plan: { kind: "resent", day: v }, ...(o.over ? { renew: 0 } : {}) }, `${o.name} revine în capul listei ${v}.`);
  /** One press on the offer's page or on a card. True when it was handled here. */
  function press(e, root) {
    const b = e.target.closest("[data-act], [data-via], [data-again], [data-later]"); if (!b || !root.contains(b)) return false;
    const o = get(b.closest("[data-id]")?.dataset.id); if (!o) return false;
    if (b.dataset.again) { again(o, b.dataset.again); return true; }
    if (b.dataset.later) { later(o, b.dataset.later); return true; }
    const soon = (t) => say(`În Studio, aici se deschide ${t}.`), ask = (what, back = "") => { S.ask = what; S.open = o.id; paint({ from: "ask", back }); };
    if (b.dataset.via) {
      const v = b.dataset.via, done = v === "Copiază linkul" ? "Linkul e copiat." : `În Studio, aici se deschide ${v}, cu mesajul și linkul scrise.`;
      if (o.stage === "draft") record(o, { stage: "sent", sent: 0, opens: 0 }, `${o.name} e la client. Aici vezi când o deschide.`); else { ask("later"); say(done); }
      return true;
    }
    const a = b.dataset.act;
    if (a === "call") { o.called = "talked"; ask(null); say(`Se formează ${o.phone}.`); }
    else if (a === "wa" || a === "vb") { o.called = "wrote"; ask(null); soon(`${a === "wa" ? "WhatsApp" : "Viber"}, la ${o.phone}, cu mesajul scris`); }
    else if (a === "send") ask("send"); else if (a === "won") ask("won"); else if (a === "again") ask(...(S.ask === "again" ? [null, "again"] : ["again"])); else if (a === "no-ask") ask(null, S.ask);
    else if (a === "won-yes") record(o, { stage: "won", won: 0, job: "la avans" }, `${o.name} e semnată. Factura de avans: ${O.lei(o.price / 2)}.`, false);
    else if (a === "lost") record(o, { stage: "lost", gone: 0 }, `${o.name} e la Pierdute.`);
    else if (a === "reopen") record(o, { stage: "sent", gone: null }, `${o.name} e din nou la clienți.`);
    else if (a === "edit") soon(o.stage === "draft" ? "oferta, la pasul la care a rămas" : "oferta, ca s-o modifici");
    else if (a === "view") soon("oferta, așa cum o vede clientul"); else if (a === "pdf") soon("PDF-ul ofertei"); else if (a === "copy") say("Linkul e copiat.");
    else if (a === "dup") soon("o ofertă nouă, cu datele din aceasta"); else if (a === "job") soon(o.job ? "lucrarea, în Lucrări" : "sistemul, în Service");
    else if (a === "place") soon(o.place ? "harta, ca să marchezi casa" : "oferta, la adresă");
    else return false;
    return true;
  }
  const own = (v) => { const d = new Date(`${v}T12:00`); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long" }); };
  function change(e) { const i = e.target.closest("[data-own]"), v = i && own(i.value); if (!v) return; const o = get(i.closest("[data-id]").dataset.id); (i.dataset.own === "later" ? later : again)(o, v); }

  const one = (o) => o.who.replace(/ /g, "\u00a0");
  /** The line under the title: who read their offer, by name, because that is who to call. */
  function summary() {
    if (!S.all.length) return "";
    const h = S.all.filter((o) => o.kind === "hot"), n = h.length;
    if (n === 1) return `${one(h[0])} ți-a citit oferta ${O.ago(h[0].last)}.`;
    if (n === 2) return `${one(h[0])} și ${one(h[1])} ți-au citit oferta ${h.every((o) => o.last === 1) ? "ieri" : "de ieri încoace"}.`;
    if (n) return `${n}${O.de(n)} clienți ți-au citit oferta de ieri încoace.`;
    return S.all.some((o) => o.now) ? "Celor care ți-au citit oferta ieri le-ai răspuns." : "Nicio ofertă nu te așteaptă acum.";
  }
  const sorts = `<label class="of-sort"><span class="sr">Ordinea</span><select data-sort aria-label="Ordinea ofertelor">${[["now", "Cele mai urgente întâi"], ["new", "Cele mai noi întâi"], ["sum", "Cele mai mari întâi"]].map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select>${ico("chevron-down", 16)}</label>`;
  const head = `<header class="c2-head of-head"><div><h1>Oferte</h1><p></p></div><div class="c2-tools"><label class="cx-find">${ico("search", 17)}<input type="search" placeholder="Caută o ofertă" aria-label="Caută o ofertă" autocomplete="off"></label><button type="button" class="dx-btn c2-add of-map" data-say="harta cu clienții tăi" aria-label="Hartă">${ico("map", 17)}<span>Hartă</span></button><button type="button" class="dx-new c2-add of-new" data-say="fereastra de ofertă nouă, cu șabloanele tale" aria-label="Ofertă nouă">${ico("plus", 17)}<span>Ofertă nouă</span></button></div></header>`;
  const ends = `<p class="cx-ends"><button type="button" class="ct-link" data-tell="În Studio, aici bifezi mai multe oferte și le marchezi sau le ștergi deodată.">Selectează mai multe</button><button type="button" class="ct-link" data-tell="În Studio, aici se descarcă lista ca fișier pentru Excel.">Descarcă lista</button></p>`;
  /* the page of a firm with no offer yet: what it will show, with the example offer as a client sees it */
  const empty = () => `<section class="of-none"><div class="of-first"><div><h2>Aici vezi cine ți-a citit oferta</h2><p>Clientul o primește ca link și o citește pe telefon.</p><button type="button" class="dx-new" data-say="fereastra de ofertă nouă">${ico("plus", 17)}Prima ofertă</button></div><figure><img src="shots/oferta-exemplu.webp" width="780" height="1500" alt="O ofertă de exemplu, așa cum o vede clientul pe telefon"></figure></div>
    <ol>${[["Faci oferta", "Din nume, adresă și factura la curent."], ["O trimiți", "Pe WhatsApp, Viber sau e-mail."], ["Suni la timp", "Aici apare când a deschis-o, de câte ori și cât a citit."]].map(([a, t]) => `<li><b>${a}</b><span>${t}</span></li>`).join("")}</ol><small>În imagine e o ofertă de exemplu.</small></section>`;

  /** The open offer and the list, together: opening, closing, the next one, Back on a phone, Escape. The two ideas only
      say how their list looks (`list`) and what their page is called on a phone. */
  function mount({ root, wrap, side, list, wide = {} }) {
    const find = wrap.querySelector("input[type=search]"); let gone;
    const near = (id) => { if (!small.matches) wrap.querySelector(`[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" }); };
    const at = (id) => history.replaceState(id ? { o: id } : null, "", id ? `#${id}` : location.pathname + location.search);
    function page(how = {}) {
      const o = get(S.open); clearTimeout(gone); root.classList.toggle("open", Boolean(o)); side.inert = !o; wrap.inert = Boolean(o) && small.matches;
      if (!o) { gone = setTimeout(() => { side.innerHTML = ""; }, 420); return; }
      const same = side.querySelector(".ct")?.dataset.id === o.id, keep = how.from && same ? side.querySelector(".ct-roll").scrollTop : 0;
      draw(side, o, { ...(small.matches ? { back: "Oferte" } : wide), foot: after(o.id) });
      side.firstElementChild.classList.toggle("still", how.from === "ask"); side.querySelector(".ct-roll").scrollTop = keep;
      if (how.from === "record" || how.from === "undo") side.querySelector("h2")?.focus({ preventScroll: true });
      else if (how.from === "ask") { [how.back && `[data-act="${how.back}"]`, ".ct-pick button", ".of-ask .dx-btn.primary", ".of-ask .ct-n", ".ct-next button"].map((s) => s && side.querySelector(s)).find(Boolean)?.focus({ preventScroll: true }); side.querySelector(".ct-next")?.scrollIntoView({ block: "nearest" }); }
    }
    function open(id, push = true) { S.open = id; S.ask = null; list(); page(); near(id); if (small.matches && push) history.pushState({ o: id }, "", `#${id}`); side.querySelector("h2")?.focus({ preventScroll: true }); }
    function close() { const was = S.open; if (small.matches && location.hash) at(null); S.open = null; S.ask = null; list(); page(); near(was); wrap.querySelector(`[data-open="${was}"]`)?.focus({ preventScroll: true }); }
    paint = (how) => { if (small.matches && S.open && history.state?.o && history.state.o !== S.open) at(S.open); list(); page(how); };
    root.addEventListener("click", (e) => {
      const on = (s) => e.target.closest(s); let x;
      if (on("[data-act='back']")) { if (small.matches && history.state?.o) history.back(); else close(); return; }
      if ((x = on("[data-act='following']"))) { const n = after(x.closest("[data-id]").dataset.id); if (n) { open(n.id, false); if (small.matches) at(n.id); } return; }
      if (press(e, root)) { if (small.matches && S.open && !history.state?.o) history.pushState({ o: S.open }, "", `#${S.open}`); return; }
      if ((x = on("[data-open]"))) { open(x.dataset.open); return; }
      if ((x = on("[data-stage]"))) { const k = x.dataset.stage; S.only = S.only === k ? "" : k; list({ stage: true }); root.querySelector(`[data-stage="${k}"]`)?.focus({ preventScroll: true }); return; }
      if (on("[data-all]")) { S.only = ""; find.value = S.q = ""; list({ stage: true }); find.focus({ preventScroll: true }); return; }
      if ((x = on("[data-say]"))) { say(`În Studio, aici se deschide ${x.dataset.say}.`); return; }
      if ((x = on("[data-tell]"))) { say(x.dataset.tell); return; }
      if ((x = on("article[data-id]")) && wrap.contains(x)) open(x.dataset.id);
    });
    root.addEventListener("change", (e) => { if (e.target.matches("[data-sort]")) { S.sort = e.target.value; list(); root.querySelector("[data-sort]")?.focus({ preventScroll: true }); } else change(e); });
    window.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.open && !small.matches) close(); });
    find.addEventListener("input", () => { S.q = find.value; list({ find: true }); });
    window.addEventListener("popstate", (e) => { if (!small.matches) return; const id = e.state?.o || decodeURIComponent(location.hash.slice(1)); if (get(id)) open(id, false); else close(); });
    small.addEventListener("change", () => { list(); page(); });
    window.SHELL.ready.then(() => { const h = decodeURIComponent(location.hash.slice(1)); if (get(h)) S.open = h; list(); page(); root.classList.add("ready"); });
  }
  window.OF = { S, STAGES, get, found, order, oferte, sumOf, tile, by, line, band, head, sorts, ends, empty, summary, mount };
})();
