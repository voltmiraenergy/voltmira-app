// Drawing only. The client's house from above: Esri's picture at zoom 18 (the newest one over Moldova), placed so the house
// sits at a chosen point of the box. An exact place gets its roof (or a pin); an approximate one gets neither, and says so.
(() => {
  const T = 256, Z = 18;
  const tile = (x, y, z) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}?blankTile=false`;
  const world = (lat, lon, z) => {
    const n = 2 ** z * T, r = (lat * Math.PI) / 180;
    return { x: ((lon + 180) / 360) * n, y: ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n };
  };

  // Vila Popescu's roof, measured on that picture (pixels at zoom 18), with the 13 panels of its offer
  const O = { x: 152013 * T, y: 92178 * T };
  const ROOF = { popescu: { ring: [[254, 377], [271, 353], [293, 374], [278, 399]], ridge: [[262.6, 376.4], [283.6, 376.2]], rows: [
    { from: [254, 377], dir: [0.737, 0.676], up: [0.676, -0.737], u: 7.6, v: 1.1, n: 6 },
    { from: [254, 377], dir: [0.737, 0.676], up: [0.676, -0.737], u: 14.6, v: 6.1, n: 1 },
    { from: [278, 399], dir: [0.514, -0.857], up: [-0.857, -0.514], u: 5.9, v: 1.1, n: 6 },
  ] } };
  const PW = 2.78, PH = 4.67;

  function roofSvg(id, c) {
    const R = ROOF[id]; if (!R) return "";
    const P = ([x, y]) => [x + O.x - c.x, y + O.y - c.y];
    const pts = (a) => a.map((p) => P(p).map((v) => v.toFixed(2)).join(",")).join(" ");
    let k = 0; const panels = R.rows.flatMap((r) => Array.from({ length: r.n }, (_, i) => {
      const at = (u, v) => [r.from[0] + r.dir[0] * u + r.up[0] * v, r.from[1] + r.dir[1] * u + r.up[1] * v];
      const u = r.u + i * (PW + 0.12), g = [at(u, r.v), at(u + PW, r.v), at(u + PW, r.v + PH), at(u, r.v + PH)];
      return `<polygon class="hs-panel" style="--i:${k++}" points="${pts(g)}"/>`;
    }));
    return `<polygon class="hs-ring" points="${pts(R.ring)}"/>${panels.join("")}`;
  }

  function sharp(k) {
    const id = `hs-sharp-${Math.round(k * 10)}`; if (!document.getElementById(id)) document.body.insertAdjacentHTML("beforeend", `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="${id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="${(1.15 * k).toFixed(2)}" result="b"/><feComposite in="SourceGraphic" in2="b" operator="arithmetic" k1="0" k2="2.1" k3="-1.1" k4="0"/></filter></svg>`);
    return id;
  }

  /**
   * @param {HTMLElement} box   fills its nearest positioned parent
   * @param {{lat:number,lon:number,exact?:boolean,roof?:string}} place
   * @param {{scale?:number,fx?:number,fy?:number,z?:number}} o  fx, fy: where the house sits, as a share of the box
   */
  function house(box, place, o = {}) {
    const { scale = place.exact ? 3.1 : 1.35, fx = 0.5, fy = 0.5, z = Z } = o;
    const c = world(place.lat, place.lon, z), got = new Map(); let R = null;
    box.classList.add("hs"); box.textContent = "";
    const stage = document.createElement("div"); stage.className = "hs-stage"; box.append(stage);
    const photo = document.createElement("canvas"); photo.className = "hs-photo"; stage.append(photo); if (scale > 1.6) photo.style.filter = `url(#${sharp(scale)})`;
    if (place.exact && z === Z) {
      const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      s.setAttribute("class", "hs-roof"); s.setAttribute("aria-hidden", "true"); s.setAttribute("width", scale); s.setAttribute("height", scale); s.setAttribute("viewBox", "0 0 1 1");
      s.innerHTML = place.roof ? roofSvg(place.roof, c) : `<g class="hs-pin" transform="scale(${(1 / scale).toFixed(4)})"><path d="M0 0C-3-9-13-15-13-26a13 13 0 0 1 26 0C13-15 3-9 0 0Z"/><circle cy="-26" r="4.6"/></g>`;
      stage.append(s);
    }
    const put = (k) => { const i = got.get(k), [x, y] = k.split("/"); if (i.naturalWidth) photo.getContext("2d").drawImage(i, (x - R.x0) * T, (y - R.y0) * T); };
    const count = () => { const all = [...got.values()], n = all.filter((i) => i.naturalWidth).length; photo.dataset.pieces = `${n}/${all.length}`; photo.classList.toggle("in", all.every((i) => i.complete)); };
    const fill = () => {
      const w = box.clientWidth, h = box.clientHeight; if (!w || !h) return;
      stage.style.left = `${fx * 100}%`; stage.style.top = `${fy * 100}%`; 
      const pad = 24, x0 = c.x - (fx * w + pad) / scale, x1 = c.x + ((1 - fx) * w + pad) / scale, y0 = c.y - (fy * h + pad) / scale, y1 = c.y + ((1 - fy) * h + pad) / scale;
      const N = { x0: Math.floor(x0 / T), x1: Math.floor(x1 / T), y0: Math.floor(y0 / T), y1: Math.floor(y1 / T) };
      if (R && N.x0 >= R.x0 && N.x1 <= R.x1 && N.y0 >= R.y0 && N.y1 <= R.y1) return;
      R = R ? { x0: Math.min(R.x0, N.x0), x1: Math.max(R.x1, N.x1), y0: Math.min(R.y0, N.y0), y1: Math.max(R.y1, N.y1) } : N;
      photo.width = (R.x1 - R.x0 + 1) * T; photo.height = (R.y1 - R.y0 + 1) * T; photo.style.width = `${photo.width * scale}px`; photo.style.left = `${(R.x0 * T - c.x) * scale}px`; photo.style.top = `${(R.y0 * T - c.y) * scale}px`; for (const k of got.keys()) put(k);
      for (let tx = R.x0; tx <= R.x1; tx++) for (let ty = R.y0; ty <= R.y1; ty++) {
        const k = `${tx}/${ty}`; if (got.has(k)) continue;
        const i = new Image(); got.set(k, i); i.onload = () => { put(k); count(); }; i.onerror = count; i.src = tile(tx, ty, z);
      }
    };
    fill(); new ResizeObserver(fill).observe(box);
    return box;
  }

  /** The small tile of a list row: the drawn roof when there is one, else the initials. */
  function rowTile(c) {
    if (c.place && c.place.roof) {
      const R = ROOF[c.place.roof], w = world(c.place.lat, c.place.lon, Z), cx = w.x - O.x, cy = w.y - O.y;
      return `<span class="tl roof" aria-hidden="true"><svg viewBox="${(cx - 23.2).toFixed(1)} ${(cy - 27.6).toFixed(1)} 48 48"><g transform="translate(${(w.x - O.x).toFixed(2)} ${(w.y - O.y).toFixed(2)})">${roofSvg(c.place.roof, w)}</g></svg></span>`;
    }
    return `<span class="tl" aria-hidden="true">${c.ini}</span>`;
  }
  /** The same roof as map coordinates, for the map in idea 2. */
  function roof(id) {
    const R = ROOF[id]; if (!R) return null;
    const n = 2 ** Z * T, ll = ([x, y]) => { const m = Math.PI * (1 - (2 * (y + O.y)) / n); return [(Math.atan(Math.sinh(m)) * 180) / Math.PI, ((x + O.x) / n) * 360 - 180]; };
    const at = (r, u, v) => [r.from[0] + r.dir[0] * u + r.up[0] * v, r.from[1] + r.dir[1] * u + r.up[1] * v];
    return { ring: R.ring.map(ll), panels: R.rows.flatMap((r) => Array.from({ length: r.n }, (_, i) => { const u = r.u + i * (PW + 0.12); return [at(r, u, r.v), at(r, u + PW, r.v), at(r, u + PW, r.v + PH), at(r, u, r.v + PH)].map(ll); })) };
  }
  window.HOUSE = { house, rowTile, world, roof };
})();
