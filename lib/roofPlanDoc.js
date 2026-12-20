// lib/roofPlanDoc.js: the roof plan the crew takes up the ladder, as one self-contained HTML document (A4 landscape, two
// pages) that app/api/projects/[id]/roof-plan-pdf renders to PDF. Pure: no I/O, no clock, no network; everything it draws
// comes from the saved roof (projects.site_design) and the same fits the designer, the quote and the offer use.
//
// Page 1 is the drawing: every side with its edge lengths on the slope (bold where measured on site), the panels coloured
// and numbered by string, obstacles and trees, the year's shade, rails, the electrical points and the cable routes, with a
// north arrow, a scale bar and the legend. Page 2 holds the tables: the sides, the inverter's inputs, the parts to order
// (quantities, never prices) and the cable runs, with the assumptions written out.
import { project, compassLabel, slopeAreaM2, RACK_ROOFS } from "./roofLayout.js";
import { edgeLengths } from "./roofShapes.js";
import { roofShade } from "./roofShade.js";
import { cableRuns, routeLengthM } from "./roofStrings.js";
import { placedFits, stringsFor } from "./roofWiring.js";
import { railLengthM, clampCount } from "./mountingEstimate.js";
import { roofStatusOf } from "./roofSides.js";
import { roofShadePct } from "./skyShare.js";
import { escapeHtml as e } from "./safe.js";

// one colour per string, in order, as in the designer; the number always goes with it
export const STRING_COLORS = ["#E8642D", "#3B82D6", "#D9A21B", "#8E5BD9", "#1FA38A", "#D6457E", "#6E9E2A", "#4D5BD6"];
// a roof hook every 1.2 m of rail: a common spacing, stated as an assumption to confirm with the mounting maker
export const HOOK_SPACING_M = 1.2;
const SHADE_HATCH = 0.1;

