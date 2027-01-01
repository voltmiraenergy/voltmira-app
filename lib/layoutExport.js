// lib/layoutExport.js: a plant's site plan as the two files other people open:
// KML for a map (Google Earth, a surveyor's phone) and DXF for a drawing
// program. The same geometry the plan shows (lib/plantLayout.js layoutFor),
// nothing worked out again: plots, land kept free, tables, inverter stations,
// cables, turbines with their keep-out circles, the plant's connection point
// and, when one is chosen, the grid point and the route to it
// (lib/gridNear.js).
//
// KML holds longitude and latitude. DXF is in metres at full size on the map
// grid usual for the place (lib/mdProjection.js), so it falls on a surveyor's
// drawing. It is written as AutoCAD R12 ASCII, the plainest version, which
// needs no object handles and opens in every program that reads DXF. Pure; no I/O.
import { layoutFor } from "./plantLayout.js";
import { chosenPoint, optionRoute } from "./gridNear.js";
import { gridFor, project } from "./mdProjection.js";

const NAMES = {
  plots: { en: "Plots", ro: "Parcele", ru: "Участки", uk: "Ділянки" },
  free: { en: "Land kept free", ro: "Teren lăsat liber", ru: "Свободные зоны", uk: "Вільні зони" },
  tables: { en: "Panel tables", ro: "Mese cu panouri", ru: "Столы с панелями", uk: "Столи з панелями" },
  stations: { en: "Inverter stations", ro: "Posturi de invertoare", ru: "Инверторные станции", uk: "Інверторні станції" },
  cables: { en: "Medium-voltage cable", ro: "Cablu de medie tensiune", ru: "Кабель среднего напряжения", uk: "Кабель середньої напруги" },
  turbines: { en: "Wind turbines", ro: "Turbine eoliene", ru: "Ветровые турбины", uk: "Вітрові турбіни" },
  keepout: { en: "Turbine keep-out", ro: "Zona liberă din jurul turbinelor", ru: "Зона вокруг турбин", uk: "Зона навколо турбін" },
  windCables: { en: "Turbine cable", ro: "Cablul turbinelor", ru: "Кабель турбин", uk: "Кабель турбін" },
  connection: { en: "Connection point of the plant", ro: "Punctul de conexiune al centralei", ru: "Точка подключения станции", uk: "Точка підключення станції" },
  route: { en: "Route to the grid", ro: "Traseul până la rețea", ru: "Трасса до сети", uk: "Траса до мережі" },
  grid: { en: "Grid point", ro: "Punctul din rețea", ru: "Точка сети", uk: "Точка мережі" },
  note: { en: "Indicative plan from VoltMira. Measure the site before any work.", ro: "Plan orientativ din VoltMira. Măsurați terenul înaintea oricărei lucrări.", ru: "Ориентировочный план из VoltMira. До работ измерьте участок.", uk: "Орієнтовний план із VoltMira. До робіт виміряйте ділянку." },
  straight: { en: "straight line, not a route", ro: "linie dreaptă, nu un traseu", ru: "прямая линия, не трасса", uk: "пряма лінія, не траса" },
};
const nm = (k, lang) => NAMES[k][lang] || NAMES[k].en;
export const FILE_NAMES = NAMES;

/** One entry per layer: what is drawn, how, and in which colour. aci: AutoCAD's colour number. */
const LAYERS = [
  { id: "plots", dxf: "VM_PLOT", aci: 2, kml: "ff4ad5ff", width: 3 },
  { id: "free", dxf: "VM_KEEP_FREE", aci: 1, kml: "ff4d48e5", width: 2 },
  { id: "tables", dxf: "VM_TABLES", aci: 5, kml: "ffffe3cf", width: 1, fill: "b35f3a1e" },
  { id: "stations", dxf: "VM_STATIONS", aci: 6, kml: "ffef46d9", width: 2, fill: "99ef46d9" },
  { id: "cables", dxf: "VM_CABLE_MV", aci: 30, kml: "ff1c9fff", width: 3 },
  { id: "turbines", dxf: "VM_TURBINES", aci: 4, kml: "fff8bd38", width: 2 },
  { id: "keepout", dxf: "VM_TURBINE_KEEPOUT", aci: 8, kml: "fff8bd38", width: 1 },
  { id: "windCables", dxf: "VM_CABLE_WIND", aci: 140, kml: "fff8bd38", width: 3 },
  { id: "connection", dxf: "VM_CONNECTION", aci: 3, kml: "ff481de1", width: 2 },
  { id: "route", dxf: "VM_GRID_ROUTE", aci: 7, kml: "ffffffff", width: 4 },
  { id: "grid", dxf: "VM_GRID_POINT", aci: 3, kml: "ff481de1", width: 2 },
];

