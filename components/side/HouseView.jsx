"use client";
// components/side/HouseView.jsx — a client's place from above, filling the box it stands in: Esri's photograph (the same tiles as
// the maps and the offers) with the place in the middle. Only a house somebody pointed at gets a pin, or its drawn roof, and a
// close view; an address, an estimate's area or a town is shown wider and without one, and the page says which it is.
import { useEffect, useRef, useState } from "react";
import { SAT_TILES } from "../../lib/satZoom.js";
import { project } from "../../lib/portfolioMap.js";

const T = 256;
// the photograph's level and how much it is enlarged, by how well the place is known
const VIEW = { pin: [18, 2.2], street: [17, 1.3], estimate: [16, 1.25], town: [14, 1.2] };

/**
 * @param {{ at: [number, number], how: string, midY?: number, roof?: { ring: string, panels: string, half: number }|null, z?: number }} p
 *   roof: the drawn sides and panels, in pixels of level 18 round `at` (lib/roofTile.js), seen whole however long the hall is;
 *   z: the level of the photograph it was drawn on
 */
export default function HouseView({ at, how, midY = 0.46, roof = null, z: level = 18 }) {
  const box = useRef(null);
  const [size, setSize] = useState(null), [ready, setReady] = useState(0);
  useEffect(() => {
    const el = box.current, look = () => setSize((s) => (s && s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    look();
    const watch = new ResizeObserver(look);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const [z0, k1] = VIEW[how] || VIEW.street, z = roof ? level : z0;
  const k0 = roof?.half && size?.w ? Math.min(k1, Math.max(0.5, Math.min(size.w * 0.46, size.h * 0.4) / roof.half)) : k1, k = roof ? k0 * 2 ** (18 - level) : k0;
  const c = project(at[0], at[1], z), tiles = [];
  if (size?.w && size.h) {
    const x0 = c.x - size.w / 2 / k, y0 = c.y - (size.h * midY) / k;
    for (let x = Math.floor(x0 / T); x <= Math.floor((x0 + size.w / k) / T); x++) {
      for (let y = Math.floor(y0 / T); y <= Math.floor((y0 + size.h / k) / T); y++) {
        tiles.push({ src: SAT_TILES.replace("{z}", z).replace("{y}", y).replace("{x}", x), left: (x * T - c.x) * k, top: (y * T - c.y) * k });
      }
    }
  }
  return (
    <div className="hs" ref={box} aria-hidden="true">
      {/* shown once every piece has come or failed, so the picture never fills in square by square */}
      <div className={"hs-stage" + (tiles.length && ready >= tiles.length ? " in" : "")} style={{ top: `${midY * 100}%` }}>
        {tiles.map((p) => (
          // eslint-disable-next-line @next/next/no-img-element -- map tiles, sized and placed by hand
          <img key={p.src} src={p.src} alt="" decoding="async" draggable={false} onLoad={() => setReady((n) => n + 1)} onError={(e) => { e.currentTarget.style.visibility = "hidden"; setReady((n) => n + 1); }}
            style={{ left: p.left, top: p.top, width: T * k + 0.6, height: T * k + 0.6 }} />
        ))}
        {roof ? <svg className="hs-roof" width="1" height="1"><g transform={`scale(${k0})`}><path className="ring" d={roof.ring} /><path className="pv" d={roof.panels} /></g></svg>
          : how === "pin" && (
            <svg className="hs-pin" width="34" height="44" viewBox="-17 -42 34 44"><path d="M0 0C-3-9-13-15-13-26a13 13 0 0 1 26 0C13-15 3-9 0 0Z" /><circle cy="-26" r="4.6" /></svg>
          )}
      </div>
    </div>
  );
}