const T = {
  title: { en: "Roof plan", ro: "Planul acoperișului", ru: "План крыши" },
  sat: { en: "Designed from satellite imagery: measure on site before ordering.", ro: "Proiectat din imagini din satelit: măsoară la fața locului înainte de comandă.", ru: "Спроектировано по спутниковым снимкам: замерьте на объекте перед заказом." },
  ver: { en: "Verified on site, {d}.", ro: "Verificat la fața locului, {d}.", ru: "Проверено на объекте, {d}." },
  verNoDate: { en: "Verified on site.", ro: "Verificat la fața locului.", ru: "Проверено на объекте." },
  panels: { en: "Panels", ro: "Panouri", ru: "Панели" },
  power: { en: "Power", ro: "Putere", ru: "Мощность" },
  strings: { en: "Strings", ro: "Șiruri", ru: "Цепочки" },
  shade: { en: "Shade on the direct sun", ro: "Umbră din soarele direct", ru: "Тень на прямом солнце" },
  shadeE: { en: "Energy lost to shade", ro: "Energie pierdută din umbră", ru: "Потеря энергии от тени" },
  legend: { en: "Legend", ro: "Legendă", ru: "Обозначения" },
  lgString: { en: "S{n}: {np}", ro: "S{n}: {np}", ru: "S{n}: {np}" },
  lgNoString: { en: "Panel in no string", ro: "Panou fără șir", ru: "Панель без цепочки" },
  lgHatch: { en: "Hatched: loses more than 10% of its direct sun to shade", ro: "Hașurat: pierde peste 10% din soarele direct din cauza umbrei", ru: "Штриховка: теряет больше 10% прямого солнца из-за тени" },
  lgObstacle: { en: "Obstacle, with its height above the roof", ro: "Obstacol, cu înălțimea deasupra acoperișului", ru: "Препятствие и его высота над крышей" },
  lgTree: { en: "Tree", ro: "Copac", ru: "Дерево" },
  lgRail: { en: "Mounting rail", ro: "Șină de montaj", ru: "Монтажный рельс" },
  lgDc: { en: "DC cable, roof to inverter", ro: "Cablu DC, acoperiș la invertor", ru: "Кабель DC, крыша к инвертору" },
  lgAc: { en: "AC cable, inverter to meter", ro: "Cablu AC, invertor la contor", ru: "Кабель AC, инвертор к счётчику" },
  lgBold: { en: "Lengths on the slope, in metres; bold ones were measured on site.", ro: "Lungimi pe pantă, în metri; cele îngroșate au fost măsurate la fața locului.", ru: "Длины по скату в метрах; жирные замерены на объекте." },
  lgArrow: { en: "A circled number is a side, numbered as in the table on page 2; its arrow points down the slope.", ro: "Numărul încercuit e partea acoperișului, numerotată ca în tabelul de la pagina 2; săgeata arată în josul pantei.", ru: "Число в кружке означает скат, как в таблице на странице 2; стрелка показывает вниз по скату." },
  lgPanelNo: { en: "Panel label: string, then its place in the string (3-1 is the first panel of S3).", ro: "Eticheta panoului: șirul, apoi locul în șir (3-1 e primul panou din S3).", ru: "Подпись панели: цепочка и место в ней (3-1 означает первую панель S3)." },
  mk_mainPanel: { en: "TP: main panel board", ro: "TP: tablou principal", ru: "TP: главный щит" },
  mk_meter: { en: "C: meter", ro: "C: contor", ru: "C: счётчик" },
  mk_inverter: { en: "INV: inverter", ro: "INV: invertor", ru: "INV: инвертор" },
  mk_secondaryPanel: { en: "TS: secondary board", ro: "TS: tablou secundar", ru: "TS: доп. щит" },
  north: { en: "N", ro: "N", ru: "С" },
  tSides: { en: "Sides", ro: "Părțile acoperișului", ru: "Скаты" },
  cSide: { en: "Side", ro: "Partea", ru: "Скат" },
  cFaces: { en: "Faces", ro: "Orientare", ru: "Направление" },
  cPitch: { en: "Pitch", ro: "Înclinare", ru: "Наклон" },
  cRoof: { en: "Roof", ro: "Acoperiș", ru: "Кровля" },
  cArea: { en: "Area on the slope", ro: "Suprafață pe pantă", ru: "Площадь по скату" },
  cPanels: { en: "Panels", ro: "Panouri", ru: "Панели" },
  cShade: { en: "Shade", ro: "Umbră", ru: "Тень" },
  racks: { en: "racks at {t}°", ro: "suporturi la {t}°", ru: "стойки {t}°" },
  tInputs: { en: "Inverter inputs", ro: "Intrările invertorului", ru: "Входы инвертора" },
  invLine: { en: "{name}. A string holds {min} to {max} of these panels, sized for {cold} °C mornings and {hot} °C cells.", ro: "{name}. Un șir are între {min} și {max} din aceste panouri, calculat pentru dimineți de {cold} °C și celule la {hot} °C.", ru: "{name}. В цепочке от {min} до {max} таких панелей, рассчитано на утро {cold} °C и ячейки {hot} °C." },
  noInv: { en: "The quote has no inverter, so the strings are not planned.", ro: "Oferta nu are invertor, deci șirurile nu sunt planificate.", ru: "В расчёте нет инвертора, цепочки не спланированы." },
  noPanel: { en: "The panel has no electrical data on file, so the strings are not planned.", ro: "Panoul nu are date electrice înregistrate, deci șirurile nu sunt planificate.", ru: "У панели нет электрических данных, цепочки не спланированы." },
  incompat: { en: "This panel and the quote's inverter do not work together: no string length stays inside its voltage window.", ro: "Panoul și invertorul din ofertă nu merg împreună: nicio lungime de șir nu rămâne în fereastra de tensiune.", ru: "Панель и инвертор несовместимы: ни одна длина цепочки не попадает в окно напряжения." },
  cInput: { en: "Input", ro: "Intrare", ru: "Вход" },
  cStr: { en: "Strings", ro: "Șiruri", ru: "Цепочки" },
  cPer: { en: "Panels each", ro: "Panouri pe șir", ru: "Панелей в цепочке" },
  cVoc: { en: "Voltage, coldest", ro: "Tensiune la frig", ru: "Напряжение в мороз" },
  cVmp: { en: "Voltage, hottest", ro: "Tensiune la căldură", ru: "Напряжение в жару" },
  cA: { en: "Current", ro: "Curent", ru: "Ток" },
  over: { en: "over the limit", ro: "peste limită", ru: "выше предела" },
  mixed: { en: "Input {l} takes sides facing different ways.", ro: "Intrarea {l} preia părți orientate diferit.", ru: "Вход {l} объединяет скаты с разным направлением." },
  left: { en: "{n} panels are in no string: no string length fits them.", ro: "{n} panouri nu sunt în niciun șir: nicio lungime nu li se potrivește.", ru: "Панелей без цепочки: {n}. Ни одна длина не подходит." },
  tParts: { en: "Parts to order", ro: "Piese de comandat", ru: "Детали к заказу" },
  pPanels: { en: "Panels", ro: "Panouri", ru: "Панели" },
  pRails: { en: "Mounting rail", ro: "Șină de montaj", ru: "Монтажный рельс" },
  pEnd: { en: "End clamps", ro: "Cleme de capăt", ru: "Торцевые зажимы" },
  pMid: { en: "Middle clamps", ro: "Cleme de mijloc", ru: "Средние зажимы" },
  pHooks: { en: "Roof hooks, about", ro: "Cârlige de acoperiș, circa", ru: "Кровельные крюки, около" },
  pHooksNote: { en: "one every {s} m of rail: confirm the spacing with the mounting maker for this roof and its snow load", ro: "unul la fiecare {s} m de șină: confirmă distanța cu producătorul sistemului pentru acest acoperiș și sarcina de zăpadă", ru: "один на каждые {s} м рельса: уточните шаг у производителя крепежа для этой крыши и снеговой нагрузки" },
  pRacks: { en: "Racks, flat roof or ground", ro: "Suporturi, acoperiș plat sau sol", ru: "Стойки, плоская крыша или земля" },
  pRacksN: { en: "{n} rows", ro: "{n} rânduri", ru: "рядов: {n}" },
  pDc: { en: "DC solar cable", ro: "Cablu solar DC", ru: "Солнечный кабель DC" },
  pAc: { en: "AC cable", ro: "Cablu AC", ru: "Кабель AC" },
  pCableNote: { en: "from the routes drawn, before any spare", ro: "din traseele desenate, fără rezervă", ru: "по нарисованным трассам, без запаса" },
  tCables: { en: "Cable routes", ro: "Traseele cablurilor", ru: "Трассы кабелей" },
  cRoute: { en: "Route", ro: "Traseu", ru: "Трасса" },
  cKind: { en: "Kind", ro: "Tip", ru: "Тип" },
  cMap: { en: "On the map", ro: "Pe hartă", ru: "По карте" },
  cDrop: { en: "Up or down", ro: "Pe verticală", ru: "По вертикали" },
  cCable: { en: "Cable", ro: "Cablu", ru: "Кабель" },
  dcK: { en: "DC, {s} strings, two wires each", ro: "DC, {s} șiruri, câte două fire", ru: "DC, {s} цепочек, по два провода" },
  acK: { en: "AC", ro: "AC", ru: "AC" },
  tNotes: { en: "How these figures were worked out", ro: "Cum au fost calculate cifrele", ru: "Как получены цифры" },
  n1: { en: "Lengths on the slope come from the drawing and each side's pitch. The drawing follows the satellite picture, which can be off by a few tens of centimetres; the bold lengths were measured on site.", ro: "Lungimile pe pantă vin din desen și din înclinarea fiecărei părți. Desenul urmează imaginea din satelit, care poate greși cu câteva zeci de centimetri; lungimile îngroșate au fost măsurate la fața locului.", ru: "Длины по скату получены из чертежа и наклона каждого ската. Чертёж повторяет спутниковый снимок, который может ошибаться на несколько десятков сантиметров; жирные длины замерены на объекте." },
  n2: { en: "Shade is the share of the direct sun on clear days that what is drawn blocks, every half hour on the 15th of each month. The energy lost is less, since light from the open sky still reaches the panels: each month only the direct share of the light at the house (PVGIS) is taken off. The quote's production counts it.", ro: "Umbra este partea din soarele direct din zilele senine oprită de ce e desenat, la fiecare jumătate de oră, pe 15 ale fiecărei luni. Energia pierdută e mai mică, fiindcă lumina cerului ajunge în continuare la panouri: în fiecare lună se scade doar partea directă a luminii de la casă (PVGIS). Producția din ofertă ține cont de ea.", ru: "Тень показывает долю прямого солнца в ясные дни, которую закрывает нарисованное, каждые полчаса 15-го числа каждого месяца. Потеря энергии меньше: свет неба всё равно доходит до панелей, поэтому каждый месяц вычитается только прямая доля света у дома (PVGIS). Выработка в расчёте это учитывает." },
  n2not: { en: "Shade is the share of the direct sun on clear days that what is drawn blocks, every half hour on the 15th of each month. The quote's production does not count it yet: open the roof designer once to count it.", ro: "Umbra este partea din soarele direct din zilele senine oprită de ce e desenat, la fiecare jumătate de oră, pe 15 ale fiecărei luni. Producția din ofertă nu ține cont încă de ea: deschide o dată proiectantul acoperișului ca să fie calculată.", ru: "Тень показывает долю прямого солнца в ясные дни, которую закрывает нарисованное, каждые полчаса 15-го числа каждого месяца. Выработка в расчёте её пока не учитывает: откройте конструктор крыши один раз, чтобы она была учтена." },
  n3cat: { en: "Strings stay inside the inverter's maximum voltage on the coldest morning, its tracking voltage on the hottest afternoon and each input's current limit. Some of these limits are typical values for this kind of equipment from the supplier catalog, not read from the maker's datasheet: check them against the datasheets before ordering.", ro: "Șirurile rămân sub tensiunea maximă a invertorului în cea mai rece dimineață, peste tensiunea lui de urmărire în cea mai caldă după-amiază și sub curentul fiecărei intrări. Unele dintre aceste limite sunt valori tipice pentru acest fel de echipament, din catalogul furnizorilor, nu citite din fișa tehnică a producătorului: verifică-le cu fișele tehnice înainte de comandă.", ru: "Цепочки укладываются в максимальное напряжение инвертора в самое холодное утро, в его напряжение слежения в самый жаркий день и в ток каждого входа. Часть этих пределов взята как типичные значения для такого оборудования из каталога поставщиков, а не из паспорта производителя: сверьте их с паспортами перед заказом." },
  hand: { en: "The strings were set by hand in the roof design.", ro: "Șirurile au fost așezate de mână în proiectarea acoperișului.", ru: "Цепочки собраны вручную в проекте крыши." },
  leftHand: { en: "{n} panels are in no string.", ro: "{n} panouri nu sunt în niciun șir.", ru: "Панелей без цепочки: {n}." },
  uneven: { en: "Input {l} has strings of different lengths in parallel: the input runs at the shorter one's voltage.", ro: "Intrarea {l} are în paralel șiruri de lungimi diferite: intrarea lucrează la tensiunea celui mai scurt.", ru: "На входе {l} параллельно стоят цепочки разной длины: вход работает на напряжении короткой." },
  src_measured: { en: "measured", ro: "măsurată", ru: "замерен" },
  src_typed: { en: "typed in", ro: "introdusă", ru: "введён" },
  src_estimated: { en: "estimated", ro: "estimată", ru: "оценка" },
  pitchEst: { en: "The pitch of side {s} is an estimate: measure it before ordering. The rows, the rails and the hooks depend on it.", ro: "Înclinarea părții {s} este estimată: măsoar-o înainte de comandă. Rândurile, șinele și cârligele depind de ea.", ru: "Наклон ската {s} оценён на глаз: замерьте его перед заказом. От него зависят ряды, рельсы и крюки." },
  pitchEstMany: { en: "The pitch of sides {s} is an estimate: measure them before ordering. The rows, the rails and the hooks depend on it.", ro: "Înclinarea părților {s} este estimată: măsoar-o înainte de comandă. Rândurile, șinele și cârligele depind de ea.", ru: "Наклон скатов {s} оценён на глаз: замерьте его перед заказом. От него зависят ряды, рельсы и крюки." },
  n3: { en: "Strings stay inside the inverter's maximum voltage on the coldest morning, its tracking voltage on the hottest afternoon and each input's current limit, from the datasheets on file.", ro: "Șirurile rămân sub tensiunea maximă a invertorului în cea mai rece dimineață, peste tensiunea lui de urmărire în cea mai caldă după-amiază și sub curentul fiecărei intrări, din fișele tehnice înregistrate.", ru: "Цепочки укладываются в максимальное напряжение инвертора в самое холодное утро, в его напряжение слежения в самый жаркий день и в ток каждого входа, по имеющимся паспортам." },
  n4: { en: "Parts are quantities to order, not prices.", ro: "Piesele sunt cantități de comandat, nu prețuri.", ru: "Детали указаны количеством к заказу, без цен." },
  mismatch: { en: "This plan shows {np}; the quote has {q}. The roof design's button that puts its panels in the quote brings the two together.", ro: "Planul arată {np}; oferta are {q}. Butonul din proiectare care trece panourile în ofertă le aduce la același număr.", ru: "На плане {np}, в расчёте {q}. Кнопка в проекте крыши, которая переносит панели в предложение, выравнивает их." },
  empty: { en: "No roof has been drawn for this project yet.", ro: "Încă nu a fost desenat niciun acoperiș pentru acest proiect.", ru: "Для этого проекта крыша ещё не нарисована." },
  footer: { en: "{company}. Roof plan for {title}, {date}. Prepared with VoltMira Studio.", ro: "{company}. Planul acoperișului pentru {title}, {date}. Pregătit cu VoltMira Studio.", ru: "{company}. План крыши: {title}, {date}. Подготовлено в VoltMira Studio." },
};
const ROOF_LABEL = {
  tile: { ro: "Țiglă", en: "Tile", ru: "Черепица" }, metalTile: { ro: "Țiglă metalică", en: "Metal tile", ru: "Металлочерепица" },
  fibreCement: { ro: "Ardezie", en: "Fibre-cement", ru: "Шифер" }, trapezoidal: { ro: "Tablă cutată", en: "Trapezoidal sheet", ru: "Профлист" },
  standingSeam: { ro: "Tablă fălțuită", en: "Standing seam", ru: "Фальц" }, flat: { ro: "Plat", en: "Flat", ru: "Плоская" }, ground: { ro: "Sol", en: "Ground", ru: "Земля" },
};
const KIND_LABEL = {
  chimney: { ro: "Coș", en: "Chimney", ru: "Дымоход" }, vent: { ro: "Ventilație", en: "Vent", ru: "Вентиляция" }, pipe: { ro: "Țeavă", en: "Pipe", ru: "Труба" },
  skylight: { ro: "Fereastră", en: "Skylight", ru: "Окно" }, dormer: { ro: "Lucarnă", en: "Dormer", ru: "Слуховое окно" }, tree: { ro: "Copac", en: "Tree", ru: "Дерево" },
  other: { ro: "Altceva", en: "Other", ru: "Другое" },
};
const MARKER_ABBR = { mainPanel: "TP", meter: "C", inverter: "INV", secondaryPanel: "TS" };
const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU" };