/**
 * What a plant's plan holds, by layer, in [lat, lon].
 * @param {object} pl  a normalised plant
 * @returns {null | { layers: { id:string, items: { shape:"ring"|"line"|"point", pts:number[][], label?:string, flag?:string }[] }[] }}
 */
export function planLayers(pl) {
  const r = layoutFor(pl).result;
  if (!r || (!r.tables.length && !r.turbines.length)) return null;
  const ring = (pts, label) => ({ shape: "ring", pts, label });
  const line = (pts, label) => ({ shape: "line", pts, label });
  const point = (p, label) => ({ shape: "point", pts: [[p.lat, p.lon]], label });
  const out = {
    plots: pl.layout.plots.map((p, i, all) => ring(p, all.length > 1 ? String(i + 1) : "")),
    free: (pl.layout.exclusions || []).map((e) => ring(e.ring || e)),
    tables: r.tables.map((t) => ring(t.corners)),
    stations: r.stations.map((s) => ring(s.corners, String(s.n))),
    cables: r.cables.map((c) => line(c)),
    turbines: r.turbines.map((t) => point(t, String(t.n))),
    keepout: r.turbines.map((t) => ring(t.exclusion)),
    windCables: (r.windCables || []).map((c) => line(c)),
    connection: r.connection ? [point(r.connection)] : [],
    route: [], grid: [],
  };
  // only a point the user chose: the nearest one is the app's guess, not part of the plan
  const chosen = pl.grid?.choice ? chosenPoint(pl.grid) : null;
  if (chosen?.to) {
    const drawn = optionRoute(pl.grid, chosen);
    out.grid = [point(chosen.to, [chosen.name, `${chosen.kvAt} kV`].filter(Boolean).join(", "))];
    if (drawn.drawn && drawn.points?.length > 1) out.route = [line(drawn.points)];
    else if (pl.lat != null) out.route = [{ ...line([[pl.lat, pl.lon], [chosen.to.lat, chosen.to.lon]]), flag: "straight" }];
  }
  return { layers: LAYERS.map((l) => ({ ...l, items: out[l.id] })).filter((l) => l.items.length) };
}

const xml = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The plan as a KML document; null without a plan. */
export function layoutKml(pl, lang = "en") {
  const plan = planLayers(pl);
  if (!plan) return null;
  const pos = (pts) => pts.map(([lat, lon]) => `${lon.toFixed(7)},${lat.toFixed(7)},0`).join(" ");
  const place = (l, it, i) => {
    const name = [nm(l.id, lang), it.label || (l.items.length > 1 ? String(i + 1) : "")].filter(Boolean).join(" ") + (it.flag ? ` (${nm(it.flag, lang)})` : "");
    const closed = [...it.pts, it.pts[0]];
    const geo = it.shape === "point" ? `<Point><coordinates>${pos(it.pts)}</coordinates></Point>`
      : it.shape === "line" ? `<LineString><tessellate>1</tessellate><coordinates>${pos(it.pts)}</coordinates></LineString>`
        : `<Polygon><outerBoundaryIs><LinearRing><coordinates>${pos(closed)}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
    return `<Placemark><name>${xml(name)}</name><styleUrl>#${l.id}</styleUrl>${geo}</Placemark>`;
  };
  const style = (l) => `<Style id="${l.id}"><LineStyle><color>${l.kml}</color><width>${l.width}</width></LineStyle><PolyStyle><color>${l.fill || "00ffffff"}</color><fill>${l.fill ? 1 : 0}</fill></PolyStyle></Style>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2"><Document>
<name>${xml(pl.name || "VoltMira")}</name>
<description>${xml(nm("note", lang))}</description>
${plan.layers.map(style).join("\n")}
${plan.layers.map((l) => `<Folder><name>${xml(nm(l.id, lang))}</name>\n${l.items.map((it, i) => place(l, it, i)).join("\n")}\n</Folder>`).join("\n")}
</Document></kml>
`;
}

const TEXT_MAX = 240;
/**
 * Text a DXF reader of any age takes, as lines of at most TEXT_MAX characters:
 * Latin letters without their marks (many drawing fonts have none), other
 * alphabets as \U+XXXX, broken between words and never inside a code.
 */
