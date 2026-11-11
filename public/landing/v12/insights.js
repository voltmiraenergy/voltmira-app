// public/landing/v12/insights.js: the Europe bars and the market figures of the /insights page, set in the page's language and brought in as they are scrolled to.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const lang = document.documentElement.lang || "en";
const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const nf = (n, d = 0) => { try { return new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n); } catch (e) { return n.toFixed(d); } };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);

/* ==================================================================================== 3. Europe and the market */
(function numbers() {
  const bars = $("#euBars");
  if (bars) {
    $$(".eu-row", bars).forEach((row, i) => { row.style.setProperty("--i", i); const v = $(".eu-v", row); if (v) v.textContent = nf(+v.dataset.n); });
    if (!("IntersectionObserver" in window)) bars.classList.add("in");
  }
  const market = $("#market");
  if (market) {
    const spans = $$("[data-n]", market);
    const fmt = (n, el) => nf(n, String(el.dataset.n).includes(".") ? 1 : 0);
    spans.forEach((el) => { el.textContent = fmt(+el.dataset.n, el); });
    const run = () => {
      if (reduce) return;
      spans.forEach((el) => {
        const target = +el.dataset.n, t0 = performance.now(), dur = 1300;
        const step = (now) => { const f = ease((now - t0) / dur); el.textContent = fmt(target * f, el); if (now - t0 < dur) requestAnimationFrame(step); else el.textContent = fmt(target, el); };
        el.textContent = fmt(0, el); requestAnimationFrame(step);
      });
    };
    if ("IntersectionObserver" in window) { const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.35 }); io.observe($(".mstats", market)); }
  }
})();
