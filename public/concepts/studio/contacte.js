// Drawing only. What both ideas for Contacte share: the contact's page, and what its buttons do. Every button stands for
// something Studio already does with a contact: call, write, book the visit, call back on a day, make the offer, archive.
(() => {
  const { ico, esc, nb } = window.CLIENT, { list, VISIT, AGAIN, SOURCES } = window.CONTACTS, { say, day } = window.SHELL;
  const S = { all: list(day), open: null, ask: null, edit: false, q: "" };
  const DOT = { "Formular site": "#3B82C4", Viber: "#7360F2", Telegram: "#229ED9", WhatsApp: "#25A560", Facebook: "#2563EB", Instagram: "#C13584", Google: "#E89B2D", Recomandare: "#1E6B4E", "Apel la rece": "#8B6FC9", Altul: "#66756C" };
  const get = (id) => S.all.find((c) => c.id === id) || null;
  const plain = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const found = () => { const q = plain(S.q.trim()); return q ? S.all.filter((c) => [c.name, c.phone, c.phone.replace(/ /g, ""), c.mail, c.note, c.addr].some((v) => plain(v || "").includes(q))) : S.all; };
  const waiting = () => found().filter((c) => c.now), rest = () => found().filter((c) => !c.now);

  /* the same colour for the same name as everywhere in Studio (lib/Avatar.jsx) */
  const tone = (s) => { let h = 0x811c9dc5; for (const ch of s.trim().toLowerCase()) { h ^= ch.charCodeAt(0); h = Math.imul(h, 0x01000193) >>> 0; } return h % 10; };
  const tile = (c, n = 40) => `<span class="av-sq av-c${tone(c.name)}" style="width:${n}px;height:${n}px;font-size:${Math.round(n * 0.36)}px;border-radius:${Math.min(8, Math.round(n * 0.28))}px" aria-hidden="true">${esc(c.name.split(" ").map((w) => w[0]).slice(0, 2).join(""))}</span>`;
  const flame = (c) => (c.hot ? `<span class="ct-hot" title="Fierbinte">${ico("flame", 15)}<span class="sr">Fierbinte</span></span>` : "");
  const hot = (c) => (c.hot ? `<span class="ct-fire">${ico("flame", 14)}Fierbinte</span>` : "");
  const btn = (label, icon, act, cls = "") => `<button type="button" class="ct-b ${cls}" data-act="${act}">${icon ? ico(icon, 17) : ""}${label}</button>`;

  /* how to reach them, and what waits: one amber button, only when it is the installer's turn */
  function reach(c) {
    const call = (cls = "") => (c.phone ? btn(`Sună <span>${esc(c.phone)}</span>`, "phone", "call", cls) : btn("Scrie-i pe e-mail", "mail", "mail", cls)), wa = c.phone ? btn("WhatsApp", "message-circle", "wa") : "", vb = c.phone ? btn("Viber", "viber", "vb") : "";
    if (c.kind === "new" || c.kind === "today") return call("go") + wa + vb;
    if (c.kind === "visited") return btn("Fă oferta", "file-text", "offer", "go") + call() + wa;
    if (c.kind === "visit") return btn("Trimite confirmarea", "send", "confirm") + call();
    if (c.kind === "offer") return btn("Deschide oferta", "file-text", "open") + call() + wa;
    return call() + wa + vb;
  }

  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  /* what can come next; after a call the same buttons answer the question */
  function next(c) {
    if (c.kind === "offer") return "";
    const b = (label, icon, act) => `<button type="button" class="ct-n${S.ask === act ? " on" : ""}" data-act="${act}"${act === "visit" || act === "again" ? ` aria-expanded="${S.ask === act}"` : ""}>${ico(icon, 18)}<span>${label}</span></button>`;
    const has = c.kind === "visit" || c.kind === "today";
    const row = b(has ? "Mută vizita" : c.kind === "visited" ? "Încă o vizită" : "Stabilește vizita", "calendar-days", "visit") + (has ? b("Adaugă în calendar", "calendar-plus", "cal") : "")
      + (c.kind === "visited" ? "" : b(c.est ? "Fă oferta din estimare" : "Fă oferta", "file-text", "offer"))
      + (has ? "" : c.phone ? b("Sună din nou", "phone-forwarded", "again") : b("Scrie-i din nou", "mail", "again")) + b("Nu mai vrea", "user-x", "no");
    const taken = S.all.find((x) => x !== c && x.kind === "visit" && x.town && /^mâine/.test(x.visit || ""));
    const panel = S.ask === "visit" ? `<div class="ct-pick"><p id="ct-pick">Când mergi?</p><div role="group" aria-labelledby="ct-pick">${VISIT.map((v) => `<button type="button" class="dx-btn" data-visit="${v}">${cap(v)}</button>`).join("")}<label class="dx-btn ct-day">${ico("calendar-days", 16)}Altă zi<input type="datetime-local" aria-label="Altă zi și oră" min="2026-12-28T08:00" data-own="visit"></label></div>${taken ? `<small>Mâine, la 10:00, ești deja la ${esc(taken.name)}, în ${esc(taken.town)}.</small>` : ""}</div>`
      : S.ask === "again" ? `<div class="ct-pick"><p id="ct-pick">${c.phone ? "Când suni din nou?" : "Când îi scrii din nou?"}</p><div role="group" aria-labelledby="ct-pick">${AGAIN.map((v) => `<button type="button" class="dx-btn" data-again="${v}">${cap(v)}</button>`).join("")}<label class="dx-btn ct-day">${ico("calendar-days", 16)}Altă zi<input type="date" aria-label="Altă zi" min="2026-12-29" data-own="again"></label></div></div>` : "";
    const done = c.kind === "new" ? `<button type="button" class="ct-link" data-act="done">I-am răspuns, nu e nimic de făcut acum</button>` : "";
    return `<section class="ct-next${c.called ? " asks" : ""}"><h3>${c.called === "wrote" ? "I-ai scris. Ce urmează?" : c.called ? "Cum a mers?" : "Ce urmează"}</h3><div class="ct-row">${row}</div>${panel}${done}</section>`;
  }

  function wants(c) {
    const facts = [...(c.est ? [["Sistem", c.est[0]], ["Estimarea văzută", c.est[1]], ["Se recuperează în", c.est[2]]] : []), ...(c.bill ? [["Factura la curent", `${c.bill} lei pe lună`]] : [])];
    if (!facts.length && !c.note && !c.when) return "";
    return `<section class="ct-wants"><h3>${c.est || c.when ? "Ce vrea" : "Ce știm"}</h3>${facts.length ? `<dl class="n${facts.length}">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${nb(v)}</dd></div>`).join("")}</dl>` : ""}${c.when ? `<p>${c.when}</p>` : ""}${c.note ? `<div class="ct-note"><small>Notă</small><p>${nb(esc(c.note))}</p></div>` : ""}</section>`;
  }

  const FIELDS = [["name", "Nume", "text"], ["phone", "Telefon", "tel"], ["mail", "E-mail", "email"], ["addr", "Adresa", "text"], ["bill", "Factura la curent, lei pe lună", "text"]];
  function details(c) {
    if (S.edit) return `<section class="ct-info"><form data-form><header><h3>Date de contact</h3></header><div class="ct-form">${FIELDS.map(([k, l, t]) => `<label>${l}<input name="${k}" type="${t}" value="${esc(c[k] || "")}" autocomplete="off"></label>`).join("")}<label>A venit de pe<select name="src">${SOURCES.map((x) => `<option${x === c.src ? " selected" : ""}>${x}</option>`).join("")}</select></label><label class="wide">Notă<textarea name="note" rows="2">${esc(c.note || "")}</textarea></label></div><footer><button type="button" class="ct-link ct-del" data-act="delete">Șterge contactul</button><button type="button" class="dx-btn" data-act="cancel">Renunță</button><button type="submit" class="dx-btn primary">Salvează</button></footer></form></section>`;
    const v = (x) => (x ? esc(x) : `<i>lipsă</i>`);
    return `<section class="ct-info"><header><h3>Date de contact</h3><button type="button" class="ct-link" data-act="edit">Modifică</button></header><dl>
      <div><dt>Telefon</dt><dd>${v(c.phone)}</dd></div><div><dt>E-mail</dt><dd>${c.mail ? `<button type="button" class="ct-link" data-act="mail">${esc(c.mail)}</button>` : v("")}</dd></div><div><dt>Adresa</dt><dd>${v(c.addr)}</dd></div><div><dt>A venit de pe</dt><dd><span class="ct-src" style="--c:${DOT[c.src]}">${esc(c.src)}</span></dd></div></dl></section>`;
  }

  function pic(c) {
    const words = !c.place ? "Nu știm încă unde e casa" : c.place.exact ? "" : c.place.from ? "Zona din estimare" : "Zona adresei";
    return `<div class="ct-pic${c.place ? "" : " none"}"><div class="ct-cut">${c.place ? `<div class="ct-sat"></div>` : ico("house", 64)}</div>${words ? `<p class="ct-where"><span>${words}</span><button type="button" data-act="place">${c.addr ? "Marchează casa" : "Adaugă adresa"}</button></p>` : ""}${c.place ? `<small>Imagini Esri, Maxar</small>` : ""}</div>`;
  }

  /** The contact's page. `back`, `close`: the bar that stays on top with the way out (a phone, the side panel); `foot`: the next one waiting. */
  function draw(el, c, { back = "", close = false, foot = null } = {}) {
    const stage = `<p class="cp-stage">${esc(c.stage)}${hot(c)}</p>`, bar = back ? `<div class="ct-bar"><button type="button" class="ct-back" data-act="back">${ico("chevron-left", 20)}${back}</button></div>`
      : close ? `<div class="ct-bar">${stage}<button type="button" class="ct-x" data-act="back" aria-label="Închide" title="Închide">${ico("x", 20)}</button></div>` : "";
    el.innerHTML = `<article class="ct" data-id="${c.id}" aria-label="${esc(c.name)}">${bar}
      <div class="ct-roll"><header class="ct-hero">${pic(c)}
        <div class="ct-say">${close ? "" : stage}<h2 tabindex="-1">${esc(c.name)}</h2><p class="ct-why">${nb(c.say)}</p><div class="ct-acts">${reach(c)}</div></div>
      </header>${next(c)}${wants(c)}${details(c)}</div>
      ${foot && !S.edit ? `<footer class="ct-foot"><button type="button" class="dx-btn" data-act="following">Următorul: ${esc(foot.name)}</button></footer>` : ""}</article>`;
    if (c.place) {
      const box = el.querySelector(".ct-sat"), narrow = el.clientWidth < 720;
      window.HOUSE.house(box, c.place, { fx: 0.5, fy: narrow ? 0.46 : 0.5, ...(c.place.exact ? { scale: narrow ? 2.2 : 2.5 } : c.place.from ? { z: 16, scale: 1.25 } : { z: 17, scale: 1.3 }) });
    }
  }

  /** The next one waiting after this one, round the list. */
  const after = (id) => { const w = waiting().filter((c) => c.id !== id); if (!w.length) return null; const all = waiting(), i = all.findIndex((c) => c.id === id); return i < 0 ? w[0] : all[(i + 1) % all.length]; };

  let paint = () => {};
  /** Something was recorded: the contact changes, the line below says what, "Anulează" puts it back. */
  function record(c, change, text) {
    const was = { ...c }, i = S.all.indexOf(c); S.ask = null; S.edit = false;
    if (change === "gone") { const n = after(c.id); S.all.splice(i, 1); S.open = n && S.open ? n.id : null; } else Object.assign(c, { called: false, now: false, wait: "", tier: "" }, change);
    paint({ from: "record" });
    say(text, () => { if (change === "gone") { S.all.splice(i, 0, c); S.open = S.open === null ? null : c.id; } else { for (const k of Object.keys(c)) delete c[k]; Object.assign(c, was); } paint({ from: "undo" }); });
  }
  const own = (v, time) => { const d = new Date(v); if (Number.isNaN(d.getTime())) return ""; const t = d.toLocaleDateString("ro-RO", { weekday: "long", day: "numeric", month: "long" }); return time ? `${t}, la ${d.toLocaleTimeString("ro-RO", { hour: "2-digit", minute: "2-digit" })}` : t; };
  const visitOn = (c, v) => v && record(c, { kind: "visit", tag: "Vizită", line: `Vizită ${v}`, more: v + (c.addr ? `, ${c.addr}` : ""), stage: "Vizită stabilită", visit: v, say: `Vizita e <b>${v}</b>${c.addr ? `, pe ${esc(c.addr)}` : ""}.` }, `Vizita la ${c.name}: ${v}.`);
  const againOn = (c, v) => v && record(c, { kind: "again", tag: c.phone ? "De sunat" : "De scris", line: `${c.phone ? "De sunat" : "De scris"} ${v}`, more: v, stage: c.phone ? "De sunat din nou" : "De scris din nou", say: `Apare din nou în capul listei <b>${v}</b>.` }, `${c.name} revine în listă ${v}.`);

  /** One press on the contact's page or on a card. True when it was handled here. */
  function press(e, root) {
    const b = e.target.closest("[data-act], [data-visit], [data-again]"); if (!b || !root.contains(b)) return false;
    const c = get(b.closest("[data-id]")?.dataset.id); if (!c) return false;
    if (b.dataset.visit) { visitOn(c, b.dataset.visit); return true; }
    if (b.dataset.again) { againOn(c, b.dataset.again); return true; }
    const a = b.dataset.act, soon = (t) => say(`În Studio, aici se deschide ${t}.`);
    if (a === "call" || a === "mail") { if (c.now && c.kind !== "visited") c.called = a === "mail" ? "wrote" : "talked"; S.open = c.id; paint({ from: "ask" }); say(a === "call" ? `Se formează ${c.phone}.` : `Se deschide e-mailul către ${c.mail}.`); }
    else if (a === "wa" || a === "vb") { if (c.kind === "new") { c.called = "wrote"; S.open = c.id; paint({ from: "ask" }); } soon(`${a === "wa" ? "WhatsApp" : "Viber"}, la ${c.phone}`); }
    else if (a === "done") record(c, { kind: "done", tag: "Contactat", line: "Contactat", more: "nimic de făcut acum", stage: "Contactat", say: "I-ai răspuns. Acum nu e nimic de făcut." }, `${c.name}: contactat.`);
    else if (a === "delete") say("În Studio, te întreabă întâi, apoi șterge contactul.");
    else if (a === "cal") soon("calendarul telefonului, cu vizita completată"); else if (a === "confirm") soon("WhatsApp, cu mesajul de confirmare scris");
    else if (a === "offer") soon(c.est ? "oferta, completată cu ce a văzut în estimare" : "oferta, cu datele contactului completate"); else if (a === "open") soon("oferta");
    else if (a === "visit" || a === "again") { S.ask = S.ask === a ? null : a; S.open = c.id; paint({ from: "ask" }); }
    else if (a === "no") record(c, "gone", `${c.name} e în arhivă.`);
    else if (a === "edit" || a === "place") { if (a === "place" && c.addr) soon("harta, ca să marchezi casa"); else { S.edit = true; paint({ from: "edit", focus: a === "place" ? "addr" : "name" }); } }
    else if (a === "cancel") { S.edit = false; paint({ from: "edit" }); }
    else return false;
    return true;
  }
  function submit(e) {
    const f = e.target.closest("[data-form]"); if (!f) return; e.preventDefault();
    const c = get(f.closest("[data-id]").dataset.id); for (const [k, v] of new FormData(f)) c[k] = String(v).trim() || (k === "name" ? c.name : "");
    S.edit = false; paint({ from: "edit" }); say("Salvat.");
  }
  function change(e) { const i = e.target.closest("[data-own]"); if (!i) return; const c = get(i.closest("[data-id]").dataset.id); if (i.dataset.own === "visit") visitOn(c, own(i.value, true)); else againOn(c, own(i.value)); }

  /* the page of a firm with no contact yet */
  const empty = () => `<section class="ct-none"><h2>Aici vin oamenii care vor panouri</h2><p>Fiecare apare cu ce vrea, de când așteaptă și cu un buton de apel.</p><ul>
      <li>${ico("globe", 20)}<span><b>Formularul de pe site</b><small>Îl pui pe site-ul tău și răspunsurile ajung aici.</small></span><button type="button" class="dx-btn" data-say="formularul de pe site">Ia formularul</button></li>
      <li>${ico("contact", 20)}<span><b>Facebook și Instagram</b><small>Formularele din reclamele tale ajung aici singure.</small></span><button type="button" class="dx-btn" data-say="legătura cu Facebook">Leagă pagina</button></li>
      <li>${ico("phone", 20)}<span><b>Cine te sună</b><small>Adaugi numele și telefonul în câteva secunde.</small></span><button type="button" class="dx-btn" data-say="fereastra de contact nou">Adaugă contact</button></li></ul></section>`;
  const zile = (d) => (d === 1 ? "o zi" : d > 19 ? `${d} de zile` : `${d} zile`);
  /** The line under the title, in Studio's own words. */
  const summary = () => {
    const n = S.all.filter((c) => c.now && c.kind === "new"); if (!S.all.length) return ""; if (!n.length) return S.all.some((c) => c.now) ? "Toți cei noi au primit răspuns." : "Nu te așteaptă nimeni acum.";
    const d = zile(Math.max(...n.map((c) => parseInt(c.wait, 10) || 1)));
    return n.length === 1 ? `Un contact nou așteaptă răspuns de ${d}.` : `${n.length}${n.length > 19 ? " de" : ""} contacte noi așteaptă răspuns, cel mai vechi de ${d}.`;
  };
  /* the two ways out at the end of the list */
  const ends = `<p class="cx-ends"><button type="button" class="ct-link" data-say="Activitate, la Cifre">De unde vin contactele</button><button type="button" class="ct-link" data-say="arhiva">Arhiva</button></p>`;
  window.CT = { S, get, found, waiting, rest, tile, flame, hot, ends, draw, after, press, submit, change, empty, summary, DOT, onPaint: (fn) => { paint = fn; } };
})();