export function dxfLines(s) {
  const word = (w) => [...w.normalize("NFD").replace(/[\u0300-\u036f]/g, (m, i, all) => (/[a-z]/i.test(all[i - 1]) ? "" : m)).normalize("NFC")]
    .map((c) => (/[\x20-\x7e]/.test(c) ? c : [...Array(c.length)].map((_, i) => "\\U+" + c.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join("")));
  const lines = [""];
  const put = (x) => { if (lines[lines.length - 1].length + x.length > TEXT_MAX) lines.push(""); lines[lines.length - 1] += x; };
  for (const w of String(s ?? "").split(/\s+/).filter(Boolean)) {
    const cs = word(w), whole = cs.join("");
    if (lines[lines.length - 1]) { if (lines[lines.length - 1].length + 1 + whole.length > TEXT_MAX) lines.push(""); else lines[lines.length - 1] += " "; }
    cs.forEach(put);
  }
  return lines;
}

/** The plan as a DXF drawing in metres; null without a plan. */
export function layoutDxf(pl, lang = "en") {
  const plan = planLayers(pl);
  if (!plan) return null;
  const at = plan.layers[0].items[0].pts[0];
  const crs = gridFor(at[0], at[1]);
  const o = [];
  const g = (code, v) => o.push(String(code), String(v));
  const n = (v) => v.toFixed(3);
  const xy = (p) => project(p[0], p[1], crs);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const body = [];
  const e = (...pairs) => { for (let i = 0; i < pairs.length; i += 2) body.push(String(pairs[i]), String(pairs[i + 1])); };
  const text = (layer, [x, y], h, s) => e(0, "TEXT", 8, layer, 10, n(x), 20, n(y), 30, "0.0", 40, h, 1, s);
  for (const l of plan.layers) {
    for (const it of l.items) {
      const pts = it.pts.map(xy);
      for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
      if (it.shape === "point") {
        e(0, "POINT", 8, l.dxf, 10, n(pts[0][0]), 20, n(pts[0][1]), 30, "0.0");
        e(0, "CIRCLE", 8, l.dxf, 10, n(pts[0][0]), 20, n(pts[0][1]), 30, "0.0", 40, l.id === "turbines" ? "4.0" : "3.0");
      } else {
        e(0, "POLYLINE", 8, l.dxf, 66, 1, 10, "0.0", 20, "0.0", 30, "0.0", 70, it.shape === "ring" ? 1 : 0);
        for (const [x, y] of pts) e(0, "VERTEX", 8, l.dxf, 10, n(x), 20, n(y), 30, "0.0");
        e(0, "SEQEND", 8, l.dxf);
      }
      const label = [it.label, it.flag && nm(it.flag, lang)].filter(Boolean).join(", ");
      if (label) {
        const mid = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
        text(l.dxf, it.shape === "point" ? [pts[0][0] + 5, pts[0][1] + 5] : mid, l.id === "stations" ? "3.0" : "6.0", dxfLines(label)[0]);
      }
    }
  }
  // what the drawing is, under it
  const lines = [pl.name || "VoltMira", `${crs.name} (EPSG:${crs.epsg}), m`, nm("note", lang), ...plan.layers.map((l) => `${l.dxf}: ${nm(l.id, lang)}`)].flatMap(dxfLines);
  lines.forEach((s, i) => text("VM_TEXT", [x0, y0 - 12 - i * 8], "5.0", s));
  y0 -= 12 + lines.length * 8;

  g(0, "SECTION"); g(2, "HEADER");
  g(9, "$ACADVER"); g(1, "AC1009");
  g(9, "$INSBASE"); g(10, "0.0"); g(20, "0.0"); g(30, "0.0");
  g(9, "$EXTMIN"); g(10, n(x0)); g(20, n(y0)); g(30, "0.0");
  g(9, "$EXTMAX"); g(10, n(x1)); g(20, n(y1)); g(30, "0.0");
  g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "TABLES");
  g(0, "TABLE"); g(2, "LTYPE"); g(70, 1);
  g(0, "LTYPE"); g(2, "CONTINUOUS"); g(70, 0); g(3, "Solid line"); g(72, 65); g(73, 0); g(40, "0.0");
  g(0, "ENDTAB");
  g(0, "TABLE"); g(2, "LAYER"); g(70, plan.layers.length + 2);
  for (const [name, aci] of [["0", 7], ...plan.layers.map((l) => [l.dxf, l.aci]), ["VM_TEXT", 7]]) { g(0, "LAYER"); g(2, name); g(70, 0); g(62, aci); g(6, "CONTINUOUS"); }
  g(0, "ENDTAB");
  g(0, "TABLE"); g(2, "STYLE"); g(70, 1);
  g(0, "STYLE"); g(2, "STANDARD"); g(70, 0); g(40, "0.0"); g(41, "1.0"); g(50, "0.0"); g(71, 0); g(42, "2.5"); g(3, "arial.ttf"); g(4, "");
  g(0, "ENDTAB"); g(0, "ENDSEC");
  g(0, "SECTION"); g(2, "ENTITIES"); for (const x of body) o.push(x); g(0, "ENDSEC"); g(0, "EOF");
  return o.join("\r\n") + "\r\n";
}

/** The grid the drawing is on, for the line beside the buttons. */
export function planCrs(pl) {
  const p = pl?.layout?.plots?.[0]?.[0];
  return p ? gridFor(p[0], p[1]) : null;
}
