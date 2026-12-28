// Drawing only. Idea 2: the offers as short cards, two beside each other like the contacts, with the price in plain sight
// and what the client did with the offer. The stages on top hold the sums and narrow the list.
(() => {
  const { S, found, tile, by, line, band, head, sorts, ends, empty, summary, mount } = window.OF, { ico, esc, nb } = window.CLIENT;
  const root = document.getElementById("o2"), FIRST = { now: 12, rest: 8, won: 4, lost: 4 }, STEP = 12, shown = { ...FIRST };
  root.innerHTML = `<div class="c2-page"><div class="of-page">${head}<div class="of-top"></div><div class="c2-body"></div></div></div><aside class="c2-side" inert></aside>`;
  const [wrap, side] = root.children, body = wrap.querySelector(".c2-body"), top = wrap.querySelector(".of-top"), say1 = wrap.querySelector(".c2-head p");

  const b = (label, icon, act, cls = "") => `<button type="button" class="dx-btn ${cls}" data-act="${act}">${ico(icon, 16)}${label}</button>`;
  /* a button only where it is the installer's turn: the next step in green, one more way beside it */
  const acts = (o) => {
    const send = (cls = "") => b(o.over ? "Retrimite cu termen nou" : "Retrimite linkul", "send", "send", cls), call = (cls = "") => (o.phone ? b("Sună", "phone", "call", cls) : "");
    if (o.kind === "draft") return b("Termină oferta", "pencil", "edit", "primary") + b("Trimite", "send", "send");
    if (o.kind === "unread" || !o.phone) return send("primary") + call();
    return call("primary") + (o.kind === "quiet" ? send() : b("WhatsApp", "message-circle", "wa"));
  };
  const card = (o) => `<li><article class="cc oc k-${o.kind}${o.now ? " now" : ""}${o.id === S.open ? " on" : ""}" data-id="${o.id}"><div class="cc-top">${tile(o)}<div><h3><button type="button" data-open="${o.id}">${esc(o.full)}</button></h3><p>${esc(o.who)}</p></div><div class="oc-sum"><b>${nb(o.sum)}</b><small>${nb(o.sys)}</small></div></div>
    <div class="oc-mid">${line(o)}${o.now ? "" : by(o)}</div>${o.now ? `<div class="cc-acts">${acts(o)}${by(o)}<button type="button" class="dx-btn cc-dots" data-open="${o.id}" aria-label="Mai mult despre ${esc(o.full)}" title="Mai mult">${ico("ellipsis", 17)}</button></div>` : ""}</article></li>`;
  const GROUPS = [["now", "Te așteaptă", (o) => o.now], ["rest", "Pot aștepta", (o) => !o.now && (o.stage === "draft" || o.stage === "sent")], ["won", "Semnate", (o) => o.stage === "won"], ["lost", "Pierdute", (o) => o.stage === "lost"]];

  function list(how = {}) {
    if (how.stage || how.find) { Object.assign(shown, FIRST); if (S.only) shown[S.only] = STEP; }
    say1.textContent = summary(); wrap.querySelector(".c2-tools").hidden = !S.all.length;
    top.innerHTML = S.all.length ? band() : "";
    const l = found(), part = GROUPS.map(([k, name, is]) => [k, name, l.filter(is)]).filter(([, , a]) => a.length);
    body.innerHTML = !S.all.length ? empty() : !l.length ? `<p class="cx-zero">Nicio ofertă cu „${esc(S.q.trim())}”${S.only ? " aici" : ""}.<button type="button" class="ct-link" data-all>Arată toate ofertele</button></p>`
      : part.map(([k, name, a], i) => `<section data-group="${k}"><h2>${name}<span>${a.length}</span>${i ? "" : `<div class="of-tools">${S.only ? `<button type="button" class="ct-link" data-all>Arată toate ofertele</button>` : ""}${sorts}</div>`}</h2><ul class="cc-grid">${a.slice(0, shown[k]).map(card).join("")}</ul>${a.length > shown[k] ? `<button type="button" class="dx-btn cc-more" data-more="${k}">Arată încă ${Math.min(STEP, a.length - shown[k])}</button>` : ""}</section>`).join("") + ends;
    const s = body.querySelector("[data-sort]"); if (s) s.value = S.sort;
  }
  root.addEventListener("click", (e) => { const x = e.target.closest("[data-more]"); if (!x) return; const k = x.dataset.more, n = shown[k]; shown[k] += STEP; list(); body.querySelector(`[data-group="${k}"] .cc-grid > :nth-child(${n + 1}) [data-open]`)?.focus({ preventScroll: true }); });
  mount({ root, wrap, side, list, wide: { close: true } });
})();
