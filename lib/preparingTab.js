// lib/preparingTab.js: what a tab says while the offer preview, the offer PDF or an invoice PDF is being made (2026-12-20, the user asked for
// motion here instead of one line of plain text on a blank page).
//
// The tab is opened inside the click, before any await (a phone's popup blocker eats a tab opened later), so for a few seconds it is an empty
// page of our own origin. This writes into it: the logo writing its three strokes (the same motion as public/vm/loader.css), the red, amber
// and green band, the words, and a sheet of paper whose parts settle into place one after another, like the document being put together.
// The sheet is a picture of "a document is coming", not a progress bar: nothing on it claims a step that has not happened.
// Under reduced motion nothing moves. The styles are inline (the policy allows inline styles, lib/csp.js) and there is no script in the tab.

const INK = "#142A21";

export const PREPARING_CSS = `
*{box-sizing:border-box}
html,body{margin:0;height:100%}
body{display:grid;place-items:center;padding:32px 20px;background:#F6F8F7;color:#10281D;
  font:500 16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-font-smoothing:antialiased}
.pt{display:grid;justify-items:center;gap:22px;width:min(100%,420px);text-align:center;animation:pt-in .35s ease-out both}
.pt-head{display:grid;justify-items:center;gap:14px}
.pt-mark{display:block;width:52px;height:52px;overflow:visible}
.pt-mark path{fill:none;stroke-width:2.6;stroke-linecap:round;stroke-dasharray:1 3;stroke-dashoffset:1.05;animation:pt-write 1.9s cubic-bezier(.45,.05,.3,1) infinite}
.pt-mark path:nth-of-type(2){animation-delay:.14s}
.pt-mark path:nth-of-type(3){animation-delay:.28s}
.pt-mark circle{transform-box:fill-box;transform-origin:center;opacity:0;animation:pt-sun 1.9s ease-out infinite}
.pt-band{display:flex;gap:4px;width:96px;height:4px}
.pt-band i{flex:1;border-radius:99px;background:rgba(20,42,33,.12);position:relative;overflow:hidden}
.pt-band i::after{content:"";position:absolute;inset:0;transform:scaleX(0);transform-origin:left;animation:pt-fill 1.9s ease-in-out infinite}
.pt-band i:nth-child(1)::after{background:#C4543B}
.pt-band i:nth-child(2)::after{background:#E89B2D;animation-delay:.14s}
.pt-band i:nth-child(3)::after{background:#3FAE6A;animation-delay:.28s}
.pt-t{margin:0;font-size:1.12rem;font-weight:650;letter-spacing:-.01em;text-wrap:balance}
.pt-n{margin:-14px 0 0;font-size:.95rem;font-weight:450;color:#4B5F56;text-wrap:balance}

/* the sheet: an A4 page whose parts arrive one by one, hold, and start again */
.pt-sheet{position:relative;width:min(100%,260px);aspect-ratio:1/1.414;padding:18px 16px;border:1px solid #E2E8E4;border-radius:6px;background:#fff;
  box-shadow:0 1px 2px rgba(20,42,33,.06),0 14px 34px -12px rgba(20,42,33,.18);overflow:hidden;display:flex;flex-direction:column;gap:10px;text-align:left}
.pt-sheet>*{animation:pt-part 3.8s cubic-bezier(.2,.7,.2,1) infinite both}
.pt-sheet>:nth-child(2){animation-delay:.18s}
.pt-sheet>:nth-child(3){animation-delay:.36s}
.pt-sheet>:nth-child(4){animation-delay:.54s}
.pt-sheet>:nth-child(5){animation-delay:.72s}
.pt-sheet>:nth-child(6){animation-delay:.9s}
.pt-sheet>:nth-child(7){animation-delay:1.08s}
.pt-top{display:flex;align-items:center;gap:8px}
.pt-top b{width:16px;height:16px;border-radius:4px;background:${INK}}
.pt-top i{height:7px;width:38%;border-radius:99px;background:#DCE4DF}
.pt-photo{height:28%;border-radius:4px;background:linear-gradient(160deg,#2F6B57 0%,#4E8C6E 45%,#9CC3A4 100%)}
.pt-line{height:8px;border-radius:99px;background:#E3EAE6}
.pt-line.w1{width:78%;height:11px;background:#C9D6CF}
.pt-line.w2{width:56%}
.pt-figs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
.pt-figs i{height:34px;border-radius:4px;background:#F1F5F2;border-bottom:3px solid #3FAE6A}
.pt-figs i:nth-child(2){border-bottom-color:#E89B2D}
.pt-figs i:nth-child(3){border-bottom-color:#C4543B}
.pt-rows{display:grid;gap:6px}
.pt-rows i{height:6px;border-radius:99px;background:#EDF2EF}
.pt-rows i:nth-child(2){width:88%}
.pt-rows i:nth-child(3){width:70%}
/* the total at the foot of the page: a line and the one amber figure */
.pt-total{margin-top:auto;display:flex;align-items:center;justify-content:space-between;gap:10px;padding-top:10px;border-top:1px solid #E8EEEA}
.pt-total i{height:7px;width:34%;border-radius:99px;background:#DCE4DF}
.pt-total b{height:16px;width:30%;border-radius:4px;background:#E89B2D}
/* a soft light that passes over the finished sheet */
.pt-sheet::after{content:"";position:absolute;inset:0;background:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.75) 50%,transparent 70%);
  transform:translateX(-100%);animation:pt-shine 3.8s ease-in-out infinite}

@keyframes pt-in{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
@keyframes pt-write{0%{stroke-dashoffset:1.05}34%{stroke-dashoffset:0}70%{stroke-dashoffset:0}92%,100%{stroke-dashoffset:-1.2}}
@keyframes pt-sun{0%,30%{opacity:0;transform:scale(.2)}40%{opacity:1;transform:scale(1.15)}46%,70%{opacity:1;transform:none}86%,100%{opacity:0;transform:scale(.6)}}
@keyframes pt-fill{0%{transform:scaleX(0);opacity:1}40%{transform:none;opacity:1}78%{transform:none;opacity:1}100%{transform:none;opacity:0}}
@keyframes pt-part{0%{opacity:0;transform:translateY(8px)}14%{opacity:1;transform:none}82%{opacity:1;transform:none}96%,100%{opacity:0;transform:none}}
@keyframes pt-shine{0%,46%{transform:translateX(-100%)}72%,100%{transform:translateX(100%)}}

@media (prefers-reduced-motion: reduce){
  .pt,.pt-sheet>*,.pt-sheet::after,.pt-mark path,.pt-mark circle,.pt-band i::after{animation:none!important}
  .pt-mark path{stroke-dashoffset:0}
  .pt-mark circle{opacity:1;transform:none}
  .pt-band i::after{transform:none}
  .pt-sheet::after{display:none}
}`;

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** The body of the tab: the mark, the band, the words, the sheet. Pure, so it can be tested and drawn outside a browser. */
export function preparingMarkup({ title = "", note = "" } = {}) {
  return `<main class="pt" role="status" aria-live="polite">
  <div class="pt-head">
    <svg class="pt-mark" viewBox="0 0 34 34" aria-hidden="true" focusable="false">
      <rect width="34" height="34" rx="8" fill="${INK}"/>
      <path d="M8 25 L14 12" pathLength="1" stroke="#C4543B"/>
      <path d="M14.5 25 L20.5 9" pathLength="1" stroke="#E89B2D"/>
      <path d="M21 25 L27 6.5" pathLength="1" stroke="#3FAE6A"/>
      <circle cx="20.5" cy="9" r="2.1" fill="#E89B2D"/>
    </svg>
    <span class="pt-band" aria-hidden="true"><i></i><i></i><i></i></span>
  </div>
  <p class="pt-t">${esc(title)}</p>
  ${note ? `<p class="pt-n">${esc(note)}</p>` : ""}
  <div class="pt-sheet" aria-hidden="true">
    <div class="pt-top"><b></b><i></i></div>
    <div class="pt-photo"></div>
    <div class="pt-line w1"></div>
    <div class="pt-line w2"></div>
    <div class="pt-figs"><i></i><i></i><i></i></div>
    <div class="pt-rows"><i></i><i></i><i></i></div>
    <div class="pt-total"><i></i><b></b></div>
  </div>
</main>`;
}

/**
 * Write the preparing screen into a tab just opened with window.open("", "_blank"). Any failure (a closed tab, a blocked popup, another origin)
 * leaves the tab as it was: the document still arrives, only the waiting looks plainer.
 */
export function showPreparing(tab, { title, note, lang } = {}) {
  try {
    if (!tab || !tab.document) return;
    const d = tab.document;
    d.title = "VoltMira";
    if (lang) d.documentElement.setAttribute("lang", lang);
    const head = d.head || d.documentElement;
    const meta = d.createElement("meta");
    meta.setAttribute("name", "viewport");
    meta.setAttribute("content", "width=device-width, initial-scale=1");
    const style = d.createElement("style");
    style.textContent = PREPARING_CSS;
    head.appendChild(meta);
    head.appendChild(style);
    (d.body || d.documentElement).innerHTML = preparingMarkup({ title, note });
  } catch { /* it simply stays plain */ }
}
