// Drawing only. Idea 2: the client's page is the editor. Press any part of it and its fields open at the side; at rest the side
// says what the offer holds, line by line, and what is still missing.
(() => {
  const { where, AREA, S, STEPS, need, must, sums, next, FIELDS, mount, redraw, house, num, lei, yrs } = window.ED, { ico, esc } = window.CLIENT, root = document.getElementById("ed"), small = window.matchMedia("(max-width: 1023px)");
  const at = () => { const h = location.hash.slice(1); return STEPS.some(([k]) => k === h) ? h : ""; }; S.step = at();
  root.innerHTML = `<div class="e2-page"><header class="e2-top"><button type="button" class="e2-back" data-do="oferte">${ico("chevron-left", 20)}Oferte</button><p class="e2-says"></p><span data-saved>Salvat</span></header><div class="e2-close"><button type="button" class="ct-back" data-shut>${ico("chevron-left", 20)}Înapoi la ofertă</button></div><div class="e2-sheet"></div></div>
    <aside class="e2-side" aria-label="Oferta"><div class="ct"><div class="ct-bar"></div><div class="ct-roll" tabindex="-1"></div><footer class="ct-foot e2-foot"></footer></div></aside>`;
  const $ = (s) => root.querySelector(s), sheet = $(".e2-sheet"), roll = $(".ct-roll"); let last = "", from = null;
  function draw() {
    const i = STEPS.findIndex(([k]) => k === S.step); root.classList.toggle("open", !!S.step);
    $(".ct-bar").innerHTML = S.step ? `<button type="button" class="ct-back" data-home>${ico("chevron-left", 20)}Toată oferta</button><button type="button" class="ct-x" data-home aria-label="Închide" title="Închide">${ico("x", 20)}</button>` : `<button type="button" class="ct-back e2-m" data-do="oferte">${ico("chevron-left", 20)}Oferte</button><p class="cp-stage"></p><button type="button" class="ct-x" data-do="more" aria-label="Mai mult" title="Mai mult">${ico("ellipsis", 20)}</button>`;
    roll.innerHTML = S.step ? `<div class="e2-form"><h2 class="e2-h" tabindex="-1">${STEPS[i][1]}</h2>${FIELDS[S.step]()}</div>` : `<header class="ct-hero"><div class="ct-pic e2-pic"><div class="ct-cut"></div><small>Imagini © Esri, Maxar</small><div class="e2-where"></div></div><div class="ct-say"><p class="cp-stage e2-m"></p><h2 tabindex="-1"></h2><p class="ct-why"></p><dl class="e2-fig"></dl></div></header><ul class="e2-list"></ul><div class="e2-job"><button type="button" class="ct-link" data-do="job">Lucrarea, după semnare</button></div>`;
  }
  function paint(f) {
    const who = S.client.split(" ")[0] || "Clientul", c = S.changed, what = c.length > 1 ? `${c.slice(0, -1).join(", ")} și ${c.at(-1)}` : c[0], stage = S.sent ? `La client din ${S.sent}` : "Ciornă";
    root.querySelectorAll(".cp-stage").forEach((e) => { e.textContent = stage; });
    $(".e2-says").innerHTML = !S.sent ? `<b>Așa o va vedea ${esc(who)}.</b> Apasă pe ce vrei să schimbi.` : c.length ? `<b>${esc(who)} vede încă versiunea din ${S.sent}.</b> Ai schimbat ${what}.` : `<b>Așa o vede ${esc(who)}.</b> Apasă pe ce vrei să schimbi.`;
    const go = next(f), send = go === "oferta";
    if (!S.step) {
      roll.querySelector("h2").textContent = S.title || "Ofertă nouă"; roll.querySelector(".ct-why").innerHTML = S.sent ? (c.length ? `Ai schimbat ${what}. ${esc(who)} vede încă versiunea veche.` : `${esc(S.news)}.`) : send ? "Totul e completat. O poți trimite." : "Mai lipsesc câteva lucruri până pleacă la client.";
      const d = [["Preț", f.ok && lei(f.cost)], ["Se recuperează în", f.ok && S.cons && yrs(f.pay)], ["Economie pe an", f.ok && S.cons && lei(f.save)], ["Marja ta", f.ok && lei(f.margin)]]; roll.querySelector(".e2-fig").innerHTML = d.map(([n, v]) => `<div><dt>${n}</dt><dd${v ? "" : ' class="no"'}>${v || "Lipsă"}</dd></div>`).join("");
      roll.querySelector(".e2-list").innerHTML = STEPS.map(([k, n, i]) => { const w = need(k, f), m = must(k, f); return `<li><button type="button" data-step="${k}">${ico(i === "user" ? "house" : i, 20)}<span><b>${n}</b><small>${esc(sums(k, f))}</small></span>${w ? `<em${m ? ' class="must"' : ""}>${w}</em>` : ""}${ico("chevron-right", 18)}</button></li>`; }).join("");
      house(roll.querySelector(".ct-cut"), "side", S.place?.exact ? { scale: 2.7, fy: 0.54 } : AREA, f.n || 0); roll.querySelector(".e2-where").innerHTML = where(); roll.querySelector(".ct-pic").classList.toggle("none", !S.place);
    }
    const i = STEPS.findIndex(([k]) => k === S.step), to = STEPS[i + 1];
    $(".e2-foot").innerHTML = S.step ? `<button type="button" class="dx-btn e2-see" data-see>${ico("eye", 17)}Vezi oferta</button>${to ? `<button type="button" class="dx-btn primary" data-step="${to[0]}">Următorul: ${to[1]}</button>` : `<button type="button" class="dx-btn primary" data-home>Gata</button>`}` : `<button type="button" class="dx-btn e2-see" data-see>${ico("eye", 17)}Vezi ca clientul</button><button type="button" class="ct-b go"${send ? ' data-do="send"' : ` data-step="${go}"`}>${send ? ico("send", 18) + (S.sent ? (c.length ? "Trimite versiunea nouă" : "Retrimite linkul") : "Trimite oferta") : { client: "Scrie adresa", consum: "Scrie consumul", sistem: "Alege sistemul", pret: "Pune prețul" }[go]}</button>`;
    redraw(sheet, f, S.place?.exact ? { scale: 3.2 } : AREA);
    sheet.querySelectorAll(".cl-part").forEach((p, n) => { p.classList.toggle("on", p.dataset.part === S.step); p.insertAdjacentHTML("beforeend", `<button type="button" class="e2-pen" data-step="${p.dataset.part}" data-n="${n}" aria-label="Schimbă: ${p.dataset.name}"><span>${ico("pencil", 14)}Schimbă</span></button>`); });
    if (last !== S.step) { last = S.step; const p = [...sheet.querySelectorAll(".cl-part.on")], on = from != null ? null : p[0]; from = null; if (on && !small.matches) on.scrollIntoView({ block: "center", behavior: window.SHELL.still.matches ? "auto" : "smooth" }); }
  }
  const page = mount({ root, draw, paint });
  const go = (k) => { const was = S.step; S.step = k; page.step(); roll.scrollTop = 0; if (small.matches) window.scrollTo(0, 0); (k ? roll.querySelector("h2") : roll.querySelector(`[data-step="${was}"]`) || roll.querySelector("h2"))?.focus({ preventScroll: true }); };
  const see = (v) => { root.classList.toggle("see", v); document.documentElement.classList.toggle("ed-lock", v); if (v) $("[data-shut]").focus(); };
  const home = () => { if (at()) location.hash = ""; else go(""); };
  root.addEventListener("click", (e) => {
    const s = e.target.closest("[data-step]"); if (s) { from = s.dataset.n ?? null; if (root.classList.contains("see")) { see(false); history.replaceState(null, "", `#${s.dataset.step}`); go(s.dataset.step); } else if (at() === s.dataset.step) go(s.dataset.step); else location.hash = s.dataset.step; return; }
    if (e.target.closest("[data-home]")) home(); if (e.target.closest("[data-see]")) { history.pushState({ see: 1 }, "", location.href); see(true); } if (e.target.closest("[data-shut]")) history.back();
  });
  window.addEventListener("hashchange", () => { if (at() !== S.step) go(at()); }); window.addEventListener("popstate", () => { if (root.classList.contains("see")) see(false); });
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape" || e.defaultPrevented) return; if (root.classList.contains("see")) history.back(); else if (S.step && !root.querySelector("#ed-sug:not([hidden])")) home(); });
  small.addEventListener("change", () => { if (!small.matches) see(false); });
})();
