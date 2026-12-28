// Drawing only. One client's page, the same in all three ideas: the house on top, what to do now, the figures, what helps
// with this step, and what happened so far. Wide it is a full page, narrow (a side panel, a phone) it stacks.
(() => {
  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
  // a figure never parts from its unit at the end of a line
  const nb = (s) => String(s).replace(/(\d[\d.,]*) (de )?(lei|kWp|kWh|kW|ani|zile|ori|panouri|minute|m²)/g, (_, n, de, u) => `${n}\u00a0${de ? "de\u00a0" : ""}${u}`)
    .replace(/(^|[\s>])(\p{L}{1,3}-\p{L}{1,3}|[A-Z]{2,4}-[\dA-Z][\dA-Z-]+)(?=[\s.,<]|$)/gu, '$1<span class="nob">$2</span>');
  const tx = (s) => nb(esc(s));
  const ico = (n, size = 17) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${window.ICONS[n] || ""}</svg>`;

  const STEP = {
    rows: (s) => `<dl class="cp-rows">${s.rows.map(([k, v]) => `<div><dt>${tx(k)}</dt><dd>${tx(v)}</dd></div>`).join("")}</dl>`,
    quote: (s) => `<blockquote class="cp-quote"><p>${tx(s.text)}</p><footer>${tx(s.by)}</footer></blockquote>`,
    msg: (s) => `<textarea class="cp-msg" rows="4" aria-label="${esc(s.title)}">${esc(s.text)}</textarea><button type="button" class="dx-btn" data-copy>Copiază mesajul</button>`,
    money: (s) => `<ol class="cp-money">${s.rows.map(([k, sum, when], i) => `<li class="${i === s.now ? "now" : "ok"}"><span>${tx(k)}</span><b>${tx(sum)}</b><small>${tx(when)}</small></li>`).join("")}</ol>`,
    track: (s) => `<ol class="cp-track">${s.rows.map(([k, when, st]) => `<li class="${st || ""}"><b>${tx(k)}</b>${when ? `<small>${tx(when)}</small>` : ""}</li>`).join("")}</ol>`,
  };

  /** What the picture is, in words, when it is not the house itself. */
  const where = (c) => {
    if (!c.place) return `<p class="cp-where">Nu știm încă unde e casa<button type="button" data-mark>Adaugă adresa</button></p>`;
    if (c.place.exact) return "";
    return `<p class="cp-where">${c.place.from ? "Zona din estimare, fără adresă" : "Zona adresei, fără punct exact"}<button type="button" data-mark>${c.place.from ? "Adaugă adresa" : "Marchează casa"}</button></p>`;
  };

  function html(c, { back = false, count = "" } = {}) {
    return `<article class="cp" data-id="${c.id}">
      <header class="cp-hero">
        <div class="cp-pic${c.place ? "" : " none"}"><div class="cp-cut">${c.place ? `<div class="cp-sat"></div>` : ico("house", 74)}</div>${where(c)}${c.place ? `<small class="cp-credit">Imagini Esri, Maxar</small>` : ""}</div>
        ${back ? `<div class="cp-bar"><button type="button" class="cp-back" data-back>${ico("chevron-left", 20)}Panou</button><span>${count}</span></div>` : ""}
        <div class="cp-say">
          <p class="cp-stage${c.live ? " live" : ""}">${tx(c.stage)}</p>
          <h2>${esc(c.full)}</h2>
          <p class="cp-why">${nb(c.say)}</p>
          <div class="cp-do">
            <div class="cp-acts"><button type="button" class="cp-main" data-main="${c.main[2]}">${ico(c.main[1], 18)}${esc(c.main[0])}</button>${c.more.map(([l, i]) => `<button type="button" class="cp-more" data-say="${esc(l)}">${ico(i, 16)}${esc(l)}</button>`).join("")}${c.go ? `<button type="button" class="cp-more cp-go" data-say="${esc(c.go[0])}">${ico(c.go[1], 16)}${esc(c.go[0])}</button>` : ""}</div>
            <p class="cp-who">${[c.person, c.phone || c.mail].filter(Boolean).map(esc).join(", ")}</p>
          </div>
        </div>
      </header>
      <div class="cp-body">
        <dl class="cp-facts">${c.facts.map(([k, v, s]) => `<div><dt>${tx(k)}</dt><dd>${tx(v)}${s ? `<small>${tx(s)}</small>` : ""}</dd></div>`).join("")}</dl>
        <div class="cp-two">
          <section><h3>${esc(c.step.title)}</h3>${STEP[c.step.kind](c.step)}</section>
          <section><h3>Ce s-a întâmplat</h3><ol class="cp-past">${c.past.map(([t, w]) => `<li><time>${tx(t)}</time><span>${tx(w)}</span></li>`).join("")}</ol></section>
        </div>
      </div>
    </article>`;
  }

  // an address without its exact point is shown from further out, and an estimate without an address from further still
  const far = (c, narrow) => (!c.place ? {} : c.place.exact ? { scale: narrow ? 2.3 : 2.5 } : c.place.from ? { z: 16, scale: 1.25 } : { z: 17, scale: 1.3 });
  /** Draws the client into el; the picture comes down onto the house. */
  function show(el, c, o = {}) {
    el.innerHTML = html(c, o);
    const sat = el.querySelector(".cp-sat"), narrow = el.clientWidth < 720;
    if (c.place) window.HOUSE.house(sat, c.place, { fx: narrow ? 0.5 : 0.55, fy: narrow ? 0.54 : 0.52, ...far(c, narrow) });
    return el.firstElementChild;
  }

  const ASK = { call: ["Cum a mers?", ["A semnat", "Revin mâine", "Nu a răspuns"]] };
  /** After "Sună acum": the number to dial and three answers. `done(answer)` when one is pressed. */
  function ask(el, c, done) {
    const box = el.querySelector(".cp-do"), op = c.main[0].includes("Premier");
    const answers = op ? ["Au dat avizul", "Mai durează", "Nu a răspuns"] : c.step.title === "Ce a scris clientul" ? ["S-a rezolvat", "Mergem la client", "Nu a răspuns"] : /Contact nou/.test(c.stage) ? ["Fac oferta", "Stabilim vizita", "Nu a răspuns"] : ASK.call[1];
    box.innerHTML = `<p class="cp-num">${op ? "Dosar VM-P-261213-10D0" : esc(c.phone)}</p><p class="cp-ask" id="cp-ask">${ASK.call[0]}</p><div class="cp-acts" role="group" aria-labelledby="cp-ask">${answers.map((a) => `<button type="button" class="cp-more" data-answer="${esc(a)}">${esc(a)}</button>`).join("")}<button type="button" class="cp-undo" data-undo>Înapoi</button></div>`;
    box.querySelector("[data-answer]").focus({ preventScroll: true });
    box.onclick = (e) => {
      const a = e.target.closest("[data-answer]"); if (a) { box.onclick = null; done(a.dataset.answer); }
      if (e.target.closest("[data-undo]")) { box.onclick = null; done(null); }
    };
  }
  window.CLIENT = { show, ask, far, ico, esc, nb, tx };
})();