/**
 * Everything the plan shows, worked out once: the panels placed (fitSidesFor, then the count the designer was set to), the
 * year's shade, the strings for the quote's inverter, the cable runs and the parts. Exported so the test reads the numbers.
 * @param {object} siteDesign  projects.site_design
 * @param {{panel?:object, shape?:object, inverter?:object|null, inverters?:number, market?:string}} gear  as lib/roofWiring.js
 *   wiringGear gives it: `panel` for the strings' electrical values, `shape` (else `panel`) for the size the panels are fitted at
 */
export function roofPlanData(siteDesign, { panel, shape, inverter = null, inverters = 1, market, count: placeCount } = {}) {
  const sd = siteDesign && typeof siteDesign === "object" ? siteDesign : {};
  const planes = (Array.isArray(sd.planes) ? sd.planes : []).filter((p) => Array.isArray(p?.polygon) && p.polygon.length >= 3);
  if (!planes.length) return { empty: true };
  // as many as the designer placed: its "how many panels" choice is saved with the roof, read the same way it reads it
  // (lib/roofWiring.js, shared with the designer, the design checks and the offer)
  const fits = placedFits(sd, shape || panel, placeCount);
  const count = fits.reduce((s, f) => s + (f.panels?.length || 0), 0);
  let shade = { sides: [], lossPct: 0 };
  try { if (count) shade = roofShade(sd, fits); } catch { /* no shade figures: the plan still draws */ }
  // the strings set by hand in the designer while they still fit these panels, else the automatic ones
  let wiring = null;
  if (count) {
    try { wiring = stringsFor(fits, sd.wiring, { panel, inverter, inverters, market }); } catch { wiring = null; }
  }
  const nStrings = wiring?.strings?.length || 0;
  const runs = cableRuns(sd.cables, nStrings);
  const pitched = fits.filter((f) => !RACK_ROOFS.includes(planes.find((p) => p.id === f.id)?.roofType));
  const racks = fits.filter((f) => RACK_ROOFS.includes(planes.find((p) => p.id === f.id)?.roofType));
  const rowsOf = (list) => list.flatMap((f) => (Array.isArray(f.rows) ? f.rows : []).filter((r) => Number(r.count) > 0));
  const allRows = rowsOf(fits);
  const hooks = rowsOf(pitched).reduce((s, r) => s + 2 * (Math.ceil((Number(r.lengthM) || 0) / HOOK_SPACING_M) + 1), 0);
  const clamps = clampCount(allRows);
  const parts = {
    panels: count, railM: railLengthM(allRows), endClamps: clamps.end, midClamps: clamps.mid, hooks, rackRows: rowsOf(racks).length,
    dcM: runs.dcM, acM: runs.acM,
  };
  const kw = Math.round(((count * (Number(panel?.watt) || 0)) / 1000) * 100) / 100;
  const st = roofStatusOf(sd) || { kind: "satellite", at: null };
  return { planes, fits, count, kw, shade, wiring, runs, parts, status: st.kind, verifiedAt: st.at };
}

// the place of every panel in its string: "3-1" is the first panel of S3
function panelLabels(wiring) {
  const out = new Map();
  for (const st of wiring?.strings || []) st.panels.forEach(({ side, i }, k) => out.set(`${side}:${i}`, { no: st.no, k: k + 1 }));
  return out;
}

/**
 * The drawing, as an SVG: north up, to scale, everything in local metres round the first corner of the first side.
 * @returns {string}
 */
