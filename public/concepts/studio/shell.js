// Drawing only. The frame around each idea: Studio's own menu and phone bar (copied from the app), the day/night button,
// and a thin bar on top, for the person choosing, that is not part of the design.
(() => {
  // a section other than the dashboard says so itself, before this file: window.SET (contacte-data.js)
  const SET = window.SET || {};
  const IDEAS = SET.ideas || [["panou-4.html", "New: simple, with the map"], ["panou-1.html", "1. One client at a time"], ["panou-2.html", "2. The map"], ["panou-3.html", "3. The houses"]];
  const DAYS = SET.days || [["", "A normal day"], ["quiet", "Nobody waiting"], ["new", "A new company"]];
  const q = new URLSearchParams(location.search), here = location.pathname.split("/").pop(), day = q.get("day") || "";
  const root = document.documentElement, small = window.matchMedia("(max-width: 1023px)");
  const to = (page, d) => `${page}${d ? `?day=${d}` : ""}`;
  if (q.get("theme") === "dark") root.dataset.theme = "dark";

  function bar() {
    const el = document.createElement("div"); el.className = "rv"; el.lang = "en";
    el.innerHTML = `<a class="rv-all" href="index.html">Drawings</a>
      <nav aria-label="Ideas">${IDEAS.map(([p, n]) => `<a href="${to(p, day)}"${p === here ? ' aria-current="page"' : ""}>${n}</a>`).join("")}</nav>
      <nav aria-label="Show">${DAYS.map(([d, n]) => `<a href="${to(here, d)}"${d === day ? ' aria-current="true"' : ""}>${n}</a>`).join("")}</nav>
      <button type="button" class="rv-phone">On a phone</button>`;
    el.querySelector(".rv-phone").onclick = () => window.open(to(here, day), "phone", "width=390,height=844,menubar=no,toolbar=no,location=no");
    document.body.prepend(el);
  }

  let t;
  /** A line at the bottom that says what was done; it goes by itself. */
  function say(text, undo) {
    let el = document.querySelector(".dr-toast");
    if (!el) { el = document.createElement("div"); el.className = "dr-toast"; el.setAttribute("role", "status"); document.querySelector(".app").append(el); }
    el.innerHTML = `<span></span>${undo ? '<button type="button">Anulează</button>' : ""}`;
    el.firstChild.textContent = text; el.classList.add("on");
    if (undo) el.lastChild.onclick = () => { undo(); el.classList.remove("on"); };
    clearTimeout(t); t = setTimeout(() => el.classList.remove("on"), undo ? 5000 : 2600);
  }

  async function frame() {
    if (!small.matches) { bar(); root.classList.add("has-rv"); }
    const app = document.querySelector(".app"), html = await (await fetch("side.html")).text();
    app.insertAdjacentHTML("afterbegin", html);
    if (SET.at) {
      app.querySelectorAll(".sidebar a.active").forEach((a) => { a.classList.remove("active"); a.removeAttribute("aria-current"); });
      app.querySelectorAll(`.sidebar nav a[href="${SET.at}"], .sidebar .nav a[href="${SET.at}"]`).forEach((a) => { a.classList.add("active"); a.setAttribute("aria-current", "page"); });
    }
    const moon = app.querySelectorAll(".side-theme");
    moon.forEach((b) => { b.onclick = () => { if (root.dataset.theme === "dark") delete root.dataset.theme; else root.dataset.theme = "dark"; window.dispatchEvent(new Event("themechange")); }; });
    const more = app.querySelector(".nav-more"), sheet = app.querySelector(".more-sheet"), veil = app.querySelector(".more-backdrop");
    const open = (v) => { sheet.classList.toggle("open", v); veil.classList.toggle("open", v); more.setAttribute("aria-expanded", String(v)); };
    more.onclick = () => open(!sheet.classList.contains("open")); veil.onclick = () => open(false);
    app.querySelector(".sidebar").addEventListener("click", (e) => {
      const a = e.target.closest("a, .side-search, .reset-link"); if (!a) return;
      e.preventDefault(); open(false);
      if (a.getAttribute("href") !== (SET.at || "/dashboard")) say(SET.only || "În desen merge doar Panoul.");
    });
  }

  const ready = frame();
  window.SHELL = { ready, say, day, small, still: window.matchMedia("(prefers-reduced-motion: reduce)") };
})();
