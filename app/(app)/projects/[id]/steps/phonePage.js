// app/(app)/projects/[id]/steps/phonePage.js: the client's offer page inside the editor's phone (ClientPhone.jsx). The page is the real
// one: the server's own answer for /offer-preview/<id>?phone=1, read as text and written into a blank frame. It cannot be opened
// there by its address, because no page of the site may be framed (proxy.js, next.config.mjs), and that rule stays as it is.
// Nothing in the frame runs: scripts are left out, and what a press does is the editor's to say.

/** What the page looks like in the phone, on top of its own styles: parts that can be pressed, and what has just changed. */
const PHONE_CSS = `
html{scrollbar-width:none;-webkit-text-size-adjust:100%}html::-webkit-scrollbar{display:none}body{margin:0}
.pp{min-height:0!important}
.pp a,.pp button{cursor:pointer}
.ed-hot{cursor:pointer;outline:2px solid #1E6B4E!important;outline-offset:5px}
@keyframes edChanged{from{background-color:#BFE3CC;box-shadow:0 0 0 4px #BFE3CC}to{background-color:rgba(191,227,204,0);box-shadow:0 0 0 4px rgba(191,227,204,0)}}
.pp .ed-new{animation:edChanged 1.6s ease-out}
@media (prefers-reduced-motion:reduce){.pp .ed-new{animation:none;outline:2px solid #1E6B4E;outline-offset:2px}}`;

const esc = (s) => String(s || "").replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/** The server's answer, ready for the phone: { main, doc } or null when it is not an offer. */
export function readOffer(html) {
  const page = new DOMParser().parseFromString(html, "text/html"), main = page.querySelector("main.pp");
  if (!main) return null;
  // the bar that follows a client down the page needs its script; the parts it repeats are on the page
  for (const el of main.querySelectorAll("script, noscript, template, .pp-sticky")) el.remove();
  for (const el of [main, ...main.querySelectorAll("*")]) for (const a of [...el.attributes]) if (/^on/i.test(a.name)) el.removeAttribute(a.name);
  // the keyboard stays with the editor's own fields: this is a picture of the page that can be pressed
  for (const el of main.querySelectorAll("a, button, input, select, textarea, summary, [tabindex]")) el.setAttribute("tabindex", "-1");
  const styles = [...page.querySelectorAll('link[rel="stylesheet"], style')].filter((el) => !main.contains(el)).map((el) => {
    if (el.localName === "style") return `<style>${el.textContent.replace(/<\/style/gi, "")}</style>`;
    return `<link rel="stylesheet" href="${esc(el.getAttribute("href"))}">`;
  }).join("");
  const { documentElement: root, body } = page;
  const doc = `<!DOCTYPE html><html lang="${esc(main.getAttribute("lang") || root.lang)}" class="${esc(root.className)}" data-theme="light"><head><meta charset="utf-8">${styles}<style>${PHONE_CSS}</style></head><body class="${esc(body.className)}">${main.outerHTML}</body></html>`;
  return { main, doc };
}

/**
 * Makes `from` read like `to`, touching only what differs, so the page keeps its place and its pictures.
 * @param {Element} from  @param {Element} to  @param {Set<Element>} [changed]
 * @returns {Set<Element>} the elements whose words are new
 */
export function morph(from, to, changed = new Set()) {
  for (const a of [...from.attributes]) if (!to.hasAttribute(a.name) && a.name !== "open") from.removeAttribute(a.name);
  for (const a of [...to.attributes]) if (from.getAttribute(a.name) !== a.value) from.setAttribute(a.name, a.value);
  const own = from.ownerDocument, had = [...from.childNodes], has = [...to.childNodes];
  has.forEach((next, i) => {
    const old = had[i];
    if (old && old.nodeType === next.nodeType && old.nodeName === next.nodeName) {
      if (next.nodeType === 1) morph(old, next, changed);
      else if (old.data !== next.data) { old.data = next.data; if (next.nodeType === 3) changed.add(from); }
      return;
    }
    const made = own.importNode(next, true);
    if (old) old.replaceWith(made); else from.appendChild(made);
    if (made.nodeType === 1) changed.add(made); else if (made.nodeType === 3 && made.data.trim()) changed.add(from);
  });
  for (const extra of had.slice(has.length)) extra.remove();
  return changed;
}