export function roofPlanSvg(data, siteDesign, { lang = "ro", width = 1000, height = 700 } = {}) {
  const t = (k, v) => fill(T[k]?.[lang] || T[k]?.en || k, v);
  const loc = LOCS[lang] || "ro-RO";
  const nf = (n, d = 1) => Number(n).toLocaleString(loc, { minimumFractionDigits: d, maximumFractionDigits: d });
  const [lat0, lon0] = data.planes[0].polygon[0];
  const xy = (ring) => project(ring, lat0, lon0);
  const obstacles = (Array.isArray(siteDesign?.obstacles) ? siteDesign.obstacles : []).filter((o) => Array.isArray(o?.polygon) && o.polygon.length >= 3);
  const markers = (Array.isArray(siteDesign?.markers) ? siteDesign.markers : []).filter((m) => Number.isFinite(Number(m?.lat)) && Number.isFinite(Number(m?.lon)) && MARKER_ABBR[m.type]);
  const cables = (Array.isArray(siteDesign?.cables) ? siteDesign.cables : []).filter((c) => Array.isArray(c?.path) && c.path.length >= 2);

  // the frame: everything drawn, with room round it for the labels
  const pts = [
    ...data.planes.flatMap((p) => xy(p.polygon)), ...obstacles.flatMap((o) => xy(o.polygon)),
    ...markers.map((m) => xy([[Number(m.lat), Number(m.lon)]])[0]), ...cables.flatMap((c) => xy(c.path)),
  ];
  const minx = Math.min(...pts.map((p) => p[0])), maxx = Math.max(...pts.map((p) => p[0]));
  const miny = Math.min(...pts.map((p) => p[1])), maxy = Math.max(...pts.map((p) => p[1]));
  const pad = 56;
  const s = Math.min((width - 2 * pad) / Math.max(1, maxx - minx), (height - 2 * pad - 30) / Math.max(1, maxy - miny));
  const ox = pad + ((width - 2 * pad) - (maxx - minx) * s) / 2, oy = pad + ((height - 2 * pad - 30) - (maxy - miny) * s) / 2;
  const X = (x) => +(ox + (x - minx) * s).toFixed(1), Y = (y) => +(oy + (maxy - y) * s).toFixed(1);
  const S = ([x, y]) => [X(x), Y(y)];
  const P = (ring) => ring.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ");
  const f1 = (n) => n.toFixed(1);

  // what is already drawn, in drawing units: every label looks for a place that covers none of it
  const taken = [];
  const take = (poly) => taken.push({ poly, box: boxOf(poly) });
  const clash = (poly) => {
    const b = boxOf(poly);
    if (b[0] < 3 || b[1] < 3 || b[2] > width - 3 || b[3] > height - 3) return 1e6;
    const pts = samplesOf(poly);
    let n = 0;
    for (const it of taken) {
      if (it.box[2] < b[0] || it.box[0] > b[2] || it.box[3] < b[1] || it.box[1] > b[3]) continue;
      for (const q of pts) if (inPoly(q, it.poly)) n++;
      for (const q of it.poly) if (inPoly(q, poly)) n++;
    }
    return n;
  };
  // the first of the places that clashes with nothing, else the one that clashes least
  const bestOf = (cands, extra) => {
    let best = null;
    for (const c of cands) {
      const n = clash(c.poly) + (extra ? extra(c) : 0);
      if (!best || n < best.n) best = { ...c, n };
      if (n === 0) break;
    }
    return best;
  };

  const base = [], labels = [];
  base.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" class="plan-svg" font-family="Inter, system-ui, sans-serif">`);
  base.push(`<defs><pattern id="hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="#0B1F16" stroke-width="1.6" stroke-opacity=".55"/></pattern>`
    + `<marker id="arr" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#142A21"/></marker></defs>`);
  base.push(`<rect width="${width}" height="${height}" fill="#FFFFFF"/>`);

  // the sides
  for (const p of data.planes) base.push(`<polygon points="${P(xy(p.polygon))}" fill="#EEF6F0" stroke="#2E7D52" stroke-width="1.6" stroke-linejoin="round"/>`);
  // trees and obstacles
  for (const o of obstacles) {
    const r = xy(o.polygon);
    const tree = o.kind === "tree";
    base.push(`<polygon points="${P(r)}" fill="${tree ? "#E2EDD5" : "#F6DDD6"}" stroke="${tree ? "#6E8F3E" : "#C4543B"}" stroke-width="1.3"${tree ? ' stroke-dasharray="4 3"' : ""}/>`);
    take(r.map(S));
  }
  // rails, then panels coloured by string, the hatched ones losing more than a tenth of their direct sun to shade
  const numbers = panelLabels(data.wiring);
  for (const f of data.fits) {
    for (const row of f.rows || []) {
      for (const rail of [row.rail1, row.rail2]) if (Array.isArray(rail) && rail.length === 2) { const r = xy(rail); base.push(`<line x1="${X(r[0][0])}" y1="${Y(r[0][1])}" x2="${X(r[1][0])}" y2="${Y(r[1][1])}" stroke="#8A97A3" stroke-width="1.1"/>`); }
    }
    const sh = data.shade.sides.find((x) => x.id === f.id);
    (f.panels || []).forEach((ring, i) => {
      const r = xy(ring);
      const lb = numbers.get(`${f.id}:${i}`);
      const color = lb ? STRING_COLORS[(lb.no - 1) % STRING_COLORS.length] : "#5B6B7A";
      base.push(`<polygon points="${P(r)}" fill="${lb ? mix(color, 0.3) : "#DCE6EF"}" stroke="${color}" stroke-width="1.1"/>`);
      if (sh && sh.panels[i] > SHADE_HATCH) base.push(`<polygon points="${P(r)}" fill="url(#hatch)" stroke="none"/>`);
      take(r.map(S));
      if (lb) {
        const c = [r.reduce((a, q) => a + q[0], 0) / r.length, r.reduce((a, q) => a + q[1], 0) / r.length];
        const w = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]) * s, h = Math.hypot(r[3][0] - r[0][0], r[3][1] - r[0][1]) * s;
        const text = `${lb.no}-${lb.k}`;
        const fs = Math.max(5, Math.min(13, Math.min(w, h) * 0.42, (Math.max(w, h) * 0.9) / (text.length * 0.62)));
        base.push(`<text x="${X(c[0])}" y="${Y(c[1])}" font-size="${fs.toFixed(1)}" font-weight="700" fill="#142A21" text-anchor="middle" dominant-baseline="central">${text}</text>`);
      }
    });
  }
  // cable routes; each leg kept clear of labels
  for (const c of cables) {
    const r = xy(c.path).map(S);
    const dc = c.kind !== "ac";
    base.push(`<polyline points="${r.map((q) => q.join(",")).join(" ")}" fill="none" stroke="${dc ? "#E8642D" : "#3B82D6"}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"${dc ? "" : ' stroke-dasharray="9 6"'}/>`);
    // a line is thin: kept as a chain of small squares along it, so a label crossing it is seen
    for (let i = 0; i + 1 < r.length; i++) {
      const [a, b] = [r[i], r[i + 1]];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 5));
      for (let k = 0; k <= n; k++) take(quad(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n, 6, 6));
    }
  }
  // the electrical points
  for (const m of markers) {
    const [x, y] = S(xy([[Number(m.lat), Number(m.lon)]])[0]);
    const ab = MARKER_ABBR[m.type];
    const w = 10 + ab.length * 7;
    base.push(`<rect x="${f1(x - w / 2)}" y="${f1(y - 9)}" width="${w}" height="18" rx="3" fill="#142A21" stroke="#fff" stroke-width="1.5"/><text x="${x}" y="${y}" font-size="9.5" font-weight="800" fill="#fff" text-anchor="middle" dominant-baseline="central">${ab}</text>`);
    take(quad(x, y, w + 4, 22));
  }
  // north arrow, top right, and a scale bar, bottom left
  base.push(`<g transform="translate(${width - 34} 40)"><circle r="17" fill="#fff" stroke="#142A21" stroke-width="1.3"/><path d="M0 -13 L6 8 L0 4 L-6 8 Z" fill="#142A21"/><text y="-21" font-size="12" font-weight="800" text-anchor="middle" fill="#142A21">${e(t("north"))}</text></g>`);
  take(quad(width - 34, 36, 44, 56));
  const nice = [1, 2, 5, 10, 20, 50, 100].find((m) => m * s >= 70) || 100;
  const bw = nice * s;
  base.push(`<g transform="translate(24 ${height - 24})"><rect x="0" y="-6" width="${f1(bw / 2)}" height="6" fill="#142A21"/><rect x="${f1(bw / 2)}" y="-6" width="${f1(bw / 2)}" height="6" fill="#fff" stroke="#142A21" stroke-width="1"/>`
    + `<text x="0" y="-11" font-size="10" fill="#142A21">0</text><text x="${f1(bw)}" y="-11" font-size="10" fill="#142A21" text-anchor="end">${nice} m</text></g>`);
  take(quad(24 + bw / 2, height - 34, bw + 8, 26));

  // each side: its number in a circle (the row in the table on page 2), an arrow down its slope, and its facing and pitch;
  // the place inside the side nearest its middle that covers no panel, else the number and arrow alone
  data.planes.forEach((p, k) => {
    const sp = xy(p.polygon).map(S);
    const [bx0, by0, bx1, by1] = boxOf(sp);
    const cx = sp.reduce((a, q) => a + q[0], 0) / sp.length, cy = sp.reduce((a, q) => a + q[1], 0) / sp.length;
    const flat = RACK_ROOFS.includes(p.roofType);
    const facing = `${compassLabel(Number(p.azimuthDeg) || 0, lang)}, ${flat ? t("racks", { t: Math.round(p.tiltDeg) }) : Math.round(Number(p.tiltDeg) || 0) + "°"}`;
    const az = (Number(p.azimuthDeg) || 0) * (Math.PI / 180);
    const ux = -Math.sin(az), uy = Math.cos(az);
    const step = Math.max(4, Math.min(bx1 - bx0, by1 - by0) / 18);
    const spots = [];
    for (let x = bx0; x <= bx1; x += step) for (let y = by0; y <= by1; y += step) if (inPoly([x, y], sp)) spots.push([x, y]);
    spots.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cy) - Math.hypot(b[0] - cx, b[1] - cy));
    if (!spots.length) spots.push([cx, cy]);
    const fit = (w) => spots.map(([x, y]) => ({ x, y, w, poly: quad(x, y, w, 20) })).filter((c) => c.poly.every((q) => inPoly(q, sp)));
    const full = 40 + textW(facing, 10.5, true);
    let pick = bestOf(fit(full));
    if (!pick || pick.n > 0) {
      const small = bestOf(fit(40)) || { ...bestOf(spots.slice(0, 40).map(([x, y]) => ({ x, y, w: 40, poly: quad(x, y, 40, 20) }))), w: 40 };
      if (!pick || small.n < pick.n) pick = small;
    }
    take(pick.poly);
    const L = pick.x - pick.w / 2;
    const ax = L + 29, ay = pick.y;
    let g = `<circle cx="${f1(L + 10)}" cy="${f1(ay)}" r="9" fill="#fff" stroke="#142A21" stroke-width="1.4"/>`
      + `<text x="${f1(L + 10)}" y="${f1(ay)}" font-size="10.5" font-weight="800" fill="#142A21" text-anchor="middle" dominant-baseline="central">${k + 1}</text>`
      + `<line x1="${f1(ax - ux * 7)}" y1="${f1(ay - uy * 7)}" x2="${f1(ax + ux * 6)}" y2="${f1(ay + uy * 6)}" stroke="#142A21" stroke-width="2" marker-end="url(#arr)"/>`;
    if (pick.w > 40) g += `<text x="${f1(L + 40)}" y="${f1(ay)}" font-size="10.5" font-weight="600" fill="#142A21" dominant-baseline="central" paint-order="stroke" stroke="#fff" stroke-width="3">${e(facing)}</text>`;
    labels.push(g);
  });

  // edge lengths on the slope: each edge once (a ridge or a hip is shared by two sides), beside it outside its side where
  // there is room, bold when measured on site
  const seen = new Set();
  data.planes.forEach((p) => {
    const flat = RACK_ROOFS.includes(p.roofType);
    const lens = edgeLengths(p.polygon, flat ? 0 : p.tiltDeg, p.azimuthDeg);
    const r = xy(p.polygon);
    const cx = r.reduce((a, q) => a + q[0], 0) / r.length, cy = r.reduce((a, q) => a + q[1], 0) / r.length;
    r.forEach((a, i) => {
      const b = r[(i + 1) % r.length];
      const key = [a, b].map((q) => `${Math.round(q[0] * 20)},${Math.round(q[1] * 20)}`).sort().join("|");
      if (seen.has(key)) return;
      seen.add(key);
      if (Math.hypot(b[0] - a[0], b[1] - a[1]) * s < 26) return;
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      let nx = -(b[1] - a[1]), ny = b[0] - a[0];
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl; ny /= nl;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
      let ang = (Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180) / Math.PI;
      if (ang > 90) ang -= 180; else if (ang < -90) ang += 180;
      const bold = !!(Array.isArray(p.edgesMeasured) && p.edgesMeasured[i]);
      const text = nf(lens[i]?.slope ?? 0, 2);
      const w = textW(text, 11, bold), h = 13;
      const cands = [];
      for (const off of [10, 20, -11]) for (const tt of [0.5, 0.38, 0.62, 0.26, 0.74]) {
        const px = X(a[0] + (b[0] - a[0]) * tt) + nx * off, py = Y(a[1] + (b[1] - a[1]) * tt) - ny * off;
        cands.push({ x: px, y: py, poly: quad(px, py, w, h, ang) });
      }
      const pick = bestOf(cands);
      take(pick.poly);
      labels.push(`<text x="${f1(pick.x)}" y="${f1(pick.y)}" font-size="11" font-weight="${bold ? 800 : 500}" fill="#142A21" text-anchor="middle" dominant-baseline="central" transform="rotate(${ang.toFixed(1)} ${f1(pick.x)} ${f1(pick.y)})" paint-order="stroke" stroke="#fff" stroke-width="3">${text}</text>`);
    });
  });

  // the length of each cable route on the map, beside its longest leg
  for (const c of cables) {
    const r = xy(c.path).map(S);
    const dc = c.kind !== "ac";
    const text = `${nf(routeLengthM(c.path), 1)} m`;
    const w = textW(text, 10, true);
    const legs = r.slice(0, -1).map((a, i) => [a, r[i + 1]]).sort(([a, b], [c2, d]) => Math.hypot(d[0] - c2[0], d[1] - c2[1]) - Math.hypot(b[0] - a[0], b[1] - a[1]));
    const cands = [];
    for (const [a, b] of legs) {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
      for (const tt of [0.5, 0.3, 0.7]) for (const off of [10, -10, 18, -18]) {
        const px = a[0] + (b[0] - a[0]) * tt + nx * off, py = a[1] + (b[1] - a[1]) * tt + ny * off;
        cands.push({ x: px, y: py, poly: quad(px, py, w, 13) });
      }
    }
    const pick = bestOf(cands);
    if (!pick) continue;
    take(pick.poly);
    labels.push(`<text x="${f1(pick.x)}" y="${f1(pick.y)}" font-size="10" font-weight="700" fill="${dc ? "#A9441A" : "#245C9E"}" text-anchor="middle" dominant-baseline="central" paint-order="stroke" stroke="#fff" stroke-width="3">${text}</text>`);
  }

  // each obstacle's name and height, beside it where nothing else is
  for (const o of obstacles) {
    const sp = xy(o.polygon).map(S);
    const [bx0, by0, bx1, by1] = boxOf(sp);
    const cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2;
    const name = (KIND_LABEL[o.kind] || KIND_LABEL.other)[lang] || (KIND_LABEL[o.kind] || KIND_LABEL.other).en;
    const hM = Number(o.heightM);
    const text = `${name}${hM > 0 ? " " + nf(hM, 1) + " m" : ""}`;
    const w = textW(text, 9.5, true), h = 12;
    const cands = [{ x: cx, y: cy, poly: quad(cx, cy, w, h) }];
    // inside a big outline (a tree's crown) its middle is a fine place; beside a small one, around it
    if (bx1 - bx0 < w + 6 || by1 - by0 < h + 6) cands.length = 0;
    // round it in eight directions, touching it first, then a little and further away
    const hw = (bx1 - bx0) / 2, hh = (by1 - by0) / 2;
    for (const g of [4, 16, 32]) for (const [sx, sy] of [[0, -1], [0, 1], [1, 0], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]]) {
      const px = cx + sx * (hw + w / 2 + g), py = cy + sy * (hh + h / 2 + g);
      cands.push({ x: px, y: py, poly: quad(px, py, w, h), far: g > 4 });
    }
    // a label away from its obstacle gets a line back to it, and that line should not cross panels either
    const leader = (c) => {
      if (!c.far) return 0;
      const L = Math.hypot(c.x - cx, c.y - cy) || 1;
      let n = 0;
      for (let d = Math.max(hw, hh) + 2; d < L - 8; d += 4) {
        const q = [cx + ((c.x - cx) * d) / L, cy + ((c.y - cy) * d) / L];
        if (taken.some((it) => q[0] >= it.box[0] && q[0] <= it.box[2] && q[1] >= it.box[1] && q[1] <= it.box[3] && inPoly(q, it.poly))) n++;
      }
      return n;
    };
    // its own outline is taken: the label may sit on it when that is the best there is
    const own = taken.findIndex((it) => it.poly.length === sp.length && it.poly.every((q, i) => q[0] === sp[i][0] && q[1] === sp[i][1]));
    const saved = own >= 0 ? taken.splice(own, 1)[0] : null;
    const pick = bestOf(cands, leader);
    if (saved) taken.push(saved);
    take(pick.poly);
    // moved away to find room: a thin line back to the obstacle
    if (pick.far) labels.push(`<line x1="${f1(cx)}" y1="${f1(cy)}" x2="${f1(pick.x)}" y2="${f1(pick.y)}" stroke="#7A2E1F" stroke-width="0.9"/>`);
    labels.push(`<text x="${f1(pick.x)}" y="${f1(pick.y)}" font-size="9.5" font-weight="700" fill="#7A2E1F" text-anchor="middle" dominant-baseline="central" paint-order="stroke" stroke="#fff" stroke-width="3">${e(text)}</text>`);
  }
  base.push(...labels, "</svg>");
  return base.join("");
}

