// Drawing only. Idea 1: the house and the figures in one green band on top, the steps with their fields under it, and beside
// them the client's phone, which shows the offer and follows every change.
(() => {
  const { where, AREA, S, STEPS, need, sums, next, FIELDS, mount, redraw, house, num, lei, yrs } = window.ED, { ico, esc } = window.CLIENT, root = document.getElementById("ed"), small = window.matchMedia("(max-width: 1023px)");
  const at = () => { const h = location.hash.slice(1); return STEPS.some(([k]) => k === h) ? h : "client"; }; S.step = at();
  const FIG = [["price", "Preț"], ["system", "Sistem"], ["pay", "Se recuperează în"], ["save", "Economie pe an"], ["margin", "Marja ta"]];
  root.innerHTML = `<header class="e1-band"><div class="e1-pic"><div class="e1-cut"></div><small>Imagini © Esri, Maxar</small><div class="e1-where"></div></div>
      <div class="e1-in"><div class="e1-bar"><button type="button" class="ct-back" data-do="oferte">${ico("chevron-left", 20)}Oferte</button><span data-saved>Salvat</span><div class="e1-tabs" role="group" aria-label="Ce vezi"><button type="button" aria-pressed="true">Oferta</button><button type="button" aria-pressed="false" data-do="job">Lucrarea</button></div><button type="button" class="ct-x" data-do="more" aria-label="Mai mult" title="Mai mult">${ico("ellipsis", 20)}</button></div>
      <h1></h1><p class="e1-sub"></p><dl class="e1-fig">${FIG.map(([k, n]) => `<div data-k="${k}"><dt>${n}</dt><dd></dd></div>`).join("")}</dl></div></header>
    <div class="e1-two"><div class="e1-work"><nav class="e1-steps" aria-label="Pașii ofertei"></nav><section class="e1-form" tabindex="-1"></section><footer class="e1-foot"></footer></div>
      <aside class="e1-side" aria-label="Oferta, așa cum o vede clientul"><div class="e1-close"><button type="button" class="ct-back" data-shut>${ico("chevron-left", 20)}Înapoi la ofertă</button></div><p class="e1-says"></p><div class="e1-phone"><div class="e1-screen" tabindex="0" role="region" aria-label="Oferta clientului"></div></div></aside></div>`;
  const $ = (s) => root.querySelector(s), screen = $(".e1-screen"), side = $(".e1-side");
  let shown = "";
  function draw() {
    const i = STEPS.findIndex(([k]) => k === S.step), to = STEPS[i + 1], back = STEPS[i - 1];
    $(".e1-form").innerHTML = FIELDS[S.step](); $(".e1-form").setAttribute("aria-label", STEPS[i][1]);
    $(".e1-foot").innerHTML = `<button type="button" class="dx-btn e1-see" data-see>${ico("eye", 17)}Vezi ca clientul</button>${back ? `<button type="button" class="dx-btn e1-prev" data-step="${back[0]}">Înapoi</button>` : ""}<button type="button" class="dx-new e1-go"${to ? ` data-step="${to[0]}"` : ' data-do="send"'}></button>`;
  }
  /** The phone rolls to the part of the offer this step writes. */
  const follow = (soft) => { const p = screen.querySelector(`[data-part="${S.step}"]`); if (!p) return; const z = p.getBoundingClientRect().top - screen.getBoundingClientRect().top, k = screen.getBoundingClientRect().height / screen.clientHeight || 1; screen.scrollTo({ top: S.step === "client" || S.step === "oferta" ? 0 : screen.scrollTop + z / k - 70, behavior: soft && !window.SHELL.still.matches ? "smooth" : "auto" }); };
  function paint(f) {
    $("h1").textContent = S.title || "Ofertă nouă"; const who = S.client.split(" ")[0] || "Clientul";
    $(".e1-sub").innerHTML = [S.phone && `<a href="tel:${S.phone.replace(/\s/g, "")}">${esc(S.phone)}</a>`, S.sent ? `La client din ${S.sent}` : "Ciornă", S.news && !S.changed.length && S.sent ? S.news.replace("A deschis oferta", "Deschisă") : ""].filter(Boolean).map((t) => `<span>${t}</span>`).join("");
    const v = { price: f.ok ? lei(f.cost) : "", system: f.ok ? `${num(S.kw, S.kw % 1 ? 1 : 0)}\u00a0kW` : "", pay: f.ok && S.cons ? yrs(f.pay) : "", save: f.ok && S.cons ? lei(f.save) : "", margin: f.ok ? lei(f.margin) : "" };
    FIG.forEach(([k]) => { const d = $(`[data-k="${k}"] dd`), t = v[k] || (k === "pay" || k === "save" ? (f.ok ? "Scrie consumul" : "Lipsă") : "Lipsă"); d.className = v[k] ? "" : "no"; if (d.textContent !== t) d.textContent = t; });
    $(".e1-steps").innerHTML = STEPS.map(([k, n], i) => { const w = need(k, f); return `<button type="button" data-step="${k}"${k === S.step ? ' aria-current="step"' : ""}${w ? "" : ' class="ok"'}><i>${w || k === S.step ? i + 1 : ico("check", 15)}</i><span><b>${n.replace(" și casa", "<u> și casa</u>")}</b><small>${(w && { consum: "Lipsește", sistem: f.ok ? w : "Lipsește", pret: "Din sistem" }[k]) || w || (k === "client" ? "Completat" : k === "consum" ? `${num(S.cons)}\u00a0kWh` : k === "sistem" ? sums(k, f).split(",")[0] : k === "pret" ? lei(f.cost) : "Trimisă")}</small></span></button>`; }).join("");
    const go = $(".e1-go"), i = STEPS.findIndex(([k]) => k === S.step), miss = next(f); if (STEPS[i + 1]) go.textContent = `Continuă: ${STEPS[i + 1][1]}`;
    else if (miss !== "oferta") { go.textContent = `Completează: ${STEPS.find(([k]) => k === miss)[1]}`; go.dataset.step = miss; delete go.dataset.do; } else { go.textContent = S.sent && !S.changed.length ? "Retrimite linkul" : S.sent ? "Trimite versiunea nouă" : "Trimite oferta"; go.dataset.do = "send"; delete go.dataset.step; }
    const c = S.changed, what = c.length > 1 ? `${c.slice(0, -1).join(", ")} și ${c.at(-1)}` : c[0]; $(".e1-says").innerHTML = !S.sent ? `<b>Așa o va vedea ${esc(who)}.</b> Nimic nu pleacă până nu trimiți.` : c.length ? `<b>${esc(who)} vede încă versiunea din ${S.sent}.</b> Ai schimbat ${what}.${S.step === "oferta" ? "" : ` <button type="button" class="ct-link" data-do="send">Trimite versiunea nouă</button>`}` : `<b>Așa o vede ${esc(who)}</b>, din ${S.sent}.`;
    house($(".e1-cut"), "band", S.place?.exact ? { scale: small.matches ? 2 : 4.2, fx: small.matches ? 0.5 : 0.42, fy: 0.52 } : AREA, f.n || 0); $(".e1-where").innerHTML = where(); $(".e1-pic").classList.toggle("none", !S.place);
    redraw(screen, f, S.place?.exact ? { scale: 2.6 } : AREA); if (shown !== S.step) { follow(!!shown); shown = S.step; }
  }
  const page = mount({ root, draw, paint });
  const go = (k) => { S.step = k; page.step(); const top = $(".e1-steps").getBoundingClientRect().top; if (top < 0 || small.matches) window.scrollTo({ top: Math.max(0, scrollY + $(".e1-two").getBoundingClientRect().top - (document.querySelector(".rv")?.offsetHeight || 0) + 1) }); $(".e1-form").focus({ preventScroll: true }); };
  const see = (v) => { root.classList.toggle("see", v); document.documentElement.classList.toggle("ed-lock", v); if (v) { follow(); $("[data-shut]").focus(); } else $("[data-see]")?.focus({ preventScroll: true }); };
  root.addEventListener("click", (e) => { const s = e.target.closest("[data-step]"); if (s) { if (location.hash === `#${s.dataset.step}` || (s.dataset.step === "client" && !location.hash)) go(s.dataset.step); else location.hash = s.dataset.step; return; } if (e.target.closest("[data-see]")) { history.pushState({ see: 1 }, "", location.href); see(true); } if (e.target.closest("[data-shut]")) history.back(); });
  window.addEventListener("hashchange", () => { if (at() !== S.step) go(at()); }); window.addEventListener("popstate", () => { if (root.classList.contains("see")) see(false); }); document.addEventListener("keydown", (e) => { if (e.key === "Escape" && root.classList.contains("see")) history.back(); });
  small.addEventListener("change", () => { if (!small.matches) see(false); });
})();