/**
 * The roof plan as one HTML document, ready for lib/renderProposalPdf.js renderHtmlPdf.
 * @param {object} siteDesign  projects.site_design
 * @param {object} opts
 * @param {string} [opts.lang="ro"]
 * @param {object} [opts.panel]  the designer's panel (lib/supplierCatalog.js findPanel(layout.panelId))
 * @param {object|null} [opts.inverter]  the quote's inverter (register entry with its trackers, else the catalog's)
 * @param {string} [opts.inverterName]
 * @param {number} [opts.inverters=1]
 * @param {string} [opts.market]
 * @param {number|null} [opts.quoteModules]  the quote's panel count, to say so when the plan shows another
 * @param {string} [opts.title]  the project
 * @param {string} [opts.address]
 * @param {string} [opts.company]
 * @param {string} [opts.date]  already worded for the language
 */
export function roofPlanHtml(siteDesign, opts = {}) {
  const lang = ["en", "ro", "ru"].includes(opts.lang) ? opts.lang : "ro";
  const t = (k, v) => fill(T[k]?.[lang] || T[k]?.en || k, v);
  const loc = LOCS[lang];
  const nf = (n, d = 0) => Number(n || 0).toLocaleString(loc, { minimumFractionDigits: d, maximumFractionDigits: d });
  const data = roofPlanData(siteDesign, opts);
  const head = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${e(t("title"))}</title><style>${CSS}</style></head><body>`;
  const top = `<header class="top"><div><h1>${e(t("title"))}</h1><p>${e(opts.title || "")}${opts.address && opts.address !== opts.title ? ", " + e(opts.address) : ""}</p></div>`
    + `<div class="meta"><b>${e(opts.company || "")}</b><span>${e(opts.date || "")}</span></div></header>`;
  if (data.empty) return `${head}${top}<p class="empty">${e(t("empty"))}</p></body></html>`;

  const mark = data.status === "verified" ? (data.verifiedAt ? t("ver", { d: data.verifiedAt }) : t("verNoDate")) : t("sat");
  const w = data.wiring;
  const perString = new Map((w?.strings || []).map((s) => [s.no, s.n]));
  const legendStrings = (w?.strings || []).slice(0, 24).map((s) => `<li><i class="sw" style="background:${mix(STRING_COLORS[(s.no - 1) % STRING_COLORS.length], 0.3)};border-color:${STRING_COLORS[(s.no - 1) % STRING_COLORS.length]}"></i>${e(t("lgString", { n: s.no, np: panelsWord(perString.get(s.no), lang) }))}</li>`).join("");
  const hatched = data.shade.sides.some((x) => (x.panels || []).some((v) => v > SHADE_HATCH));
  const markersUsed = [...new Set((Array.isArray(siteDesign?.markers) ? siteDesign.markers : []).map((m) => m?.type).filter((k) => MARKER_ABBR[k]))];
  const hasTree = (siteDesign?.obstacles || []).some((o) => o?.kind === "tree");
  const hasOb = (siteDesign?.obstacles || []).some((o) => o?.kind !== "tree");
  const cables = Array.isArray(siteDesign?.cables) ? siteDesign.cables : [];
  const mismatch = Number.isFinite(Number(opts.quoteModules)) && Number(opts.quoteModules) > 0 && Number(opts.quoteModules) !== data.count
    ? `<p class="att">${e(t("mismatch", { np: panelsWord(data.count, lang), q: Number(opts.quoteModules) }))}</p>` : "";
  // the energy the shade takes off the year, as the roof designer counted it into the quote (null: not counted yet)
  const shadeE = roofShadePct(siteDesign?.sides);
  const page1 = `<section class="page p1">${top}
    <div class="grid"><div class="drawing">${roofPlanSvg(data, siteDesign, { lang })}</div>
    <aside class="side">
      <p class="mark">${e(mark)}</p>
      <dl class="figs">
        <div><dt>${e(t("panels"))}</dt><dd>${nf(data.count)}${opts.panel ? `<small>${e(`${opts.panel.brand || ""} ${opts.panel.model || ""}, ${opts.panel.watt || ""} W`)}</small>` : ""}</dd></div>
        <div><dt>${e(t("power"))}</dt><dd>${nf(data.kw, 2)} kWp</dd></div>
        <div><dt>${e(t("strings"))}</dt><dd>${nf(w?.strings?.length || 0)}</dd></div>
        <div><dt>${e(t("shade"))}</dt><dd>${nf(data.shade.lossPct, 1)}%</dd></div>
        ${shadeE != null ? `<div><dt>${e(t("shadeE"))}</dt><dd>${nf(shadeE, 1)}%</dd></div>` : ""}
      </dl>
      ${mismatch}
      <h2>${e(t("legend"))}</h2>
      <ul class="legend">
        ${legendStrings}
        ${w?.leftover?.length || !w?.strings?.length ? `<li><i class="sw" style="background:#DCE6EF;border-color:#5B6B7A"></i>${e(t("lgNoString"))}</li>` : ""}
        ${hatched ? `<li><i class="sw hatch"></i>${e(t("lgHatch"))}</li>` : ""}
        ${hasOb ? `<li><i class="sw" style="background:#F6DDD6;border-color:#C4543B"></i>${e(t("lgObstacle"))}</li>` : ""}
        ${hasTree ? `<li><i class="sw" style="background:#E2EDD5;border-color:#6E8F3E;border-style:dashed"></i>${e(t("lgTree"))}</li>` : ""}
        <li><i class="ln" style="border-top:1.5px solid #8A97A3"></i>${e(t("lgRail"))}</li>
        ${cables.some((c) => c?.kind !== "ac") ? `<li><i class="ln" style="border-top:3px solid #E8642D"></i>${e(t("lgDc"))}</li>` : ""}
        ${cables.some((c) => c?.kind === "ac") ? `<li><i class="ln" style="border-top:3px dashed #3B82D6"></i>${e(t("lgAc"))}</li>` : ""}
        ${markersUsed.map((k) => `<li><i class="mk">${MARKER_ABBR[k]}</i>${e(capital(t("mk_" + k).replace(/^[A-Z]+: /, "")))}</li>`).join("")}
      </ul>
      <p class="small">${e(t("lgBold"))} ${e(t("lgArrow"))} ${w?.strings?.length ? e(t("lgPanelNo")) : ""}</p>
    </aside></div></section>`;

  // page 2: the tables
  const sidesRows = data.planes.map((p, k) => {
    const fit = data.fits.find((f) => f.id === p.id);
    const sh = data.shade.sides.find((x) => x.id === p.id);
    const flat = RACK_ROOFS.includes(p.roofType);
    // where the pitch came from (lib/roofSides.js tiltSource); a roof saved before it was recorded counts as typed in
    const src = ["measured", "typed", "estimated"].includes(p.tiltSource) ? p.tiltSource : "typed";
    return `<tr><th>${k + 1}</th><td>${e(compassLabel(Number(p.azimuthDeg) || 0, lang))}</td><td>${flat ? e(t("racks", { t: Math.round(p.tiltDeg) })) : `${Math.round(Number(p.tiltDeg) || 0)}°<small class="${src === "estimated" ? "est" : ""}">${e(t("src_" + src))}</small>`}</td>`
      + `<td>${e((ROOF_LABEL[p.roofType] || ROOF_LABEL.tile)[lang])}</td><td class="n">${nf(slopeAreaM2(p.polygon, flat ? 0 : p.tiltDeg), 1)} m²</td>`
      + `<td class="n">${nf(fit?.panels?.length || 0)}</td><td class="n">${sh && fit?.panels?.length ? nf(sh.lossPct, 1) + "%" : ""}</td></tr>`;
  }).join("");
  // a side with panels whose pitch is only an estimate: measured before anything is ordered
  const estimated = data.planes.map((p, k) => ({ p, k })).filter(({ p }) => !RACK_ROOFS.includes(p.roofType) && p.tiltSource === "estimated"
    && (data.fits.find((f) => f.id === p.id)?.panels?.length || 0) > 0).map(({ k }) => k + 1);
  const pitchNote = estimated.length ? `<p class="warn">${e(t(estimated.length > 1 ? "pitchEstMany" : "pitchEst", { s: estimated.join(", ") }))}</p>` : "";
  let inputs = "";
  if (!opts.inverter) inputs = `<p class="note">${e(t("noInv"))}</p>`;
  else if (w?.error === "no_panel") inputs = `<p class="note">${e(t("noPanel"))}</p>`;
  else if (w?.error === "incompatible") inputs = `<p class="warn">${e(t("incompat"))}</p>`;
  else if (w?.mppts) {
    inputs = `<p class="note">${e(t("invLine", { name: opts.inverterName || [opts.inverter.brand, opts.inverter.model].filter(Boolean).join(" "), min: w.range.min, max: w.range.max, cold: w.range.coldT, hot: w.range.hotT }))}</p>`
      + (w.mppts.length ? `<table><thead><tr><th>${e(t("cInput"))}</th><th>${e(t("cStr"))}</th><th class="n">${e(t("cPer"))}</th><th class="n">${e(t("cVoc"))}</th><th class="n">${e(t("cVmp"))}</th><th class="n">${e(t("cA"))}</th></tr></thead><tbody>`
        + w.mppts.map((m) => `<tr${m.ok ? "" : ' class="bad"'}><th>${m.label}</th><td>${m.numbers.map((no) => "S" + no).join(", ")}</td><td class="n">${m.uneven ? m.lengths.join(", ") : m.perString}</td>`
          + `<td class="n">${nf(m.vocCold, 0)} / ${nf(m.maxDcV, 0)} V</td><td class="n">${nf(m.vmpHot, 0)}${m.minMpptV ? " / " + nf(m.minMpptV, 0) : ""} V</td>`
          + `<td class="n">${nf(m.isc, 1)}${m.maxA ? " / " + nf(m.maxA, 1) : ""} A${m.ok ? "" : " (" + e(t("over")) + ")"}</td></tr>`).join("")
        + `</tbody></table>` : "")
      + w.mppts.filter((m) => m.uneven).map((m) => `<p class="warn">${e(t("uneven", { l: m.label }))}</p>`).join("")
      + w.mppts.filter((m) => m.mixed).map((m) => `<p class="note">${e(t("mixed", { l: m.label }))}</p>`).join("")
      + (w.leftover.length ? `<p class="warn">${e(t(w.hand ? "leftHand" : "left", { n: w.leftover.length }))}</p>` : "")
      + (w.hand ? `<p class="note">${e(t("hand"))}</p>` : "");
  }
  const pr = data.parts;
  const parts = `<table><tbody>
    <tr><th>${e(t("pPanels"))}</th><td class="n">${nf(pr.panels)}</td><td>${opts.panel ? e(`${opts.panel.brand || ""} ${opts.panel.model || ""}, ${opts.panel.watt || ""} W`) : ""}</td></tr>
    <tr><th>${e(t("pRails"))}</th><td class="n">${nf(pr.railM, 1)} m</td><td></td></tr>
    <tr><th>${e(t("pEnd"))}</th><td class="n">${nf(pr.endClamps)}</td><td></td></tr>
    <tr><th>${e(t("pMid"))}</th><td class="n">${nf(pr.midClamps)}</td><td></td></tr>
    ${pr.hooks ? `<tr><th>${e(t("pHooks"))}</th><td class="n">${nf(pr.hooks)}</td><td>${e(t("pHooksNote", { s: nf(HOOK_SPACING_M, 1) }))}</td></tr>` : ""}
    ${pr.rackRows ? `<tr><th>${e(t("pRacks"))}</th><td class="n">${e(t("pRacksN", { n: pr.rackRows }))}</td><td></td></tr>` : ""}
    ${pr.dcM > 0 ? `<tr><th>${e(t("pDc"))}</th><td class="n">${nf(pr.dcM, 0)} m</td><td>${e(t("pCableNote"))}</td></tr>` : ""}
    ${pr.acM > 0 ? `<tr><th>${e(t("pAc"))}</th><td class="n">${nf(pr.acM, 0)} m</td><td>${e(t("pCableNote"))}</td></tr>` : ""}
  </tbody></table>`;
  const nStrings = w?.strings?.length || 0;
  const cableTable = data.runs.routes.length ? `<h2>${e(t("tCables"))}</h2><table><thead><tr><th>${e(t("cRoute"))}</th><th>${e(t("cKind"))}</th><th class="n">${e(t("cMap"))}</th><th class="n">${e(t("cDrop"))}</th><th class="n">${e(t("cCable"))}</th></tr></thead><tbody>`
    + data.runs.routes.map((r, k) => {
      const c = cables.find((x) => x.id === r.id) || {};
      return `<tr><th>${k + 1}</th><td>${e(r.kind === "dc" ? t("dcK", { s: nStrings }) : t("acK"))}</td><td class="n">${nf(routeLengthM(c.path), 1)} m</td><td class="n">${nf(Number(c.dropM) || 0, 1)} m</td><td class="n">${nf(r.cableM, 1)} m</td></tr>`;
    }).join("") + `</tbody></table>` : "";
  const page2 = `<section class="page p2">
    <div class="cols"><div>
      <h2>${e(t("tSides"))}</h2>
      <table><thead><tr><th>${e(t("cSide"))}</th><th>${e(t("cFaces"))}</th><th>${e(t("cPitch"))}</th><th>${e(t("cRoof"))}</th><th class="n">${e(t("cArea"))}</th><th class="n">${e(t("cPanels"))}</th><th class="n">${e(t("cShade"))}</th></tr></thead><tbody>${sidesRows}</tbody></table>
      ${pitchNote}
      <h2>${e(t("tInputs"))}</h2>${inputs}
    </div><div>
      <h2>${e(t("tParts"))}</h2>${parts}
      ${cableTable}
      <h2>${e(t("tNotes"))}</h2>
      <ul class="notes"><li>${e(t("n1"))}</li><li>${e(t(shadeE != null || !(data.shade.lossPct > 0) ? "n2" : "n2not"))}</li>${opts.inverter ? `<li>${e(t(opts.source && (opts.source.panel === "catalog" || opts.source.inverter === "catalog") ? "n3cat" : "n3"))}</li>` : ""}<li>${e(t("n4"))}</li></ul>
    </div></div>
    <footer>${e(t("footer", { company: opts.company || "VoltMira", title: opts.title || opts.address || "", date: opts.date || "" }))}</footer>
  </section>`;
  return `${head}${page1}${page2}</body></html>`;
}

// drawing helpers, in drawing units (x right, y down)
function boxOf(poly) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of poly) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return [x0, y0, x1, y1];
}
function inPoly([x, y], poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// a w x h rectangle round (cx, cy), turned by deg as SVG turns it
function quad(cx, cy, w, h, deg = 0) {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), sn = Math.sin(r);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * sn, cy + x * sn + y * c]);
}
// points spread over a four-cornered shape, kept off its very edge
function samplesOf(q) {
  const out = [];
  for (const v of [0.15, 0.5, 0.85]) for (const u of [0.06, 0.28, 0.5, 0.72, 0.94]) {
    const ax = q[0][0] + (q[1][0] - q[0][0]) * u, ay = q[0][1] + (q[1][1] - q[0][1]) * u;
    const bx = q[3][0] + (q[2][0] - q[3][0]) * u, by = q[3][1] + (q[2][1] - q[3][1]) * u;
    out.push([ax + (bx - ax) * v, ay + (by - ay) * v]);
  }
  return out;
}
// a label's width at this size, a little generous so neighbours never touch
const textW = (text, fs, bold) => String(text).length * fs * (bold ? 0.6 : 0.56) + 2;

// "22 panels", "22 de panouri" (Romanian takes "de" from 20 up), "22 панели" (Russian counts in three forms)
export function panelsWord(n, lang) {
  const k = Math.abs(Math.round(Number(n) || 0)), m10 = k % 10, m100 = k % 100;
  if (lang === "ro") return k === 1 ? "1 panou" : (m100 >= 20 || (k > 0 && m100 === 0)) ? `${k} de panouri` : `${k} panouri`;
  if (lang === "ru") return `${k} ${m10 === 1 && m100 !== 11 ? "панель" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "панели" : "панелей"}`;
  return k === 1 ? "1 panel" : `${k} panels`;
}
const capital = (x) => String(x).charAt(0).toUpperCase() + String(x).slice(1);

function fill(s, vars) {
  let out = String(s);
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split("{" + k + "}").join(String(v));
  return out;
}
// a colour lightened toward white: k of the colour, the rest white
function mix(hex, k) {
  const n = parseInt(String(hex).slice(1), 16);
  const ch = (v) => Math.round(v * k + 255 * (1 - k)).toString(16).padStart(2, "0");
  return "#" + ch((n >> 16) & 255) + ch((n >> 8) & 255) + ch(n & 255);
}

const CSS = `
@page{size:A4 landscape;margin:10mm 11mm}
*{box-sizing:border-box}
body{margin:0;font-family:Inter,system-ui,sans-serif;color:#142A21;font-size:10.5px;line-height:1.45}
.page{break-after:page}
.page:last-child{break-after:auto}
.top{display:flex;justify-content:space-between;align-items:flex-end;gap:16px;padding-bottom:6px;border-bottom:1.5px solid #142A21;margin-bottom:8px}
h1{font-size:19px;margin:0;letter-spacing:-.01em}
.top p{margin:2px 0 0;color:#4B5A52;font-size:11px}
.meta{display:flex;flex-direction:column;align-items:flex-end;gap:2px;font-size:10.5px;color:#4B5A52}
.meta b{color:#142A21;font-size:11.5px}
.grid{display:grid;grid-template-columns:1fr 62mm;gap:8mm;align-items:start}
.drawing{border:1px solid #D9DED9;border-radius:4px;overflow:hidden}
.plan-svg{display:block;width:100%;height:auto}
.side{display:flex;flex-direction:column;gap:6px}
.mark{margin:0;padding:6px 8px;border:1px solid #142A21;border-radius:4px;font-weight:700;font-size:10.5px}
.figs{display:grid;grid-template-columns:1fr 1fr;gap:4px;margin:0}
.figs div{border:1px solid #E1E5E1;border-radius:4px;padding:5px 7px}
.figs dt{font-size:9px;color:#4B5A52}
.figs dd{margin:1px 0 0;font-size:14px;font-weight:800;font-variant-numeric:tabular-nums}
.figs small{display:block;font-size:8.5px;font-weight:500;color:#4B5A52;line-height:1.3}
h2{font-size:12px;margin:10px 0 4px}
.side h2{margin:4px 0 0}
.legend{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:3px;font-size:9.5px}
.legend li{display:flex;align-items:center;gap:6px}
.sw{flex:none;width:14px;height:10px;border:1.5px solid #5B6B7A;border-radius:2px}
.sw.hatch{background:repeating-linear-gradient(45deg,#C9D3DB 0 2px,#fff 2px 4px);border-color:#5B6B7A}
.ln{flex:none;width:16px;height:0}
.mk{flex:none;font-style:normal;font-size:8px;font-weight:800;color:#fff;background:#142A21;border-radius:2px;padding:1px 3px}
.small{font-size:9px;color:#4B5A52;margin:4px 0 0}
.warn{margin:4px 0;padding:5px 7px;border:1px solid #C4543B;border-radius:4px;color:#8A2E1E;font-size:10px}
.att{margin:4px 0;padding:5px 7px;border:1px solid #C98A12;border-radius:4px;color:#5C3F06;font-size:10px}
.note{margin:4px 0;color:#2F3D36}
.empty{font-size:13px;margin-top:20mm}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:9mm;align-items:start}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{text-align:left;vertical-align:top;padding:4px 5px;border-bottom:1px solid #E6E9E6}
thead th{font-size:9px;color:#4B5A52;font-weight:700;border-bottom:1.2px solid #142A21}
tbody th{font-weight:700}
.n{text-align:right;white-space:nowrap}
tr.bad td,tr.bad th{color:#A93A26}
td small{display:block;font-size:8.5px;color:#4B5A52;line-height:1.3}
td small.est{color:#8A2E1E;font-weight:700}
.notes{margin:0;padding-left:14px;color:#2F3D36}
.notes li{margin-bottom:3px}
footer{margin-top:8mm;padding-top:4px;border-top:1px solid #D9DED9;font-size:9px;color:#4B5A52}
`;
