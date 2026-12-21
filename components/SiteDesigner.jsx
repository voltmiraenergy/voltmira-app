"use client";
// components/SiteDesigner.jsx — the roof survey workspace. The installer draws
// each side of the roof (its own pitch, facing and material) and whatever is
// in the way on real satellite imagery; the chosen module is fitted into every
// side, skipping obstacles, and the real price, payback and CO2 for that many
// panels show beside the map before anything touches the quote.
//
// Full screen: the map on the left with the drawing tools floating over it,
// and on the right the roof sides, obstacles, electrical points, panel choice
// and the result with "Use in the quote". Stacked on a phone.
//
// What it saves (onChange → projects.site_design): the drawn planes, obstacles
// and markers, plus `layout` — the module, orientation and spacing chosen
// here — so the quote's rail estimate and the proposal's roof drawing fit
// panels exactly as this screen did (lib/roofLayout.js fitOptions).
//
// Esri World Imagery is the default base layer: free, no API key. When a real
// NEXT_PUBLIC_GOOGLE_MAPS_API_KEY is set (installer's own Google Cloud
// project, billing enabled — see .env.example), Google's satellite tiles are
// used instead, via the official Maps JavaScript API loaded under
// leaflet.gridlayer.googlemutant (never raw tile-server URLs, which aren't
// licensed for direct use). Leaflet + leaflet-geoman are loaded inside an
// effect because they touch `window` at load time.
import { useEffect, useMemo, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import "./SiteDesigner.css";
import {
  X, Undo2, Redo2, Pentagon, Box, TreeDeciduous, Ruler, Plug, Move, LocateFixed, Trash2,
  House, ChevronDown, ChevronRight, Info, Eye, Signpost, ImagePlus, Search,
  ArrowUp, ArrowDown, ArrowLeft, ArrowRight, RotateCcw, RotateCw, Grid2x2, Cable, Sun, FileText, Waypoints, Spline, WandSparkles,
} from "lucide-react";
import { labelLayer, LABEL_TILES, namesPref, setNamesPref } from "../lib/mapLabels.js";
import { loadGoogleSatelliteLayer } from "../lib/googleSatellite.js";
import { tilesAround, postTiles } from "../lib/tileWarm.js";
import { imageryLevel } from "../lib/satZoom.js";

const SAT_ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";
import { compassLabel, project, unproject, hullXY, slopeAreaM2, facingFromShape, limitPanels, fitSidesFor, presetRing, OBSTACLE_PRESETS, OBSTACLE_HEIGHT_DEFAULT, shadeElevationDeg, RACK_ROOFS, cleanSkip } from "../lib/roofLayout.js";
import { ROOF_SHAPES, squareRing, roofFromOutline, edgeLengths, edgeStretch, applyStretch, moveRings, turnRings, azimuthOfDown, downOf, pitchFromHeights, sideRunM } from "../lib/roofShapes.js";
import { siteCheck } from "../lib/siteCheck.js";
import { roofShade, shadedPanels } from "../lib/roofShade.js";
import { cableRuns, routeLengthM, savedWiring, movePanels, setStringInput, trackersFor } from "../lib/roofStrings.js";
import { wiringGear, stringsFor, quotePanels, autoRoofCount } from "../lib/roofWiring.js";
import { measurePhoneTilt } from "../lib/phoneTilt.js";
import { blendYields, sideSummaries, sideKey, fetchSideYield } from "../lib/sideYield.js";
import { directShares, lossOf, withLoss, roofShadePct, stepsAt, fetchSky } from "../lib/skyShare.js";
import { uploadRoofPhoto } from "../lib/photoShrink.js";
import { cleanPlace, startPlace, metersPerPixel, handleLatLon, placeFromHandle, placeAt, photoCorners } from "../lib/photoPlace.js";
import { makePhotoLayer } from "./photoLayer.js";
import { drawReadout, drawLang } from "./drawReadout.js";
import NumInput from "./NumInput.jsx";
import LogoLoader from "./LogoLoader.jsx";
import { PANELS, findPanel, recommendPanel } from "../lib/supplierCatalog.js";
import { matchSpec } from "../lib/designCheck.js";
import { SOLAR_SEASON, effectiveConsumption } from "@voltmira/engine";
import { CashflowSVG, MonthlySVG } from "../app/p/[code]/charts.jsx";
import { yearsN } from "../app/p/[code]/text.js";
import { showPreparing } from "../lib/preparingTab.js";

/* --------------------------------------------------------------- words --- */
const TX = {
  title: { en: "Roof design", ro: "Proiectare amplasament", ru: "Проект крыши", uk: "Проєкт даху" },
  noAddress: { en: "Pinned on the map", ro: "Fixat pe hartă", ru: "Отмечено на карте", uk: "Позначено на мапі" },
  undo: { en: "Undo", ro: "Anulează", ru: "Отменить", uk: "Скасувати" },
  redo: { en: "Redo", ro: "Refă", ru: "Повторить", uk: "Повторити" },
  close: { en: "Close", ro: "Închide", ru: "Закрыть", uk: "Закрити" },
  tools: { en: "Drawing tools", ro: "Unelte de desen", ru: "Инструменты", uk: "Інструменти" },
  loadingMap: { en: "Loading the satellite map", ro: "Se încarcă harta din satelit", ru: "Загружается спутниковая карта", uk: "Завантажується супутникова карта" },
  t_plane: { en: "Roof side", ro: "Parte de acoperiș", ru: "Скат", uk: "Схил" },
  t_obstacle: { en: "Obstacle", ro: "Obstacol", ru: "Препятствие", uk: "Перешкода" },
  t_tree: { en: "Tree", ro: "Copac", ru: "Дерево", uk: "Дерево" },
  t_measure: { en: "Measure", ro: "Măsoară", ru: "Измерить", uk: "Виміряти" },
  t_marker: { en: "Electrical point", ro: "Punct electric", ru: "Электроточка", uk: "Електроточка" },
  t_edit: { en: "Adjust shapes", ro: "Ajustează forme", ru: "Изменить формы", uk: "Змінити форми" },
  h_plane: { en: "Click each corner of this side of the roof. Click the first corner again to close it.", ro: "Apasă pe fiecare colț al acestei părți de acoperiș. Apasă din nou pe primul colț ca să închizi forma.", ru: "Щёлкните по каждому углу ската. Щёлкните по первому углу ещё раз, чтобы замкнуть контур.", uk: "Клацніть по кожному куту схилу. Клацніть по першому куту ще раз, щоб замкнути контур." },
  h_obstacle: { en: "Click around the chimney, roof window or dormer. Click the first point again to close it.", ro: "Apasă în jurul coșului, ferestrei de mansardă sau lucarnei. Apasă din nou pe primul punct ca să închizi forma.", ru: "Обведите дымоход, мансардное или слуховое окно. Щёлкните по первой точке, чтобы замкнуть контур.", uk: "Обведіть димар, мансардне чи слухове вікно. Клацніть по першій точці, щоб замкнути контур." },
  h_tree: { en: "Click the trunk, then click the edge of the crown.", ro: "Apasă pe trunchi, apoi pe marginea coroanei.", ru: "Нажмите на ствол, затем на край кроны.", uk: "Натисніть на стовбур, потім на край крони." },
  h_measure: { en: "Click two points to measure the distance between them.", ro: "Apasă pe două puncte ca să măsori distanța dintre ele.", ru: "Щёлкните по двум точкам, чтобы измерить расстояние.", uk: "Клацніть по двох точках, щоб виміряти відстань." },
  h_measured: { en: "{d} m between the two points. Click two more to measure again.", ro: "{d} m între cele două puncte. Apasă pe alte două ca să măsori din nou.", ru: "{d} м между точками. Щёлкните ещё две, чтобы измерить снова.", uk: "{d} м між точками. Клацніть ще дві, щоб виміряти знову." },
  h_marker: { en: "Pick what it is, then click where it sits.", ro: "Alege ce este, apoi apasă unde se află.", ru: "Выберите, что это, и щёлкните, где оно находится.", uk: "Виберіть, що це, і клацніть, де воно розташоване." },
  h_edit: { en: "Drag a corner to move it, or the dot between two corners to add one. Right-click a corner to remove it.", ro: "Trage un colț ca să-l muți sau punctul dintre două colțuri ca să adaugi unul. Click dreapta pe un colț îl șterge.", ru: "Перетащите угол, чтобы сдвинуть его, или точку между углами, чтобы добавить новый. Правый щелчок по углу удаляет его.", uk: "Перетягніть кут, щоб зсунути його, або точку між кутами, щоб додати новий. Правий клік по куту видаляє його." },
  cancel: { en: "Cancel", ro: "Anulează", ru: "Отмена", uk: "Скасувати" },
  done: { en: "Done", ro: "Gata", ru: "Готово", uk: "Готово" },
  lengths: { en: "Edge lengths", ro: "Lungimi laturi", ru: "Длины сторон", uk: "Довжини сторін" },
  names: { en: "Street names", ro: "Nume de străzi", ru: "Названия улиц", uk: "Назви вулиць" },
  recenter: { en: "Back to the house", ro: "Înapoi la casă", ru: "К дому", uk: "До будинку" },
  loading: { en: "Loading satellite imagery", ro: "Se încarcă imaginea din satelit", ru: "Загружаем спутниковый снимок", uk: "Завантажуємо супутниковий знімок" },
  loadError: { en: "The map could not load. Check the connection, then close and open the roof design again.", ro: "Harta nu s-a putut încărca. Verifică conexiunea, apoi închide și redeschide proiectarea.", ru: "Карта не загрузилась. Проверьте соединение, затем закройте и снова откройте проект крыши.", uk: "Мапа не завантажилася. Перевірте з’єднання, потім закрийте й знову відкрийте проєкт даху." },


  plane: { en: "Side {n}", ro: "Partea {n}", ru: "Скат {n}", uk: "Схил {n}" },
  planeSum: { en: "{a} m², {tilt}° pitch, faces {dir}", ro: "{a} m², înclinare {tilt}°, spre {dir}", ru: "{a} м², наклон {tilt}°, на {dir}", uk: "{a} м², нахил {tilt}°, на {dir}" },
  del: { en: "Delete {name}", ro: "Șterge {name}", ru: "Удалить: {name}", uk: "Видалити: {name}" },
  photoH: { en: "Photo over the map", ro: "Fotografie peste hartă", ru: "Фото поверх карты", uk: "Фото поверх мапи" },
  photoP: { en: "Lay a drone or phone photo over the satellite picture (one taken straight down fits best). Vents, pipes and chimneys the satellite cannot show become visible, and you can draw on top of it.", ro: "Așază o fotografie de dronă sau de telefon peste imaginea din satelit (cea făcută drept de sus se potrivește cel mai bine). Ventilațiile, țevile și coșurile pe care satelitul nu le arată devin vizibile, iar tu poți desena peste ea.", ru: "Наложите фото с дрона или телефона на спутниковый снимок (лучше всего подходит снятое строго сверху). Вентиляция, трубы и дымоходы, которых не видно со спутника, станут видны, и вы сможете рисовать поверх.", uk: "Накладіть фото з дрона чи телефона на супутниковий знімок (найкраще підходить знімок строго зверху). Вентиляція, труби й димарі, яких не видно з супутника, стануть видимими, і ви зможете малювати поверху." },
  photoOnly: { en: "This photo is shown on the offer only. Lay it over the map to draw on it.", ro: "Fotografia apare doar în ofertă. Așaz-o peste hartă ca să desenezi pe ea.", ru: "Это фото показывается только в предложении. Наложите его на карту, чтобы рисовать по нему.", uk: "Це фото показується лише в пропозиції. Накладіть його на мапу, щоб малювати по ньому." },
  photoAlign: { en: "Drag the middle dot to move the photo. Drag the square on its right edge to size and turn it. Line up a roof edge or a corner of the yard with the satellite picture below.", ro: "Trage punctul din mijloc ca să muți fotografia. Trage pătratul de pe marginea dreaptă ca s-o mărești și s-o rotești. Aliniază o margine de acoperiș sau un colț de curte cu imaginea din satelit de dedesubt.", ru: "Перетащите среднюю точку, чтобы сдвинуть фото. Перетащите квадрат на правом краю, чтобы изменить размер и повернуть. Совместите край крыши или угол двора со спутниковым снимком под фото.", uk: "Перетягніть середню точку, щоб зсунути фото. Перетягніть квадрат на правому краї, щоб змінити розмір і повернути. Сумістіть край даху чи кут двору із супутниковим знімком під фото." },
  photoAdd: { en: "Add a photo", ro: "Adaugă o fotografie", ru: "Добавить фото", uk: "Додати фото" },
  photoChange: { en: "Change photo", ro: "Schimbă fotografia", ru: "Заменить фото", uk: "Замінити фото" },
  photoBusy: { en: "Sending the photo...", ro: "Se trimite fotografia...", ru: "Отправляем фото...", uk: "Надсилаємо фото..." },
  photoFail: { en: "The photo could not be sent. Try a smaller one, or check the connection.", ro: "Fotografia nu s-a putut trimite. Încearcă una mai mică sau verifică conexiunea.", ru: "Не удалось отправить фото. Попробуйте меньшее или проверьте соединение.", uk: "Не вдалося надіслати фото. Спробуйте менше або перевірте з’єднання." },
  photoLay: { en: "Lay it over the map", ro: "Așaz-o peste hartă", ru: "Наложить на карту", uk: "Накласти на мапу" },
  photoAdjust: { en: "Move and size it on the map", ro: "Mut-o și măr-o pe hartă", ru: "Двигать и менять размер на карте", uk: "Рухати й змінювати розмір на мапі" },
  photoAdjustDone: { en: "Done placing", ro: "Gata poziționarea", ru: "Положение готово", uk: "Позицію задано" },
  photoRemove: { en: "Remove photo", ro: "Șterge fotografia", ru: "Убрать фото", uk: "Прибрати фото" },
  photoOpacity: { en: "See-through", ro: "Transparență", ru: "Прозрачность", uk: "Прозорість" },
  photoTurn: { en: "Turn", ro: "Rotire", ru: "Поворот", uk: "Поворот" },
  photoWidth: { en: "Width on the ground", ro: "Lățime pe teren", ru: "Ширина на земле", uk: "Ширина на землі" },
  photoMove: { en: "Move the photo", ro: "Mută fotografia", ru: "Сдвинуть фото", uk: "Зсунути фото" },
  photoSize: { en: "Size and turn the photo", ro: "Mărește și rotește fotografia", ru: "Размер и поворот фото", uk: "Розмір і поворот фото" },
  presetsH: { en: "One click for the small things", ro: "Un clic pentru lucrurile mici", ru: "Один щелчок для мелочей", uk: "Один клік для дрібниць" },
  presetsP: { en: "Pick one, then click the roof where it stands. It is set down at its real size; drag its corners if it is not exact.", ro: "Alege unul, apoi apasă pe acoperiș unde se află. Se așază la mărimea reală; trage de colțuri dacă nu e exact.", ru: "Выберите и щёлкните по крыше там, где он стоит. Он ставится в реальный размер; потяните за углы, если не точно.", uk: "Виберіть і клацніть по даху там, де він стоїть. Він ставиться в реальний розмір; потягніть за кути, якщо не точно." },
  h_place: { en: "Click the roof where it stands.", ro: "Apasă pe acoperiș unde se află.", ru: "Щёлкните по крыше там, где он стоит.", uk: "Клацніть по даху там, де він стоїть." },
  obHeight: { en: "Height above the roof, m", ro: "Înălțime deasupra acoperișului, m", ru: "Высота над крышей, м", uk: "Висота над дахом, м" },
  clearance: { en: "Distance kept round vents, chimneys and skylights", ro: "Distanța păstrată în jurul ventilațiilor, coșurilor și ferestrelor", ru: "Отступ вокруг вентиляции, дымоходов и окон", uk: "Відступ навколо вентиляції, димарів і вікон" },
  clearanceHelp: { en: "A thing taller than 30 cm also shades the panels north of it; the shade is worked out for the equinox at noon (sun {deg}° high). Winter, mornings and evenings are worse.", ro: "Un lucru mai înalt de 30 cm umbrește și panourile din nordul lui; umbra e calculată la echinocțiu, la amiază (soarele la {deg}°). Iarna, dimineața și seara e mai rău.", ru: "Всё выше 30 см также затеняет панели севернее; тень считается на равноденствие в полдень (солнце {deg}°). Зимой, утром и вечером хуже.", uk: "Усе вище 30 см також затінює панелі на північ; тінь розраховано на рівнодення опівдні (сонце {deg}°). Взимку, зранку й ввечері гірше." },
  planeHeight: { en: "Height above the lowest roof, m", ro: "Înălțime peste cel mai jos acoperiș, m", ru: "Высота над самой низкой крышей, м", uk: "Висота над найнижчим дахом, м" },
  planeHeightHelp: { en: "Only for a roof with steps. A side 30 cm or more higher shades the lower one beside it.", ro: "Doar pentru un acoperiș în trepte. O parte cu 30 cm sau mai sus umbrește partea mai joasă de lângă ea.", ru: "Только для крыши со ступенями. Скат на 30 см и выше затеняет соседний, более низкий.", uk: "Лише для даху зі сходинками. Схил на 30 см і вище затінює сусідній нижчий." },
  pitchEst: { en: "This pitch is an estimate: measure it, or type the real one.", ro: "Înclinarea aceasta este o estimare: măsoar-o sau scrie-o pe cea reală.", ru: "Этот наклон приблизительный: измерьте его или введите настоящий.", uk: "Цей нахил приблизний: виміряйте його або введіть справжній." },
  pitchMeasured: { en: "Measured with the phone.", ro: "Măsurată cu telefonul.", ru: "Измерено телефоном.", uk: "Виміряно телефоном." },
  pitchTyped: { en: "Entered by you.", ro: "Introdusă de tine.", ru: "Введено вами.", uk: "Введено вами." },
  pitchMeasure: { en: "Measure with the phone", ro: "Măsoară cu telefonul", ru: "Измерить телефоном", uk: "Виміряти телефоном" },
  pitchHow: { en: "Lay the phone flat on the roof slope, or along a rafter, top edge up the slope. Hold it still.", ro: "Așază telefonul pe panta acoperișului, sau de-a lungul unei căpriori, cu marginea de sus spre coamă. Ține-l nemișcat.", ru: "Положите телефон на скат или вдоль стропила, верхним краем вверх по скату. Держите неподвижно.", uk: "Покладіть телефон на схил або вздовж крокви, верхнім краєм угору по схилу. Тримайте нерухомо." },
  pitchReading: { en: "Reading...", ro: "Se citește...", ru: "Считывание...", uk: "Зчитування..." },
  pitchNoSensor: { en: "This phone or browser gives no tilt sensor. Type the pitch instead.", ro: "Telefonul sau browserul acesta nu are senzor de înclinare. Scrie înclinarea.", ru: "У этого телефона или браузера нет датчика наклона. Введите наклон.", uk: "У цього телефона чи браузера немає датчика нахилу. Введіть нахил." },
  pitchDenied: { en: "The tilt sensor was not allowed. Type the pitch instead.", ro: "Senzorul de înclinare nu a fost permis. Scrie înclinarea.", ru: "Доступ к датчику наклона не разрешён. Введите наклон.", uk: "Доступ до датчика нахилу не дозволено. Введіть нахил." },
  statusH: { en: "How this roof was designed", ro: "Cum a fost proiectat acoperișul", ru: "Как спроектирована крыша", uk: "Як спроєктовано дах" },
  status_sat: { en: "From satellite imagery", ro: "Din imagini din satelit", ru: "По спутниковым снимкам", uk: "За супутниковими знімками" },
  status_ver: { en: "Verified on site", ro: "Verificat la fața locului", ru: "Проверено на объекте", uk: "Перевірено на об’єкті" },
  statusHelp: { en: "The offer states which. Mark it verified once you have measured the roof on site.", ro: "Oferta spune care este. Marchează-l verificat după ce ai măsurat acoperișul la fața locului.", ru: "В предложении это указано. Отметьте «проверено» после замера крыши на объекте.", uk: "У пропозиції це зазначено. Позначте «перевірено» після замірів даху на об’єкті." },
  yieldSide: { en: "Sun on this side: {y} kWh per kWp, about {kwh} kWh a year.", ro: "Soarele pe această parte: {y} kWh pe kWp, circa {kwh} kWh pe an.", ru: "Солнце на этом скате: {y} кВт·ч на кВт, около {kwh} кВт·ч в год.", uk: "Сонце на цьому схилі: {y} кВт·год на кВт, близько {kwh} кВт·год на рік." },
  yieldSideShade: { en: "Sun on this side: {y} kWh per kWp, about {kwh} kWh a year, with {p}% shade taken off.", ro: "Soarele pe această parte: {y} kWh pe kWp, circa {kwh} kWh pe an, cu {p}% umbră scăzută.", ru: "Солнце на этом скате: {y} кВт·ч на кВт, около {kwh} кВт·ч в год, за вычетом тени {p}%." },
  yieldLoading: { en: "Looking up the sun for this side...", ro: "Se caută soarele pentru această parte...", ru: "Ищем данные о солнце для этого ската...", uk: "Шукаємо дані про сонце для цього схилу..." },
  yieldNone: { en: "No solar data for this side yet.", ro: "Încă nu sunt date solare pentru această parte.", ru: "Пока нет данных о солнце для этого ската.", uk: "Поки немає даних про сонце для цього схилу." },
  yieldFailed: { en: "No solar data for {n} side(s): the roof's yield counts the others.", ro: "Nu sunt date solare pentru {n} parte/părți: randamentul acoperișului le numără pe celelalte.", ru: "Нет данных о солнце для скатов: {n}. В выработке крыши учтены остальные.", uk: "Немає даних про сонце для схилів: {n}. У виробітку даху враховано решту." },
  material: { en: "Roof material", ro: "Tip acoperiș", ru: "Тип кровли", uk: "Тип покрівлі" },
  rackAngle: { en: "Angle of the racks", ro: "Unghiul suporturilor", ru: "Угол стоек", uk: "Кут стійок" },
  rackHelp: { en: "On a flat roof or the ground the panels stand on racks at this angle, with space between the rows so none shades the next (no shade from 10:00 to 14:00 on 21 December).", ro: "Pe un acoperiș plat sau pe sol, panourile stau pe suporturi la acest unghi, cu spațiu între rânduri ca niciunul să nu umbrească pe următorul (fără umbră între 10 și 14 pe 21 decembrie).", ru: "На плоской крыше или на земле панели стоят на стойках под этим углом, между рядами оставлен зазор, чтобы ни один не затенял следующий (без тени с 10 до 14 21 декабря).", uk: "На пласкому даху чи на землі панелі стоять на стійках під цим кутом, між рядами залишено проміжок, щоб жоден не затінював наступний (без тіні з 10 до 14 21 грудня)." },
  pitch: { en: "Pitch", ro: "Înclinare", ru: "Наклон", uk: "Нахил" },
  facing: { en: "Faces", ro: "Orientare", ru: "Направление", uk: "Напрямок" },
  facesDir: { en: "Faces {dir}", ro: "Spre {dir}", ru: "На {dir}", uk: "На {dir}" },
  exact: { en: "Exact angle", ro: "Unghi exact", ru: "Точный угол", uk: "Точний кут" },
  exactHelp: { en: "0 is south, −90 east, 90 west", ro: "0 e sud, −90 est, 90 vest", ru: "0 юг, −90 восток, 90 запад", uk: "0 південь, −90 схід, 90 захід" },
  guessed: { en: "Guessed from the longest edge. Pick the opposite side if the roof slopes the other way.", ro: "Dedusă din latura cea mai lungă. Alege partea opusă dacă acoperișul coboară invers.", ru: "Определено по самой длинной стороне. Выберите противоположную, если скат идёт в другую сторону.", uk: "Визначено за найдовшою стороною. Виберіть протилежну, якщо схил іде в інший бік." },

  obstacles: { en: "Obstacles", ro: "Obstacole", ru: "Препятствия", uk: "Перешкоди" },
  points: { en: "Electrical points", ro: "Puncte electrice", ru: "Электроточки", uk: "Електроточки" },

  module: { en: "Module", ro: "Modul", ru: "Модуль", uk: "Модуль" },
  fromQuote: { en: "The panel in this quote's equipment list", ro: "Panoul din lista de echipamente a ofertei", ru: "Панель из списка оборудования предложения", uk: "Панель зі списку обладнання розрахунку" },
  laid: { en: "Laid", ro: "Așezare", ru: "Раскладка", uk: "Розкладка" },
  portrait: { en: "Portrait", ro: "Portret", ru: "Вертикально", uk: "Вертикально" },
  landscape: { en: "Landscape", ro: "Peisaj", ru: "Горизонтально", uk: "Горизонтально" },
  auto: { en: "Most fit", ro: "Maxim", ru: "Максимум", uk: "Максимум" },
  setback: { en: "Distance from the roof edge", ro: "Distanța față de marginea acoperișului", ru: "Отступ от края крыши", uk: "Відступ від краю даху" },
  more: { en: "More spacing options", ro: "Mai multe opțiuni de distanțare", ru: "Другие настройки отступов", uk: "Інші налаштування відступів" },
  rowGap: { en: "Gap between rows", ro: "Spațiu între rânduri", ru: "Зазор между рядами", uk: "Зазор між рядами" },
  colGap: { en: "Gap between panels", ro: "Spațiu între panouri", ru: "Зазор между панелями", uk: "Зазор між панелями" },
  blockW: { en: "Longest block along the ridge", ro: "Bloc maxim de-a lungul coamei", ru: "Макс. блок вдоль конька", uk: "Макс. блок уздовж гребеня" },
  blockH: { en: "Tallest block up the slope", ro: "Bloc maxim pe pantă", ru: "Макс. блок по скату", uk: "Макс. блок по схилу" },
  blockGap: { en: "Gap between blocks", ro: "Spațiu între blocuri", ru: "Зазор между блоками", uk: "Зазор між блоками" },
  blockHelp: { en: "Leave the block sizes at 0 for one continuous field of panels.", ro: "Lasă dimensiunile blocurilor pe 0 pentru un singur câmp continuu de panouri.", ru: "Оставьте размеры блоков 0, чтобы панели шли сплошным полем.", uk: "Залиште розміри блоків 0, щоб панелі йшли суцільним полем." },

  tab1: { en: "Roof", ro: "Acoperiș", ru: "Крыша", uk: "Дах" },
  tab2: { en: "Obstacles", ro: "Obstacole", ru: "Препятствия", uk: "Перешкоди" },
  tab3: { en: "Panels", ro: "Panouri", ru: "Панели", uk: "Панелі" },
  askFull: { en: "Only {np} fit on this roof, and the offer has {m}. Put them in the offer, or draw more roof.", ro: "Pe acest acoperiș încap doar {np}, iar oferta are {m}. Trece-le în ofertă sau desenează mai mult acoperiș.", ru: "На этой крыше помещается только {np}, а в расчёте {m}. Перенесите их в расчёт или нарисуйте больше крыши." },
  askDiff: { en: "The roof has {np} and the offer {m}. Put the roof's in the offer, or place the offer's {m} on the roof.", ro: "Pe acoperiș sunt {np}, iar în ofertă {m}. Trece-le pe cele de pe acoperiș în ofertă sau așază pe acoperiș cele {m} din ofertă.", ru: "На крыше {np}, а в расчёте {m}. Перенесите панели крыши в расчёт или разместите на крыше {m} из расчёта." },
  askPlace: { en: "Place the offer's {m}", ro: "Așază cele {m} din ofertă", ru: "Разместить {m} из расчёта" },
  askClose: { en: "Close, keep the offer", ro: "Închide, păstrează oferta", ru: "Закрыть, оставить расчёт" },
  quickH: { en: "Quick start", ro: "Pornire rapidă", ru: "Быстрый старт" },
  quickDone: { en: "{d} of 4 done", ro: "{d} din 4 gata", ru: "{d} из 4 готово" },
  q1: { en: "Find the house", ro: "Găsește casa", ru: "Найдите дом" },
  q1p: { en: "The buildings OpenStreetMap has near the pin show on the map. Click the client's house and its roof is made from the outline.", ro: "Clădirile din OpenStreetMap din jurul punctului apar pe hartă. Apasă pe casa clientului și acoperișul se face din contur.", ru: "Здания из OpenStreetMap рядом с точкой появятся на карте. Нажмите на дом клиента, и крыша построится по контуру." },
  findBtn: { en: "Find the house on the map", ro: "Găsește casa pe hartă", ru: "Найти дом на карте" },
  findBusy: { en: "Looking for the house on the map", ro: "Căutăm casa pe hartă", ru: "Ищем дом на карте" },
  // the building lookup failed or found nothing: a ready roof is set on the pin instead of leaving corner-by-corner drawing (Studio review, 2026-12-20)
  findFailReady: { en: "We could not find the house's outline. A ready roof is on the pin: move it over the roof with the arrows on the right and drag its corners to fit.", ro: "Nu am găsit conturul casei. Am pus o formă de acoperiș pe punct: mut-o peste acoperiș cu săgețile din dreapta și trage de colțuri până se potrivește.", ru: "Не удалось найти контур дома. На точке стоит готовая крыша: передвиньте её на крышу стрелками справа и потяните за углы, чтобы совпала." },
  findStop: { en: "Stop choosing", ro: "Renunță la alegere", ru: "Отменить выбор" },
  findNone: { en: "OpenStreetMap has no building within 40 m of the pin. Draw the roof by hand below.", ro: "OpenStreetMap nu are nicio clădire la mai puțin de 40 m de punct. Desenează acoperișul de mână, mai jos.", ru: "В OpenStreetMap нет зданий в пределах 40 м от точки. Нарисуйте крышу вручную ниже." },
  findFail: { en: "The building map could not be reached. Try again, or draw the roof by hand below.", ro: "Harta clădirilor nu a putut fi accesată. Încearcă din nou sau desenează acoperișul de mână, mai jos.", ru: "Карта зданий недоступна. Попробуйте ещё раз или нарисуйте крышу вручную ниже." },
  findNoPin: { en: "The project has no pin on the map yet: draw the roof by hand below.", ro: "Proiectul nu are încă un punct pe hartă: desenează acoperișul de mână, mai jos.", ru: "У проекта ещё нет точки на карте: нарисуйте крышу вручную ниже." },
  guideOff: { en: "Remove the outline guide", ro: "Șterge conturul ajutător", ru: "Убрать контур-подсказку" },
  q2: { en: "Shape and pitch", ro: "Forma și panta", ru: "Форма и уклон" },
  q2p: { en: "Open each side below: check the shape, then set the pitch with a button, from two heights or with the phone.", ro: "Deschide fiecare latură de mai jos: verifică forma, apoi stabilește panta cu un buton, din două înălțimi sau cu telefonul.", ru: "Откройте каждый скат ниже: проверьте форму, затем задайте уклон кнопкой, по двум высотам или телефоном." },
  q3: { en: "Things on the roof", ro: "Ce e pe acoperiș", ru: "Что есть на крыше" },
  q3p: { en: "Chimneys, vents, skylights and the trees that shade it.", ro: "Coșuri, aerisiri, luminatoare și copacii care îl umbresc.", ru: "Трубы, вентиляция, мансардные окна и деревья, дающие тень." },
  q4: { en: "Panels", ro: "Panouri", ru: "Панели" },
  q4p: { en: "Fill the roof to the quote's power and check the shade.", ro: "Umple acoperișul până la puterea din ofertă și verifică umbra.", ru: "Заполните крышу до мощности из расчёта и проверьте тень." },
  q3go: { en: "Go to obstacles", ro: "Mergi la obstacole", ru: "Перейти к препятствиям" },
  q4go: { en: "Go to panels", ro: "Mergi la panouri", ru: "Перейти к панелям" },
  handH: { en: "Draw by hand", ro: "Desenează de mână", ru: "Нарисовать вручную" },
  shapeChange: { en: "Change the shape", ro: "Schimbă forma", ru: "Изменить форму" },
  pitchCommon: { en: "Common pitches", ro: "Pante uzuale", ru: "Типичные уклоны" },
  fromHeights: { en: "From two heights", ro: "Din două înălțimi", ru: "По двум высотам" },
  riseLbl: { en: "Ridge above the eaves", ro: "Coama peste streașină", ru: "Конёк над карнизом" },
  runLbl: { en: "Level depth", ro: "Adâncime pe orizontală", ru: "Глубина по горизонтали" },
  heightsHelp: { en: "How high the ridge is above the eaves, and the level distance from the eaves to under the ridge. The depth comes from the drawing; change it if you measured it.", ro: "Cât de sus e coama față de streașină și distanța pe orizontală de la streașină până sub coamă. Adâncimea vine din desen; schimb-o dacă ai măsurat-o.", ru: "Высота конька над карнизом и расстояние по горизонтали от карниза до точки под коньком. Глубина взята из чертежа; измените её, если измерили." },
  useDeg: { en: "Use {d}°", ro: "Folosește {d}°", ru: "Применить {d}°" },
  useDegNone: { en: "Type the ridge height", ro: "Introdu înălțimea coamei", ru: "Введите высоту конька" },
  orientH: { en: "Panels on this side", ro: "Panourile pe această latură", ru: "Панели на этом скате" },
  orient_all: { en: "As all", ro: "Ca toate", ru: "Как все" },
  checkH: { en: "Site check", ro: "Verificare la fața locului", ru: "Проверка на объекте" },
  checkP: { en: "Before marking the roof verified: type one measured edge on each roof, measure or type the pitch of each side with panels, and type the height of each obstacle.", ro: "Înainte de a marca acoperișul verificat: introdu o latură măsurată pe fiecare acoperiș, măsoară sau introdu panta fiecărei laturi cu panouri și introdu înălțimea fiecărui obstacol.", ru: "Прежде чем отметить крышу проверенной: введите одну измеренную сторону каждой крыши, измерьте или введите уклон каждого ската с панелями и введите высоту каждого препятствия." },
  chkEdges: { en: "Edges measured, one per roof", ro: "Laturi măsurate, câte una pe acoperiș", ru: "Измеренные стороны, по одной на крышу" },
  chkPitch: { en: "Pitches measured or typed", ro: "Pante măsurate sau introduse", ru: "Уклоны измерены или введены" },
  chkHeights: { en: "Obstacle heights typed", ro: "Înălțimi de obstacole introduse", ru: "Высоты препятствий введены" },
  chkOf: { en: "{d} of {t}", ro: "{d} din {t}", ru: "{d} из {t}" },
  chkWait: { en: "Verified on site opens once all three are done.", ro: "„Verificat la fața locului” devine disponibil când toate trei sunt gata.", ru: "«Проверено на объекте» станет доступно, когда все три пункта выполнены." },
  chkNoPanels: { en: "Place the panels first: the check counts the sides that hold them.", ro: "Pune întâi panourile: verificarea numără laturile care le au.", ru: "Сначала разместите панели: проверка учитывает скаты с панелями." },
  chkKept: { en: "Marked verified before the site check existed: it stays verified.", ro: "Marcat verificat înainte să existe verificarea: rămâne verificat.", ru: "Отмечено проверенным до появления проверки: отметка сохраняется." },
  chkStale: { en: "The roof changed after it was verified, and the check is no longer complete.", ro: "Acoperișul s-a schimbat după verificare, iar verificarea nu mai e completă.", ru: "Крыша изменилась после проверки, и проверка больше не полная." },
  hUsual: { en: "Heights in grey are each kind's usual one. Type the real ones on site.", ro: "Înălțimile gri sunt cele obișnuite pentru fiecare tip. Introdu-le pe cele reale la fața locului.", ru: "Серые высоты типичны для каждого вида. Введите реальные на объекте." },
  h_find: { en: "Click the client's house. The one under the pin is drawn bolder.", ro: "Apasă pe casa clientului. Cea de sub punct e desenată mai gros.", ru: "Нажмите на дом клиента. Дом под точкой выделен жирнее." },
  osmTaken: { en: "Roof made from the building's outline in OpenStreetMap. The outline follows the walls: check the shape and the pitch, and move the roof onto the photo if it sits off.", ro: "Acoperiș făcut din conturul clădirii din OpenStreetMap. Conturul urmează pereții: verifică forma și panta și mută acoperișul pe fotografie dacă e deplasat.", ru: "Крыша построена по контуру здания из OpenStreetMap. Контур идёт по стенам: проверьте форму и уклон и сдвиньте крышу на снимок, если она смещена." },
  osmByHand: { en: "This building's shape is not a plain one. Its outline stays on the map as a guide: draw the sides over it.", ro: "Forma acestei clădiri nu e una simplă. Conturul ei rămâne pe hartă ca ghid: desenează laturile peste el.", ru: "Форма этого здания непростая. Его контур останется на карте как подсказка: нарисуйте скаты поверх него." },
  st1h: { en: "Outline the roof", ro: "Conturează acoperișul", ru: "Обведите крышу", uk: "Обведіть дах" },
  st1p: { en: "Draw each side of the roof that will carry panels. Each side keeps its own pitch and direction.", ro: "Desenează fiecare parte a acoperișului pe care vor sta panouri. Fiecare parte își păstrează înclinarea și orientarea ei.", ru: "Обведите каждый скат, на котором будут панели. У каждого ската свой наклон и направление.", uk: "Обведіть кожен схил, на якому будуть панелі. Кожен схил має власний нахил і напрямок." },
  drawFirst: { en: "Draw the first side", ro: "Desenează prima parte", ru: "Нарисовать первый скат", uk: "Намалювати перший схил" },
  drawMore: { en: "Add another side", ro: "Adaugă încă o parte", ru: "Добавить ещё скат", uk: "Додати ще схил" },
  drawCancel: { en: "Stop drawing", ro: "Oprește desenarea", ru: "Остановить рисование", uk: "Зупинити малювання" },
  how1: { en: "Click one corner of the roof on the map.", ro: "Apasă pe un colț al acoperișului, pe hartă.", ru: "Щёлкните по углу крыши на карте.", uk: "Клацніть по куту даху на мапі." },
  how2: { en: "Click the other corners, one after another.", ro: "Apasă pe celelalte colțuri, pe rând.", ru: "Щёлкайте по остальным углам по очереди.", uk: "Клацайте по інших кутах по черзі." },
  how3: { en: "Click the first corner again to close the shape.", ro: "Apasă din nou pe primul colț ca să închizi forma.", ru: "Щёлкните по первому углу ещё раз, чтобы замкнуть контур.", uk: "Клацніть по першому куту ще раз, щоб замкнути контур." },
  next2: { en: "Next: obstacles", ro: "Mai departe: obstacole", ru: "Далее: препятствия", uk: "Далі: перешкоди" },
  next3: { en: "Next: panels", ro: "Mai departe: panouri", ru: "Далее: панели", uk: "Далі: панелі" },
  st2h: { en: "What's on the roof", ro: "Ce e pe acoperiș", ru: "Что есть на крыше", uk: "Що є на даху" },
  st2p: { en: "Mark what keeps panels away: chimneys, roof windows, trees that cast shade. Skip this step if the roof is clear.", ro: "Marchează ce ține panourile departe: coșuri, ferestre de mansardă, copaci care umbresc. Sari peste pas dacă acoperișul e liber.", ru: "Отметьте, что мешает панелям: дымоходы, мансардные окна, деревья с тенью. Пропустите шаг, если крыша свободна.", uk: "Позначте, що заважає панелям: димарі, мансардні вікна, дерева, що дають тінь. Пропустіть крок, якщо дах вільний." },
  addOb: { en: "Chimney or window", ro: "Coș sau fereastră", ru: "Дымоход или окно", uk: "Димар або вікно" },
  addTree: { en: "Tree", ro: "Copac", ru: "Дерево", uk: "Дерево" },
  optional: { en: "optional", ro: "opțional", ru: "необязательно", uk: "необов’язково" },
  pointsP: { en: "Mark the main panel, the meter and the inverter spot, so the crew knows where the cables run.", ro: "Marchează tabloul principal, contorul și locul invertorului, ca echipa să știe pe unde trec cablurile.", ru: "Отметьте главный щит, счётчик и место инвертора, чтобы бригада знала, где пойдут кабели.", uk: "Позначте головний щит, лічильник і місце інвертора, щоб бригада знала, де підуть кабелі." },
  addPoint: { en: "Add an electrical point", ro: "Adaugă un punct electric", ru: "Добавить электроточку", uk: "Додати електроточку" },
  st3h: { en: "Choose the panels", ro: "Alege panourile", ru: "Выберите панели", uk: "Виберіть панелі" },
  st3p: { en: "Panels place themselves on every side, around the obstacles. Change the model or the spacing and they rearrange.", ro: "Panourile se așază singure pe fiecare parte, ocolind obstacolele. Schimbă modelul sau distanțele și se rearanjează.", ru: "Панели сами раскладываются на каждом скате, обходя препятствия. Измените модель или отступы, и раскладка обновится.", uk: "Панелі самі розкладаються на кожному схилі, оминаючи перешкоди. Змініть модель або відступи, і розкладка оновиться." },
  flat: { en: "flat", ro: "plat", ru: "плоско", uk: "пласко" },
  charts: { en: "Production and payback", ro: "Producție și recuperare", ru: "Выработка и окупаемость", uk: "Генерація та окупність" },
  monthly: { en: "Month by month", ro: "Lună de lună", ru: "По месяцам", uk: "По місяцях" },
  cash: { en: "Money over the years", ro: "Banii de-a lungul anilor", ru: "Деньги по годам", uk: "Гроші по роках" },

  goalH: { en: "What you are aiming for", ro: "Ce urmărești", ru: "К чему стремимся", uk: "До чого прагнемо" },
  goal: { en: "The quote is for {kw} kW: about {n} panels of {w} W, so about {m2} m² of clear roof.", ro: "Oferta e de {kw} kW: circa {n} panouri de {w} W, deci circa {m2} m² de acoperiș liber.", ru: "В расчёте {kw} кВт: около {n} панелей по {w} Вт, то есть около {m2} м² свободной крыши.", uk: "У розрахунку {kw} кВт: близько {n} панелей по {w} Вт, тобто близько {m2} м² вільного даху." },
  goalNone: { en: "Set the system size in the quote and the designer shows how much roof it needs.", ro: "Pune puterea sistemului în ofertă și aici vezi cât acoperiș îi trebuie.", ru: "Укажите мощность в расчёте, и здесь будет видно, сколько крыши нужно.", uk: "Вкажіть потужність у розрахунку, і тут буде видно, скільки даху потрібно." },
  howH: { en: "How to draw a side", ro: "Cum desenezi o parte", ru: "Как нарисовать скат", uk: "Як намалювати схил" },
  keys: { en: "Keys 1 to 7 pick a tool, Esc stops drawing, Ctrl+Z takes back the last corner. Zoom in until the roof's edges are sharp.", ro: "Tastele 1 până la 7 aleg unealta, Esc oprește desenul, Ctrl+Z anulează ultimul colț. Mărește harta până vezi clar marginile acoperișului.", ru: "Клавиши от 1 до 7 выбирают инструмент, Esc останавливает рисование, Ctrl+Z отменяет последний угол. Приблизьте карту, пока края крыши не станут чёткими.", uk: "Клавіші від 1 до 7 вибирають інструмент, Esc зупиняє малювання, Ctrl+Z скасовує останній кут. Наблизьте карту, доки краї даху не стануть чіткими." },
  sub1_none: { en: "Nothing yet", ro: "Nimic încă", ru: "Пока пусто", uk: "Поки порожньо" },
  sub1_one: { en: "1 side", ro: "1 parte", ru: "1 скат", uk: "1 схил" },
  sub1: { en: "{n} sides", ro: "{n} părți", ru: "Скатов: {n}", uk: "Схилів: {n}" },
  sub2_none: { en: "Optional", ro: "Opțional", ru: "Необязательно", uk: "Необов’язково" },
  sub2: { en: "{n} marked", ro: "{n} marcate", ru: "Отмечено: {n}", uk: "Позначено: {n}" },
  sub3_none: { en: "After the roof", ro: "După acoperiș", ru: "После крыши", uk: "Після даху" },
  meterEmpty: { en: "0 of about {t} panels for {kw} kW", ro: "0 din circa {t} panouri pentru {kw} kW", ru: "0 из примерно {t} панелей для {kw} кВт", uk: "0 з приблизно {t} панелей для {kw} кВт" },
  meter: { en: "{n} of about {t} panels for {kw} kW", ro: "{n} din circa {t} panouri pentru {kw} kW", ru: "{n} из примерно {t} панелей для {kw} кВт", uk: "{n} з приблизно {t} панелей для {kw} кВт" },
  meterOver: { en: "{n} fit, more than the {kw} kW the quote asks for", ro: "Încap {n}, mai multe decât cei {kw} kW din ofertă", ru: "Помещается {n}, больше, чем {kw} кВт в расчёте", uk: "Вміщується {n}, більше, ніж {kw} кВт у розрахунку" },
  resultEmpty: { en: "Draw a side of the roof and the panels that fit on it appear here.", ro: "Desenează o parte a acoperișului și aici apar panourile care încap pe ea.", ru: "Обведите скат, и здесь появятся панели, которые на нём помещаются.", uk: "Обведіть схил, і тут з’являться панелі, які на ньому вміщаються." },
  howMany: { en: "How many panels", ro: "Câte panouri", ru: "Сколько панелей", uk: "Скільки панелей" },
  fillTarget: { en: "As the quote needs ({n})", ro: "Cât cere oferta ({n})", ru: "Сколько нужно в расчёте ({n})", uk: "Скільки потрібно в розрахунку ({n})" },
  fillRoof: { en: "Whole roof ({n})", ro: "Tot acoperișul ({n})", ru: "Вся крыша ({n})", uk: "Увесь дах ({n})" },
  fillOwn: { en: "My number", ro: "Alt număr", ru: "Своё число", uk: "Своє число" },
  fillOwnLbl: { en: "Panels to place", ro: "Panouri de pus", ru: "Сколько поставить", uk: "Скільки поставити" },
  fillHelp: { en: "Panels go on the sides facing nearest south first. Places left free show as grey outlines on the map.", ro: "Panourile se pun întâi pe părțile orientate cel mai aproape de sud. Locurile rămase libere apar pe hartă ca un contur gri.", ru: "Панели ставятся сначала на стороны, ближе всего к югу. Свободные места видны на карте серым контуром.", uk: "Панелі ставляться спершу на сторони, найближчі до півдня. Вільні місця видно на мапі сірим контуром." },
  spareLine: { en: "{fit} fit on the roof; {free} places left free.", ro: "Pe acoperiș încap {fit}; {free} locuri rămân libere.", ru: "На крыше помещается {fit}; {free} мест остаются свободными.", uk: "На даху вміщується {fit}; {free} місць лишаються вільними." },
  roofUse: { en: "{used} m² of panels on {roof} m² of roof", ro: "{used} m² de panouri pe {roof} m² de acoperiș", ru: "{used} м² панелей на {roof} м² крыши", uk: "{used} м² панелей на {roof} м² даху" },
  price: { en: "System price", ro: "Preț sistem", ru: "Цена системы", uk: "Ціна системи" },
  payback: { en: "Pays back in", ro: "Se recuperează în", ru: "Окупается за", uk: "Окуповується за" },
  co2: { en: "CO₂ avoided", ro: "CO₂ evitat", ru: "Меньше CO₂", uk: "Менше CO₂" },
  perYear: { en: "{t} t a year", ro: "{t} t pe an", ru: "{t} т в год", uk: "{t} т на рік" },
  noFit: { en: "No panel fits. Draw the outline larger, or lower the distance from the roof edge.", ro: "Niciun panou nu încape. Desenează conturul mai mare sau micșorează distanța față de margine.", ru: "Ни одна панель не помещается. Увеличьте контур или уменьшите отступ от края.", uk: "Жодна панель не вміщається. Збільште контур або зменште відступ від краю." },
  apply: { en: "Use {n} in the quote", ro: "Folosește {n} în ofertă", ru: "Перенести в предложение: {n}", uk: "Перенести в розрахунок: {n}" },
  applying: { en: "Updating the quote", ro: "Se actualizează oferta", ru: "Обновляем предложение", uk: "Оновлюємо розрахунок" },

  // the roof's shape from the building's outline (lib/roofShapes.js)
  shapeH: { en: "Roof shape", ro: "Forma acoperișului", ru: "Форма крыши" },
  shape_sides: { en: "Each side", ro: "Fiecare parte", ru: "По скатам" },
  shape_gable: { en: "Gable", ro: "În două ape", ru: "Двускатная" },
  shape_hip: { en: "Hip", ro: "În patru ape", ru: "Вальмовая" },
  shape_shed: { en: "Shed", ro: "O apă", ru: "Односкатная" },
  shape_flat: { en: "Flat", ro: "Plat", ru: "Плоская" },
  shape_l: { en: "L-shaped", ro: "În L", ru: "Г-образная" },
  shapeP: { en: "Draw the building's outline, corner by corner. It is split into the roof's sides, each with its facing, all at one pitch; change the pitch after.", ro: "Desenează conturul clădirii, colț cu colț. Se împarte în părțile acoperișului, fiecare cu orientarea ei, toate la aceeași înclinare; o schimbi după.", ru: "Обведите контур здания, угол за углом. Он делится на скаты, у каждого своё направление, у всех один наклон; наклон можно изменить потом." },
  shapeP_l: { en: "Draw the six corners of the L-shaped building, corner by corner. It becomes two roofs meeting in a valley, all at one pitch.", ro: "Desenează cele șase colțuri ale clădirii în L, colț cu colț. Devin două acoperișuri care se întâlnesc într-o dolie, toate la aceeași înclinare.", ru: "Обведите шесть углов Г-образного здания, угол за углом. Получатся две крыши, сходящиеся в ендове, с одним наклоном." },
  shapeP_sides: { en: "Draw each side of the roof that will carry panels. Each side keeps its own pitch and direction.", ro: "Desenează fiecare parte a acoperișului pe care vor sta panouri. Fiecare parte își păstrează înclinarea și orientarea ei.", ru: "Обведите каждый скат, на котором будут панели. У каждого ската свой наклон и направление." },
  drawOutline: { en: "Draw the building outline", ro: "Desenează conturul clădirii", ru: "Обвести контур здания" },
  t_outline: { en: "Building outline", ro: "Contur clădire", ru: "Контур здания" },
  h_outline: { en: "Click each corner of the building, then the first corner again. The corners are made square.", ro: "Apasă pe fiecare colț al clădirii, apoi din nou pe primul. Colțurile se fac drepte.", ru: "Щёлкните по каждому углу здания, затем снова по первому. Углы выравниваются под прямой угол." },
  err_four: { en: "That outline is not a rectangle, so it cannot be split into this roof. Draw its four corners again, or draw each side on its own.", ro: "Conturul nu e un dreptunghi, deci nu se poate împărți în acest acoperiș. Desenează din nou cele patru colțuri sau fiecare parte separat.", ru: "Контур не прямоугольный, его нельзя разделить на такую крышу. Обведите четыре угла снова или каждый скат отдельно." },
  err_six: { en: "An L-shaped building needs six square corners. Draw it again, or draw each side on its own.", ro: "O clădire în L are nevoie de șase colțuri drepte. Desenează din nou sau fiecare parte separat.", ru: "Г-образному зданию нужны шесть прямых углов. Обведите снова или каждый скат отдельно." },
  err_outline: { en: "That outline could not be read. Draw it again.", ro: "Conturul nu a putut fi citit. Desenează-l din nou.", ru: "Контур не удалось прочитать. Обведите снова." },
  err_stretch: { en: "That length cannot be used: type a length between 0.2 and 5 times the drawn one.", ro: "Lungimea nu poate fi folosită: scrie o lungime între 0,2 și 5 ori cea desenată.", ru: "Эту длину нельзя применить: введите от 0,2 до 5 раз от нарисованной." },
  squared: { en: "The corners were made square. Undo puts back the shape as you drew it.", ro: "Colțurile au fost făcute drepte. Anulează readuce forma cum ai desenat-o.", ru: "Углы выровнены под прямой угол. «Отменить» вернёт форму, как вы её нарисовали." },
  squareBtn: { en: "Square the corners", ro: "Îndreaptă colțurile", ru: "Выровнять углы" },
  turnRidge: { en: "Turn the ridge", ro: "Rotește coama", ru: "Повернуть конёк" },
  flipShed: { en: "Slope the other way", ro: "Panta în sens invers", ru: "Скат в другую сторону" },
  groupNote: { en: "One of the sides of a {shape} roof: its pitch, material and height change on all of them together.", ro: "Una dintre părțile unui acoperiș {shape}: înclinarea, materialul și înălțimea se schimbă la toate odată.", ru: "Один из скатов крыши ({shape}): наклон, материал и высота меняются у всех сразу." },
  edgesH: { en: "Edge lengths on the slope", ro: "Lungimile laturilor pe pantă", ru: "Длины сторон по скату" },
  edgesP: { en: "Measured one with a tape? Type it: the whole roof is resized to it, along that edge.", ro: "Ai măsurat una cu ruleta? Scrie-o: tot acoperișul se potrivește după ea, de-a lungul acelei laturi.", ru: "Измерили рулеткой? Введите: вся крыша подстроится под неё вдоль этой стороны." },
  edge: { en: "Edge {n}", ro: "Latura {n}", ru: "Сторона {n}" },
  measuredTag: { en: "measured", ro: "măsurată", ru: "замерено" },
  moveH: { en: "Line it up with the picture", ro: "Aliniaz-o cu imaginea", ru: "Совместить со снимком" },
  moveP: { en: "Satellite pictures lean a little. Move or turn the whole roof onto the real one; what stands on it moves too. Arrow keys move 10 cm (with Shift, 1 m), [ and ] turn 1°.", ro: "Imaginile din satelit sunt puțin înclinate. Mută sau rotește tot acoperișul peste cel real; ce stă pe el se mută odată. Săgețile mută 10 cm (cu Shift, 1 m), [ și ] rotesc 1°.", ru: "Спутниковые снимки немного смещены. Сдвиньте или поверните всю крышу на настоящую; всё, что на ней, двигается вместе. Стрелки сдвигают на 10 см (с Shift на 1 м), [ и ] поворачивают на 1°." },
  mN: { en: "Move north", ro: "Mută spre nord", ru: "Сдвинуть на север" },
  mS: { en: "Move south", ro: "Mută spre sud", ru: "Сдвинуть на юг" },
  mW: { en: "Move west", ro: "Mută spre vest", ru: "Сдвинуть на запад" },
  mE: { en: "Move east", ro: "Mută spre est", ru: "Сдвинуть на восток" },
  turnL: { en: "Turn left 1°", ro: "Rotește la stânga 1°", ru: "Повернуть влево на 1°" },
  turnR: { en: "Turn right 1°", ro: "Rotește la dreapta 1°", ru: "Повернуть вправо на 1°" },

  // tapping panels out and back in
  t_panels: { en: "Take out panels", ro: "Scoate panouri", ru: "Убрать панели" },
  h_panels: { en: "Click a panel to take it out. Click a dashed place to put the panel back.", ro: "Apasă pe un panou ca să-l scoți. Apasă pe un loc punctat ca să-l pui la loc.", ru: "Нажмите на панель, чтобы убрать её. Нажмите на пунктирное место, чтобы вернуть панель." },
  skippedLine: { en: "{n} taken out by hand.", ro: "{n} scoase de mână.", ru: "Убрано вручную: {n}." },
  putBack: { en: "Put them all back", ro: "Pune-le pe toate la loc", ru: "Вернуть все" },

  // the year's shade (lib/roofShade.js)
  shadeChip: { en: "Shade", ro: "Umbră", ru: "Тень" },
  shadeH: { en: "Shade over the year", ro: "Umbra de-a lungul anului", ru: "Тень за год" },
  shadeP: { en: "Worked out every half hour on the 15th of each month, from what is drawn: obstacles and trees with their heights, and higher roof levels.", ro: "Calculată la fiecare jumătate de oră, pe 15 ale fiecărei luni, din ce e desenat: obstacole și copaci cu înălțimile lor și niveluri mai înalte ale acoperișului.", ru: "Рассчитана каждые полчаса 15-го числа каждого месяца по нарисованному: препятствия и деревья с их высотой, более высокие уровни крыши." },
  shadeAll: { en: "Shade blocks {p}% of the direct sun these panels get on clear days over a year.", ro: "Umbra oprește {p}% din soarele direct pe care aceste panouri îl primesc în zilele senine, într-un an.", ru: "Тень закрывает {p}% прямого солнца, которое эти панели получают в ясные дни за год." },
  shadeSide: { en: "Shade blocks {p}% of the direct sun this side gets on clear days over a year.", ro: "Umbra oprește {p}% din soarele direct pe care această parte îl primește în zilele senine, într-un an.", ru: "Тень закрывает {p}% прямого солнца, которое этот скат получает в ясные дни за год." },
  shadeIn: { en: "So the production is {p}% lower over the year, and the quote counts it. Only the direct sun is lost: light from the open sky still reaches the panels.", ro: "Deci producția e cu {p}% mai mică într-un an, iar oferta ține cont de asta. Se pierde doar soarele direct: lumina cerului ajunge în continuare la panouri.", ru: "Значит, выработка за год на {p}% меньше, и расчёт это учитывает. Теряется только прямое солнце: свет открытого неба по-прежнему доходит до панелей." },
  shadeCounting: { en: "Taking the shade off the production...", ro: "Se scade umbra din producție...", ru: "Вычитаем тень из выработки..." },
  shadeNoSky: { en: "The light data for this place did not load, so the production does not count this shade yet.", ro: "Datele despre lumină pentru acest loc nu s-au încărcat, deci producția nu ține cont încă de această umbră.", ru: "Данные о свете для этого места не загрузились, поэтому выработка пока не учитывает эту тень." },
  skyRetry: { en: "Try again", ro: "Încearcă din nou", ru: "Повторить" },
  shadeResult: { en: "Includes {p}% less energy from the shade of what is drawn.", ro: "Include cu {p}% mai puțină energie din cauza umbrei a ce e desenat.", ru: "Учтено: на {p}% меньше энергии из-за тени от нарисованного." },
  shadeNone: { en: "Nothing drawn shades these panels.", ro: "Nimic din ce e desenat nu umbrește aceste panouri.", ru: "Ничто из нарисованного не затеняет эти панели." },
  shadeBusy: { en: "Working out the shade...", ro: "Se calculează umbra...", ru: "Считаем тень..." },
  shadeRow: { en: "{side}: {p}%", ro: "{side}: {p}%", ru: "{side}: {p}%" },
  shadeLegend: { en: "On the map, the darker a panel, the more shade it gets.", ro: "Pe hartă, cu cât un panou e mai întunecat, cu atât primește mai multă umbră.", ru: "На карте: чем темнее панель, тем больше на ней тени." },
  shadeOut: { en: "Take out {n} shaded more than 20%", ro: "Scoate {n} umbrite peste 20%", ru: "Убрать затенённые больше 20%: {n}" },

  // strings and cables (lib/roofStrings.js)
  tab4: { en: "Wiring", ro: "Cablare", ru: "Электрика" },
  sub4_none: { en: "After the panels", ro: "După panouri", ru: "После панелей" },
  sub4_one: { en: "1 string", ro: "1 șir", ru: "1 цепочка" },
  sub4: { en: "{n} strings", ro: "{n} șiruri", ru: "Цепочек: {n}" },
  next4: { en: "Next: wiring", ro: "Mai departe: cablare", ru: "Далее: подключение" },
  st4h: { en: "Strings and cables", ro: "Șiruri și cabluri", ru: "Цепочки и кабели" },
  st4p: { en: "The panels are wired in strings for the quote's inverter, inside its voltage and current limits on the coldest and the hottest days. Draw the cable routes to get their lengths.", ro: "Panourile sunt legate în șiruri pentru invertorul din ofertă, în limitele lui de tensiune și curent în cele mai reci și cele mai calde zile. Desenează traseele cablurilor ca să le afli lungimile.", ru: "Панели соединяются в цепочки под инвертор из расчёта, в пределах его напряжения и тока в самые холодные и жаркие дни. Нарисуйте трассы кабелей, чтобы узнать их длину." },
  strNoInv: { en: "Add the inverter to the quote's equipment to plan the strings.", ro: "Adaugă invertorul în echipamentele ofertei ca să planifici șirurile.", ru: "Добавьте инвертор в оборудование расчёта, чтобы спланировать цепочки." },
  strNoPanel: { en: "The chosen panel has no electrical data on file, so its strings cannot be planned.", ro: "Panoul ales nu are date electrice înregistrate, deci șirurile nu pot fi planificate.", ru: "У выбранной панели нет электрических данных, цепочки не спланировать." },
  strIncompat: { en: "This panel and the quote's inverter do not work together: no string length stays inside the inverter's voltage window.", ro: "Acest panou și invertorul din ofertă nu merg împreună: nicio lungime de șir nu rămâne în fereastra de tensiune a invertorului.", ru: "Эта панель и инвертор из расчёта несовместимы: ни одна длина цепочки не попадает в окно напряжения инвертора." },
  strNone: { en: "Place panels first: the strings follow them.", ro: "Pune întâi panourile: șirurile le urmează.", ru: "Сначала разместите панели: цепочки следуют за ними." },
  strInv: { en: "Inverter: {name}. A string can hold {min} to {max} of these panels.", ro: "Invertor: {name}. Un șir poate avea între {min} și {max} din aceste panouri.", ru: "Инвертор: {name}. В цепочке может быть от {min} до {max} таких панелей." },
  colInput: { en: "Input", ro: "Intrare", ru: "Вход" },
  colStrings: { en: "Strings", ro: "Șiruri", ru: "Цепочки" },
  colV: { en: "Voltage on the coldest morning", ro: "Tensiune în cea mai rece dimineață", ru: "Напряжение в самое холодное утро" },
  colA: { en: "Current", ro: "Curent", ru: "Ток" },
  strOver: { en: "Input {l} is over the inverter's limits.", ro: "Intrarea {l} depășește limitele invertorului.", ru: "Вход {l} выходит за пределы инвертора." },
  strMixed: { en: "Input {l} takes sides facing different ways, which costs a little energy. An inverter with more inputs avoids it.", ro: "Intrarea {l} preia părți orientate diferit, ceea ce costă puțină energie. Un invertor cu mai multe intrări evită asta.", ru: "Вход {l} объединяет скаты с разным направлением, это стоит немного энергии. Инвертор с большим числом входов этого избегает." },
  strLeftHand: { en: "{n} are in no string.", ro: "{n} nu sunt în niciun șir.", ru: "Без цепочки: {n}." },
  strUneven: { en: "Input {l} has strings of different lengths in parallel: make them the same length.", ro: "Intrarea {l} are în paralel șiruri de lungimi diferite: fă-le la fel de lungi.", ru: "На входе {l} параллельно стоят цепочки разной длины: сделайте их одинаковыми." },
  strBadLen: { en: "String S{n} has {k} panels: a string here holds {min} to {max}.", ro: "Șirul S{n} are {k} panouri: aici un șir are între {min} și {max}.", ru: "В цепочке S{n} панелей: {k}. Здесь в цепочке от {min} до {max}." },
  wireBtn: { en: "Change the strings by hand", ro: "Schimbă șirurile de mână", ru: "Изменить цепочки вручную" },
  h_wire: { en: "Tap the panels to move, then the string they go on.", ro: "Apasă panourile de mutat, apoi șirul în care merg.", ru: "Нажмите на панели, которые нужно перенести, затем на цепочку." },
  wirePicked: { en: "Picked: {n}. Now tap the string they go on.", ro: "Alese: {n}. Acum apasă șirul în care merg.", ru: "Выбрано: {n}. Теперь нажмите на цепочку." },
  wireTo: { en: "Move the picked panels to", ro: "Mută panourile alese în", ru: "Перенести выбранные панели в" },
  wireNew: { en: "New string", ro: "Șir nou", ru: "Новая цепочка" },
  wireNone: { en: "No string", ro: "Fără șir", ru: "Без цепочки" },
  wireClear: { en: "Pick none", ro: "Deselectează", ru: "Снять выбор" },
  wireHand: { en: "The strings were set by hand.", ro: "Șirurile sunt așezate de mână.", ru: "Цепочки собраны вручную." },
  wireAuto: { en: "Back to automatic strings", ro: "Înapoi la șirurile automate", ru: "Вернуть автоматические цепочки" },
  strInputOf: { en: "Input for S{n}", ro: "Intrarea pentru S{n}", ru: "Вход для S{n}" },
  wiringReset: { en: "The panels changed, so the strings set by hand no longer fit them: they were planned again automatically.", ro: "Panourile s-au schimbat, așa că șirurile așezate de mână nu li se mai potrivesc: au fost planificate din nou automat.", ru: "Панели изменились, и цепочки, собранные вручную, им больше не подходят: они спланированы заново автоматически." },
  strLeft: { en: "{n} are in no string: no string length fits them. Change the count by a few, or choose another inverter.", ro: "{n} nu sunt în niciun șir: nicio lungime de șir nu li se potrivește. Schimbă numărul cu câteva sau alege alt invertor.", ru: "Без цепочки: {n}. Ни одна длина цепочки не подходит. Измените число на несколько или выберите другой инвертор." },
  stringsChip: { en: "Strings", ro: "Șiruri", ru: "Цепочки" },
  cablesH: { en: "Cable routes", ro: "Traseele cablurilor", ru: "Трассы кабелей" },
  cablesP: { en: "Draw each route on the map. A DC route runs from the roof to the inverter, two wires for every string; an AC route runs from the inverter to the meter or the panel board.", ro: "Desenează fiecare traseu pe hartă. Un traseu DC merge de pe acoperiș la invertor, două fire pentru fiecare șir; unul AC merge de la invertor la contor sau la tablou.", ru: "Нарисуйте каждую трассу на карте. DC идёт с крыши к инвертору, по два провода на цепочку; AC идёт от инвертора к счётчику или щиту." },
  t_cable: { en: "Cable", ro: "Cablu", ru: "Кабель" },
  h_cable: { en: "Click along the cable's way, then click the last point again to finish.", ro: "Apasă de-a lungul traseului cablului, apoi din nou pe ultimul punct ca să termini.", ru: "Щёлкайте вдоль трассы кабеля, затем ещё раз по последней точке, чтобы закончить." },
  addCable: { en: "Draw a cable route", ro: "Desenează un traseu de cablu", ru: "Нарисовать трассу кабеля" },
  cable_dc: { en: "DC, roof to inverter", ro: "DC, acoperiș la invertor", ru: "DC, крыша к инвертору" },
  cable_ac: { en: "AC, inverter to meter", ro: "AC, invertor la contor", ru: "AC, инвертор к счётчику" },
  cableDrop: { en: "Up or down, m", ro: "Pe verticală, m", ru: "По вертикали, м" },
  cableLen: { en: "Cable: {m} m", ro: "Cablu: {m} m", ru: "Кабель: {m} м" },
  cableTotal: { en: "Cable to buy: {dc} m DC ({s} strings, two wires each) and {ac} m AC, before any spare.", ro: "Cablu de cumpărat: {dc} m DC ({s} șiruri, câte două fire) și {ac} m AC, fără rezervă.", ru: "Кабель к покупке: {dc} м DC ({s} цепочек, по два провода) и {ac} м AC, без запаса." },
  cableKind: { en: "Kind of cable", ro: "Tipul cablului", ru: "Тип кабеля" },
  planH: { en: "Roof plan", ro: "Planul acoperișului", ru: "План крыши" },
  planP: { en: "A printable plan for the crew: the outline with its lengths, the panels numbered by string, obstacles, shade, rails and cables, and the parts list.", ro: "Un plan de tipărit pentru echipă: conturul cu lungimile, panourile numerotate pe șiruri, obstacolele, umbra, șinele și cablurile, plus lista de piese.", ru: "План для бригады: контур с длинами, панели с номерами цепочек, препятствия, тень, рельсы и кабели, список деталей." },
  planBtn: { en: "Open the roof plan (PDF)", ro: "Deschide planul acoperișului (PDF)", ru: "Открыть план крыши (PDF)" },
  planBusy: { en: "Preparing the roof plan...", ro: "Se pregătește planul acoperișului...", ru: "Готовим план крыши..." },
  // the roof designed on its own (lib/roofWiring.js autoRoofCount, lib/roofLayout.js pack "best")
  autoBtn: { en: "Design it for me", ro: "Proiectează automat", ru: "Спроектировать автоматически" },
  autoHelp: { en: "Places as many of the quote's panels as fit, each row packed and centred on its own, both ways round, with the setback and the clearance round obstacles kept. Then wires every one of them into strings within the inverter's limits, each string on one facing; a side too small for a string stays empty.", ro: "Așază cât mai multe din panourile ofertei: fiecare rând așezat și centrat separat, în ambele poziții, cu distanța de la margine și din jurul obstacolelor păstrată. Apoi le leagă pe toate în șiruri care respectă limitele invertorului, fiecare șir pe o singură orientare; o parte prea mică pentru un șir rămâne liberă.", ru: "Ставит как можно больше панелей из расчёта: каждый ряд раскладывается и центрируется отдельно, в обоих положениях, с отступом от края и вокруг препятствий. Затем собирает все панели в цепочки в пределах инвертора, каждую цепочку на одном направлении; скат, слишком малый для цепочки, остаётся пустым." },
  autoDone: { en: "Designed: {np} on the roof, all wired into {ns} within the inverter's limits.", ro: "Proiectat: {np} pe acoperiș, toate legate în {ns}, în limitele invertorului.", ru: "Готово: {np} на крыше, все собраны в цепочки ({s}) в пределах инвертора." },
  autoDoneNoWire: { en: "Designed: {np} on the roof. The strings are planned once the quote has an inverter and a panel from the equipment register.", ro: "Proiectat: {np} pe acoperiș. Șirurile se planifică după ce oferta are un invertor și un panou din registrul de echipamente.", ru: "Готово: {np} на крыше. Цепочки планируются, когда в расчёте есть инвертор и панель из реестра оборудования." },
  autoDoneLeft: { en: "Designed: {np} on the roof, but not all of them can be wired on this inverter. Choose another inverter in the quote.", ro: "Proiectat: {np} pe acoperiș, dar nu toate pot fi legate pe acest invertor. Alege alt invertor în ofertă.", ru: "Готово: {np} на крыше, но не все можно подключить к этому инвертору. Выберите другой инвертор в расчёте." },
  autoShort: { en: "The roof holds {cap} of the quote's {m}. Use {n} in the quote with the button below, or draw more roof.", ro: "Pe acoperiș încap {cap} din cele {m} din ofertă. Folosește {n} în ofertă cu butonul de mai jos, sau desenează mai mult acoperiș.", ru: "На крыше помещается {cap} из {m} в расчёте. Перенесите {n} в расчёт кнопкой ниже или нарисуйте больше крыши." },
  autoFewer: { en: "{k} fewer than {m}, so that every panel is on a string within the inverter's limits.", ro: "Cu {k} mai puține decât {m}, ca fiecare panou să fie legat într-un șir, în limitele invertorului.", ru: "На {k} меньше, чем {m}, чтобы каждая панель была в цепочке в пределах инвертора." },
  autoSmall: { en: "Left empty: {list}. A string needs at least {min} panels facing the same way.", ro: "Rămân libere: {list}. Un șir are nevoie de cel puțin {min} panouri orientate la fel.", ru: "Остаются пустыми: {list}. Цепочке нужно не меньше {min} панелей с одним направлением." },
  autoInputs: { en: "Also left empty: {list}. The inverter has no input left for another facing.", ro: "Rămân libere și: {list}. Invertorul nu mai are o intrare pentru încă o orientare.", ru: "Также остаются пустыми: {list}. У инвертора нет свободного входа для ещё одного направления." },
  autoSide: { en: "the {dir} side (room for {n})", ro: "partea spre {dir} (încap {n})", ru: "скат на {dir} (помещается {n})" },
  autoUse: { en: "To make the quote match, use the button below: it puts {n} in the quote.", ro: "Ca oferta să se potrivească, folosește butonul de mai jos: trece {n} în ofertă.", ru: "Чтобы предложение совпало, нажмите кнопку ниже: она перенесёт {n} в предложение." },
  capLine: { en: "At most {n} here, set by the automatic design.", ro: "Cel mult {n} aici, din proiectarea automată.", ru: "Здесь не больше {n}, по автоматическому проекту." },
  capNone: { en: "No panels here, by the automatic design.", ro: "Fără panouri aici, din proiectarea automată.", ru: "Здесь без панелей, по автоматическому проекту." },
  capOff: { en: "Use every place", ro: "Folosește toate locurile", ru: "Занять все места" },
  autoNoRoof: { en: "Draw the roof first (step 1): the design needs its sides.", ro: "Desenează întâi acoperișul (pasul 1): proiectarea are nevoie de părțile lui.", ru: "Сначала нарисуйте крышу (шаг 1): для проекта нужны её скаты." },
  wireAllOk: { en: "All {np} are wired into {ns}, within the inverter's limits.", ro: "Toate cele {np} sunt legate în {ns}, în limitele invertorului.", ru: "Все {np} собраны в цепочки ({s}) в пределах инвертора." },
  wireIssues: { en: "The strings need a look:", ro: "Șirurile au nevoie de atenție:", ru: "Цепочки требуют внимания:" },
  packLbl: { en: "Packing", ro: "Așezarea panourilor", ru: "Раскладка панелей" },
  packBest: { en: "Most panels, rows centred", ro: "Cele mai multe, rânduri centrate", ru: "Больше всего, ряды по центру" },
  packGrid: { en: "Aligned grid", ro: "Grilă aliniată", ru: "Ровная сетка" },
  packHelp: { en: "Most panels: each row is packed and centred on its own, so a hip or a slanted side holds more. The grid keeps the panels in straight columns.", ro: "Cele mai multe: fiecare rând e așezat și centrat separat, așa că o parte în trapez sau oblică ține mai multe. Grila ține panourile în coloane drepte.", ru: "Больше всего: каждый ряд раскладывается и центрируется отдельно, на вальмовом или скошенном скате помещается больше. Сетка держит панели ровными столбцами." },
};

function makeT(lang) {
  return (k, vars) => {
    const e = TX[k];
    let s = e ? (e[lang] || e.en) : k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.split("{" + a + "}").join(String(b));
    return s;
  };
}

// "18 panels" / "18 panouri" / "20 de panouri" / "18 панелей" / "3 панелі"
function panelsNoun(n, lang) {
  if (lang === "ru" || lang === "uk") {
    const m10 = n % 10, m100 = n % 100;
    return m10 === 1 && m100 !== 11 ? "панель" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? (lang === "uk" ? "панелі" : "панели") : "панелей";
  }
  if (lang === "ro") return n === 1 ? "panou" : n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? "de panouri" : "panouri";
  return n === 1 ? "panel" : "panels";
}
// "3 strings" / "3 șiruri" / "20 de șiruri" / "3 цепочки" / "5 цепочек"
function stringsNoun(n, lang) {
  if (lang === "ru" || lang === "uk") {
    const m10 = n % 10, m100 = n % 100;
    return m10 === 1 && m100 !== 11 ? "цепочка" : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? "цепочки" : "цепочек";
  }
  if (lang === "ro") return n === 1 ? "șir" : n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? "de șiruri" : "șiruri";
  return n === 1 ? "string" : "strings";
}
function yearsLabel(y, lang) {
  if (y == null) return lang === "ro" ? "25+ ani" : lang === "ru" ? "25+ лет" : lang === "uk" ? "25+ років" : "25+ years";
  // the word follows the language's own plural rule: 7,4 года; 5 лет; 25 de ani; 1 рік
  return yearsN(Math.round(y * 10) / 10, lang);
}

/* ------------------------------------------------------------ constants --- */
const PLANE_STYLE = { color: "#2E9A5E", weight: 2, fillColor: "#2E9A5E", fillOpacity: 0.16 };
const PLANE_ON = { color: "#E89B2D", weight: 3, fillColor: "#E89B2D", fillOpacity: 0.14 };
const OBSTACLE_STYLE = { color: "#C4543B", weight: 2, fillColor: "#C4543B", fillOpacity: 0.35 };
const TREE_STYLE = { color: "#6E8F3E", weight: 2, fillColor: "#6E8F3E", fillOpacity: 0.35 };
// the buildings found in OpenStreetMap, to pick one; the one under the pin stands out; an outline kept as a guide to draw over
const OSM_STYLE = { color: "#E89B2D", weight: 2, dashArray: "6 5", fillColor: "#E89B2D", fillOpacity: 0.08 };
const OSM_HOME = { color: "#E89B2D", weight: 3, dashArray: "", fillColor: "#E89B2D", fillOpacity: 0.2 };
const OSM_GUIDE = { color: "#E89B2D", weight: 2, dashArray: "4 6", fill: false, interactive: false };
const OSM_ATTR = "Buildings &copy; OpenStreetMap contributors";
// a side's own panel direction (none: the roof's setting)
const ORIENTS = ["portrait", "landscape", "auto"];
// a DC route (roof to inverter) and an AC route (inverter to meter): told apart by colour and by the dash
const CABLE_STYLE = { dc: { color: "#E8642D", weight: 4, opacity: 0.95 }, ac: { color: "#3B82D6", weight: 4, opacity: 0.95, dashArray: "9 6" } };
// one colour per string, in order; the string's number goes with it on the map and in the plan, so colour is never alone
const STRING_COLORS = ["#E8642D", "#3B82D6", "#D9A21B", "#8E5BD9", "#1FA38A", "#D6457E", "#6E9E2A", "#4D5BD6"];
// the shade map: the more of its direct sun a panel loses, the darker it is drawn
const SHADE_BANDS = [[0.02, 0.1, 0.28], [0.1, 0.2, 0.48], [0.2, 0.4, 0.66], [0.4, 2, 0.84]];
const SHADE_OUT_PCT = 20;

// Matches lib/supplierCatalog.js's ROOF_TYPE_MOUNT_TEST keys exactly, so a
// plane's chosen roof type maps straight to a real, verified mount SKU.
const ROOF_TYPES = ["tile", "metalTile", "fibreCement", "trapezoidal", "standingSeam", "flat", "ground"];
const ROOF_TYPE_LABEL = {
  tile: { ro: "Țiglă", en: "Tile", ru: "Черепица", uk: "Черепиця" },
  metalTile: { ro: "Țiglă metalică", en: "Metal tile", ru: "Металлочерепица", uk: "Металочерепиця" },
  fibreCement: { ro: "Ardezie (fibrociment)", en: "Fibre-cement sheet", ru: "Шифер", uk: "Шифер" },
  trapezoidal: { ro: "Tablă cutată", en: "Trapezoidal sheet", ru: "Профлист", uk: "Профнастил" },
  standingSeam: { ro: "Tablă fălțuită", en: "Standing-seam metal", ru: "Фальцевая кровля", uk: "Фальцева покрівля" },
  flat: { ro: "Terasă (acoperiș plat)", en: "Flat roof or terrace", ru: "Плоская крыша", uk: "Плаский дах або тераса" },
  ground: { ro: "Sol sau carport", en: "Ground or carport", ru: "Грунт или навес", uk: "Ґрунт або навіс" },
};

const OBSTACLE_KINDS = ["chimney", "vent", "pipe", "skylight", "dormer", "tree", "other"];
const KIND_LABEL = {
  chimney: { ro: "Coș", en: "Chimney", ru: "Дымоход", uk: "Димар" },
  vent: { ro: "Ventilație", en: "Vent", ru: "Вентиляция", uk: "Вентиляція" },
  pipe: { ro: "Țeavă", en: "Pipe", ru: "Труба", uk: "Труба" },
  skylight: { ro: "Fereastră de acoperiș", en: "Skylight", ru: "Мансардное окно", uk: "Мансардне вікно" },
  dormer: { ro: "Lucarnă", en: "Dormer", ru: "Слуховое окно", uk: "Слухове вікно" },
  tree: { ro: "Copac", en: "Tree", ru: "Дерево", uk: "Дерево" },
  other: { ro: "Altceva", en: "Something else", ru: "Другое", uk: "Інше" },
};

// Draggable points for a lightweight single-line layout; real electrical
// validation lives in the separate String Designer.
const MARKER_TYPES = ["mainPanel", "meter", "inverter", "secondaryPanel"];
const MARKER_LABEL = {
  mainPanel: { ro: "Tablou principal", en: "Main panel", ru: "Главный щит", uk: "Головний щит" },
  meter: { ro: "Contor", en: "Meter", ru: "Счётчик", uk: "Лічильник" },
  inverter: { ro: "Invertor", en: "Inverter", ru: "Инвертор", uk: "Інвертор" },
  secondaryPanel: { ro: "Tablou secundar", en: "Secondary panel", ru: "Доп. щит", uk: "Дод. щит" },
};
const MARKER_ABBR = { mainPanel: "TP", meter: "C", inverter: "INV", secondaryPanel: "TS" };

// The eight ways a roof can face, as PVGIS azimuths (0 = south, -90 = east),
// laid out as a compass: north at the top.
const DIRS = [
  { az: 135, en: "NW", ro: "NV", ru: "СЗ", uk: "ПнЗх" }, { az: 180, en: "N", ro: "N", ru: "С", uk: "Пн" }, { az: -135, en: "NE", ro: "NE", ru: "СВ", uk: "ПнСх" },
  { az: 90, en: "W", ro: "V", ru: "З", uk: "Зх" }, null, { az: -90, en: "E", ro: "E", ru: "В", uk: "Сх" },
  { az: 45, en: "SW", ro: "SV", ru: "ЮЗ", uk: "ПдЗх" }, { az: 0, en: "S", ro: "S", ru: "Ю", uk: "Пд" }, { az: -45, en: "SE", ro: "SE", ru: "ЮВ", uk: "ПдСх" },
];
const angleGap = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);
const nearestDir = (az) => DIRS.filter(Boolean).reduce((best, d) => (angleGap(d.az, az) < angleGap(best.az, az) ? d : best));

// Same per-market kg CO2/kWh factors as PrintSheet.jsx's MKT table.
const CO2_FACTOR = { RO: 0.30, MD: 0.40, DE: 0.35 };

const PIN_SVG = `<svg class="sd-pin" viewBox="0 0 32 40" aria-hidden="true"><path d="M16 39s13-12.4 13-23A13 13 0 0 0 3 16c0 10.6 13 23 13 23z" fill="#E89B2D" stroke="#fff" stroke-width="2"/><path d="M10.5 17.5 16 13l5.5 4.5V23h-3.6v-3.4h-3.8V23h-3.6z" fill="#142A21"/></svg>`;

function uid() { return Math.random().toString(36).slice(2, 10); }
function ringToLatLon(layer) { return (layer.getLatLngs()[0] || []).map((ll) => [ll.lat, ll.lng]); }
// The strings set by hand go with the roof (site_design.wiring, lib/roofStrings.js handStrings); none: the automatic ones.
// the sky at a place (lib/skyShare.js fetchSky), kept while the page is open: it does not change while a roof is designed
const SKY_MEMO = new Map();
// the buildings found round a pin, per place (4 decimals), for this session
const OSM_MEMO = new Map();
const wiringFields = (w) => (w && Array.isArray(w.strings) ? { wiring: w } : {});

function centroidOf(ring) {
  let sx = 0, sy = 0;
  for (const [a, b] of ring) { sx += a; sy += b; }
  return [sx / ring.length, sy / ring.length];
}
// whether a [lat, lon] point lies inside a [lat, lon] ring (a house is small enough for the flat test)
function insideLL([y, x], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// A circle drawn by geoman becomes a plain polygon ring at once, so a tree
// flows through the same obstacle pipeline as any other shape.
function circleToRing(center, radiusM, n) {
  const R = 6371000;
  const latRad = (center.lat * Math.PI) / 180;
  const dLat = (radiusM / R) * (180 / Math.PI);
  const dLon = (radiusM / (R * Math.cos(latRad))) * (180 / Math.PI);
  const ring = [];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    ring.push([center.lat + dLat * Math.sin(a), center.lng + dLon * Math.cos(a)]);
  }
  return ring;
}
// One shared SVG pattern (a small cell grid with a soft highlight) as the fill
// for every placed panel, so hundreds of panels cost the same as plain shapes.
function ensurePanelPattern(map) {
  const svg = map.getPanes().overlayPane.querySelector("svg");
  if (!svg || svg.querySelector("#sdPanelCells")) return;
  const NS = "http://www.w3.org/2000/svg";
  let defs = svg.querySelector("defs");
  if (!defs) { defs = document.createElementNS(NS, "defs"); svg.insertBefore(defs, svg.firstChild); }
  const pattern = document.createElementNS(NS, "pattern");
  pattern.setAttribute("id", "sdPanelCells");
  pattern.setAttribute("patternUnits", "objectBoundingBox");
  pattern.setAttribute("patternContentUnits", "objectBoundingBox");
  pattern.setAttribute("width", "0.2");
  pattern.setAttribute("height", "0.1");
  const bg = document.createElementNS(NS, "rect");
  bg.setAttribute("width", "1"); bg.setAttribute("height", "1"); bg.setAttribute("fill", "#0F2A4A");
  const shine = document.createElementNS(NS, "rect");
  shine.setAttribute("x", "0.08"); shine.setAttribute("y", "0.08");
  shine.setAttribute("width", "0.5"); shine.setAttribute("height", "0.3");
  shine.setAttribute("fill", "#3D6FA8"); shine.setAttribute("opacity", "0.4");
  const grid = document.createElementNS(NS, "rect");
  grid.setAttribute("width", "1"); grid.setAttribute("height", "1"); grid.setAttribute("fill", "none");
  grid.setAttribute("stroke", "#4A7FB5"); grid.setAttribute("stroke-width", "0.06");
  pattern.appendChild(bg); pattern.appendChild(shine); pattern.appendChild(grid);
  defs.appendChild(pattern);
}
// Screen-upright bearing (degrees) from a to b, so an edge's length label
// runs along the edge and is never upside-down.
function edgeAngleDeg(a, b) {
  const [p0, p1] = project([a, b], a[0], a[1]);
  let deg = (Math.atan2(-(p1[1] - p0[1]), p1[0] - p0[0]) * 180) / Math.PI;
  if (deg > 90 || deg < -90) deg += 180;
  return deg;
}


// A length typed in full and sent once, on Enter or on leaving the field (Esc drops it): a half-typed "1" of "12.4" must
// never resize the roof, as NumInput's send-while-typing would.
function LenInput({ value, onCommit, ...rest }) {
  const [draft, setDraft] = useState(null);
  const drop = useRef(false);
  return (
    <input type="number" inputMode="decimal" step="0.01" min="0.1" max="500" {...rest} value={draft ?? value}
      // the whole value selected on focus: a click and a new number replaces it, never adds digits to it
      onFocus={(e) => { drop.current = false; setDraft(String(value)); const el = e.currentTarget; requestAnimationFrame(() => { try { el.select(); } catch { /* not selectable */ } }); }}
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === "Escape") drop.current = true;
      }}
      onBlur={() => {
        const n = Number(draft);
        if (!drop.current && draft != null && draft !== "" && Number.isFinite(n) && n > 0 && Math.abs(n - Number(value)) >= 0.005) onCommit(n);
        setDraft(null);
      }} />
  );
}

// The site check's counts saved with a verified roof, or null.
function cleanWhat(w) {
  if (!w || typeof w !== "object") return null;
  const one = (x) => (Array.isArray(x) && x.length === 2 && x.every((n) => Number.isInteger(n) && n >= 0 && n < 1000) ? [x[0], x[1]] : null);
  const out = { edges: one(w.edges), pitches: one(w.pitches), heights: one(w.heights) };
  return out.edges && out.pitches && out.heights ? out : null;
}

// A pitch from two heights taken on site: the ridge's height above the eaves and the level depth from the eaves to under the
// ridge (filled from the drawing). Closed until asked for; the pitch is used only on a click.
function HeightsPitch({ tr, nf, runM, onUse }) {
  const [open, setOpen] = useState(false);
  const [rise, setRise] = useState("");
  const [run, setRun] = useState("");
  if (!open) return <button type="button" className="sd-btn" onClick={() => { setRun(runM > 0 ? String(runM) : ""); setOpen(true); }}>{tr("fromHeights")}</button>;
  const deg = pitchFromHeights(Number(rise), Number(run));
  const d = deg != null && deg <= 60 ? Math.round(deg) : null;
  return (
    <div className="sd-heights">
      <span className="sd-lbl">{tr("fromHeights")}</span>
      <div className="sd-grid2">
        <label className="sd-field">
          <span className="sd-lbl">{tr("riseLbl")}</span>
          <span className="sd-numwrap">
            <input type="number" inputMode="decimal" className="sd-num" min="0" max="30" step="0.05" value={rise} onChange={(e) => setRise(e.target.value)} />
            <span className="sd-unit">m</span>
          </span>
        </label>
        <label className="sd-field">
          <span className="sd-lbl">{tr("runLbl")}</span>
          <span className="sd-numwrap">
            <input type="number" inputMode="decimal" className="sd-num" min="0" max="60" step="0.05" value={run} onChange={(e) => setRun(e.target.value)} />
            <span className="sd-unit">m</span>
          </span>
        </label>
      </div>
      <span className="sd-note">{tr("heightsHelp")}</span>
      <div className="sd-pair">
        <button type="button" className="sd-btn key" disabled={d == null} onClick={() => { onUse(d); setOpen(false); setRise(""); }}>
          {d == null ? tr("useDegNone") : tr("useDeg", { d: nf(d, 0) })}
        </button>
        <button type="button" className="sd-btn" onClick={() => setOpen(false)}>{tr("cancel")}</button>
      </div>
    </div>
  );
}

// The roof shapes as small plans seen from above: the outline and its ridges and hips.
function ShapeFig({ kind }) {
  const p = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinejoin: "round", strokeLinecap: "round" };
  return (
    <svg viewBox="0 0 32 24" width="32" height="24" aria-hidden="true">
      {kind === "sides" && <path d="M5 19 L9 5 L27 6 L29 19 Z" {...p} strokeDasharray="3 2.4" />}
      {kind === "gable" && <><rect x="4" y="5" width="24" height="14" {...p} /><path d="M4 12 H28" {...p} /></>}
      {kind === "hip" && <><rect x="4" y="5" width="24" height="14" {...p} /><path d="M4 5 L11 12 L4 19 M28 5 L21 12 L28 19 M11 12 H21" {...p} /></>}
      {kind === "shed" && <><rect x="4" y="5" width="24" height="14" {...p} /><path d="M16 8 V16 M12.5 12.8 L16 16.3 L19.5 12.8" {...p} /></>}
      {kind === "flat" && <><rect x="4" y="5" width="24" height="14" {...p} /><path d="M8 9.5 H24 M8 14.5 H24" {...p} strokeDasharray="2.6 1.8" /></>}
      {kind === "l" && <><path d="M4 4 H28 V12 H14 V21 H4 Z" {...p} /><path d="M4 8 H28 M9 8 V21" {...p} /></>}
    </svg>
  );
}

const clampNum = (v, lo, hi) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : lo; };
const savedNum = (v, d) => (v === "" || v == null || !Number.isFinite(Number(v)) ? d : Number(v));

// the photo and where it lies, as they are kept with the roof (null when there is none)
const photoFields = (ph) => ({ photoUrl: ph?.url || null, photoPlace: ph?.place || null });

/* ============================================================ component === */
export default function SiteDesigner({
  lang, lat, lon, address = "", siteDesign, onChange, onApply, applying = false, projectId = null,
  projectInputs = {}, onComputeQuote, onClose, money, onFlush,
  // opened from the design checks' "Design the roof for me": the roof is designed on its own as soon as it is loaded
  autoStart = false,
}) {
  const tr = useMemo(() => makeT(lang), [lang]);
  const L3 = (o) => o[lang] || o.en;
  const fmtMoney = money || ((n) => "€" + Math.round(n).toLocaleString("en-IE"));
  const loc = { en: "en-GB", ru: "ru-RU", uk: "uk-UA" }[lang] || "ro-RO";
  const nf = (n, d = 0) => Number(n).toLocaleString(loc, { maximumFractionDigits: d, minimumFractionDigits: d });
  // what the label at the cursor says while an outline is drawn (components/drawReadout.js)
  const readoutText = useRef(null);
  useEffect(() => { readoutText.current = (m, a) => `${nf(m, 1)} m` + (a ? `, ${nf(a, 1)} m²` : ""); });

  const shellRef = useRef(null);
  const stageRef = useRef(null);
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const Lref = useRef(null);
  const planeLayers = useRef(new Map());
  const obstacleLayers = useRef(new Map());
  const markerLayers = useRef(new Map());
  const cableLayers = useRef(new Map());
  const panelGroupRef = useRef(null);
  // the shade map and the strings, each drawn over the panels in a layer of its own
  const shadeGroupRef = useRef(null);
  const stringGroupRef = useRef(null);
  const shadeTimer = useRef(null);
  const moveTimer = useRef(null);
  // the panels placed now, side by side (fitSidesFor, then limitPanels): what a tap on a panel and the strings read
  const fitsRef = useRef([]);
  const shapeRef = useRef("sides");
  const cableKindRef = useRef("dc");
  const dimensionGroupRef = useRef(null);
  const measureLayerRef = useRef(null);
  // the buildings found round the pin (OpenStreetMap), and an outline kept to draw a roof over by hand
  const osmGroupRef = useRef(null);
  const guideRef = useRef(null);
  const measurePtsRef = useRef([]);
  const pendingKind = useRef(null);
  const toolRef = useRef(null);
  const markerTypeRef = useRef("mainPanel");
  const placeKindRef = useRef("vent");
  const selectedRef = useRef(null);
  const showDimensionsRef = useRef(true);
  const layoutTimer = useRef(null);
  const commitTimer = useRef(null);
  const api = useRef({});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // closing with a roof whose panels differ from the offer's: the designer asks once (requestClose, set each render)
  const [closeAsk, setCloseAsk] = useState(false);
  const requestCloseRef = useRef(() => onClose?.());
  // the question in view when it appears (on a phone the result panel scrolls on its own)
  const closeAskRef = useRef(null);
  // (on a phone the side panel sits under the map, its tabs over the top of the pinned result until it is scrolled up)
  useEffect(() => {
    const el = closeAskRef.current;
    if (!closeAsk || !el) return;
    if (window.matchMedia?.("(max-width: 860px)").matches) el.closest(".sd-side")?.scrollIntoView({ block: "start" });
    else el.scrollIntoView({ block: "nearest" });
  }, [closeAsk]);

  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [tool, setTool] = useState(null);
  const [markerType, setMarkerType] = useState("mainPanel");
  const [measureResult, setMeasureResult] = useState(null);
  const [showDimensions, setShowDimensions] = useState(true);
  // roads, towns and villages over the imagery (lib/mapLabels.js)
  const [showNames, setShowNames] = useState(true);
  const namesLayer = useRef(null);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [shapes, setShapes] = useState({ planes: [], obstacles: [], markers: [], cables: [] });
  const [selectedId, setSelectedId] = useState(null);
  const [layout, setLayout] = useState(null);
  // the roof's shape picked in step 1: drawn side by side, or split from the building's outline
  const [shapeKind, setShapeKind] = useState("sides");
  // a word after something the designer did on its own (corners squared) or could not do (an outline it cannot split)
  const [notice, setNotice] = useState("");
  // the year's shade on the panels placed now (lib/roofShade.js), with the panels it was worked out for
  const [shade, setShade] = useState(null);
  const [showShade, setShowShade] = useState(false);
  // the strings for the quote's inverter (lib/roofStrings.js), with the panels they were planned for
  const [wiring, setWiring] = useState(null);
  // strings moved by hand (site_design.wiring): kept while they fit the panels placed (lib/roofWiring.js stringsFor)
  const handRef = useRef(siteDesign?.wiring && typeof siteDesign.wiring === "object" && Array.isArray(siteDesign.wiring.strings) ? siteDesign.wiring : null);
  // the panels picked with the wiring tool, "side:index"
  const [wirePick, setWirePick] = useState([]);
  const [showStrings, setShowStrings] = useState(true);
  const [cableKind, setCableKind] = useState("dc");
  const [planBusy, setPlanBusy] = useState(false);
  // how the roof was designed: from the satellite until the installer has measured it on site; the offer says which
  const [designStatus, setDesignStatus] = useState(() => (siteDesign?.status === "verified" ? "verified" : "satellite"));
  const [verifiedAt, setVerifiedAt] = useState(() => (/^\d{4}-\d{2}-\d{2}$/.test(String(siteDesign?.verifiedAt || "")) ? siteDesign.verifiedAt : ""));
  // what was measured when the roof was marked verified (the site check's counts then); none on a roof verified before it
  const [verifiedWhat, setVerifiedWhat] = useState(() => cleanWhat(siteDesign?.verifiedWhat));
  const statusRef = useRef({ status: designStatus, verifiedAt: designStatus === "verified" ? verifiedAt : "", verifiedWhat: designStatus === "verified" ? verifiedWhat : null });
  // the buildings round the pin (app/api/building-outline): "", "loading", "ok", "none", "failed"; and an outline kept as a guide
  const [osm, setOsm] = useState("");
  // the quick start: open on a new roof, folded to one line on a roof already drawn (its sides come first then)
  const [quickOpen, setQuickOpen] = useState(() => !(Array.isArray(siteDesign?.planes) && siteDesign.planes.length));
  const [guideOn, setGuideOn] = useState(false);
  // what the sun gives each side, worked out per side (lib/sideYield.js), and kept for the quote and the offer
  const [yields, setYields] = useState({});
  const yieldCache = useRef(new Map());
  // the light at the house month by month and how much of it is diffuse (PVGIS, lib/pvgisSky.js): shade takes only the
  // direct part, so the shade of what is drawn comes off each side's yield with it (lib/skyShare.js); { key, hh, kd } or
  // { key, failed }
  const [sky, setSky] = useState(null);
  const [skyTry, setSkyTry] = useState(0);
  const sidesRef = useRef(Array.isArray(siteDesign?.sides) ? siteDesign.sides : []);
  const aliveRef = useRef(true);
  useEffect(() => { aliveRef.current = true; return () => { aliveRef.current = false; }; }, []);
  // a photo (drone or phone) laid over the map: its address, and where it lies on the ground (null: the offer's picture only)
  const [photo, setPhoto] = useState(() => {
    const url = /^https:\/\/[^\s"']+$/.test(String(siteDesign?.photoUrl || "")) ? siteDesign.photoUrl : "";
    return url ? { url, place: cleanPlace(siteDesign?.photoPlace) } : null;
  });
  const photoRef = useRef(photo);
  useEffect(() => { photoRef.current = photo; });
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoFail, setPhotoFail] = useState(false);
  // the handles show while it is being placed; a photo already placed on an earlier visit starts settled
  const [photoAdjust, setPhotoAdjust] = useState(() => !cleanPlace(siteDesign?.photoPlace));
  const photoFile = useRef(null);
  const photoLayerRef = useRef(null);
  const photoClassRef = useRef(null);
  const photoHandlesRef = useRef(null);
  const [step, setStep] = useState(1);
  markerTypeRef.current = markerType;

  // The panel and spacing: what was saved with this roof, else the panel in
  // the quote's equipment list, else the best one in stock.
  const saved = siteDesign?.layout && typeof siteDesign.layout === "object" ? siteDesign.layout : {};
  // (the panel's size: its supplier-catalog entry, which carries dimensions; the equipment register holds electrical values only)
  const bomPanelId = useMemo(() => {
    try {
      const line = (Array.isArray(projectInputs?.bom) ? projectInputs.bom : []).find((l) => l?.kind === "panel" && (Number(l.qty) || 0) > 0);
      return matchSpec(PANELS, line)?.id || null;
    } catch { return null; }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [panelId, setPanelId] = useState(() => (PANELS.some((x) => x.id === saved.panelId) ? saved.panelId : bomPanelId || recommendPanel().id));
  const [orientation, setOrientation] = useState(() => (["portrait", "landscape", "auto"].includes(saved.orientation) ? saved.orientation : "portrait"));
  const [rowSpacingCm, setRowSpacingCm] = useState(() => savedNum(saved.rowSpacingCm, 2));
  const [colSpacingCm, setColSpacingCm] = useState(() => savedNum(saved.colSpacingCm, 2));
  const [setbackCm, setSetbackCm] = useState(() => savedNum(saved.setbackCm, 30));
  const [clusterMaxW, setClusterMaxW] = useState(() => savedNum(saved.clusterMaxW, 0));
  const [clusterMaxH, setClusterMaxH] = useState(() => savedNum(saved.clusterMaxH, 0));
  const [clusterGap, setClusterGap] = useState(() => savedNum(saved.clusterGap, 0));
  // how many of the panels that fit go on the roof: what the quote needs, the whole roof, or the installer's own number.
  // A roof drawn before this choice existed was filled whole, and stays so until changed.
  const [fill, setFill] = useState(() => (["target", "roof", "own"].includes(saved.fill) ? saved.fill
    : Array.isArray(siteDesign?.planes) && siteDesign.planes.length ? "roof" : "target"));
  const [fillOwn, setFillOwn] = useState(() => savedNum(saved.fillOwn, 0));
  // what the quote asks for, in panels of the chosen model; its kW is kept to 0.1, so a
  // quarter panel of slack keeps a roof applied from here at the same count when reopened
  const targetKw = Number(projectInputs?.kw) || 0;
  const panelW = Number(findPanel(panelId)?.watt) || 0;
  // the quote's own panel count when the designer fits the quote's panel: the roof and the offer then count the same
  // (lib/roofWiring.js roofCountFor reads a roof saved this way back with the quote's count)
  const quoteN = quotePanels(projectInputs?.bom);
  const targetPanels = quoteN > 0 && (!bomPanelId || panelId === bomPanelId) ? quoteN
    : targetKw > 0 && panelW > 0 ? Math.max(1, Math.ceil((targetKw * 1000) / panelW - 0.25)) : 0;
  const fillCount = fill === "own" ? fillOwn : fill === "target" ? targetPanels : 0;
  // the distance kept round vents and chimneys: none on a roof drawn before the setting existed (its panels do not
  // move), 15 cm on a new one
  const [clearanceCm, setClearanceCm] = useState(() => savedNum(saved.obstacleClearanceCm, Array.isArray(siteDesign?.planes) && siteDesign.planes.length ? 0 : 15));
  // how the panels are packed (lib/roofLayout.js fitOptions pack): the best packing on a new roof; a roof drawn before it
  // existed keeps its grid (and so its panels) until it is redesigned or switched
  const [pack, setPack] = useState(() => (saved.pack === "best" || saved.pack === "grid" ? saved.pack
    : Array.isArray(siteDesign?.planes) && siteDesign.planes.length ? "grid" : "best"));
  // what the last automatic design did (autoRoofCount), said under the result until the roof is changed by hand
  const [autoNote, setAutoNote] = useState(null);
  const settings = { panelId, orientation, rowSpacingCm, colSpacingCm, setbackCm, clusterMaxW, clusterMaxH, clusterGap, fill, fillOwn, fillCount, obstacleClearanceCm: clearanceCm, pack };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // The quote's inverter, for the strings: the equipment register's entry (its limits per tracker), else the catalog's.
  // None in the quote: the strings say so rather than plan for an inverter nobody chose.
  const bomNow = projectInputs?.bom;
  const marketNow = projectInputs?.market;
  const kwNow = Number(projectInputs?.kw) || 0;
  // (lib/roofWiring.js wiringGear: the same rule as the roof plan, the design checks and the offer; the register's panel
  // when the quote's panel is in it, for the strings' voltages)
  const gear = useMemo(() => {
    const bom = Array.isArray(bomNow) ? bomNow : [];
    const line = bom.find((l) => l?.kind === "inverter" && (Number(l.qty) || 0) > 0);
    if (!line) return { inverter: null, count: 0, name: "", regPanel: null };
    const g = wiringGear({ bom, kw: kwNow, market: marketNow });
    return { inverter: g.inverter, count: g.inverters, name: g.name, regPanel: g.regPanel, source: g.source };
  }, [bomNow, kwNow, marketNow]);
  const gearRef = useRef(gear);
  const marketRef = useRef(marketNow);
  // what the map's handlers read, kept in step after each render
  useEffect(() => { shapeRef.current = shapeKind; cableKindRef.current = cableKind; gearRef.current = gear; marketRef.current = marketNow; });

  /* ------------------------------------------------------------ the map --- */
  useEffect(() => {
    let cancelled = false;
    const history = { list: [], index: -1, restoring: false };

    function styleOf(layer) {
      const on = layer._sdId === selectedRef.current;
      if (layer._sdKind === "plane") {
        // the other sides of the roof being worked on show with it, a little quieter
        const sel = planeLayers.current.get(selectedRef.current);
        if (!on && sel && sel._sdGroup && sel._sdGroup === layer._sdGroup) return { ...PLANE_ON, weight: 2, fillOpacity: 0.08 };
        return on ? PLANE_ON : PLANE_STYLE;
      }
      if (layer._sdKind === "cable") return { ...CABLE_STYLE[layer._sdCable] || CABLE_STYLE.dc, weight: on ? 7 : 4 };
      const base = layer._sdObstacleKind === "tree" ? TREE_STYLE : OBSTACLE_STYLE;
      return on ? { ...base, weight: 4 } : base;
    }
    function restyle() {
      for (const l of planeLayers.current.values()) l.setStyle(styleOf(l));
      for (const l of obstacleLayers.current.values()) l.setStyle(styleOf(l));
      for (const l of cableLayers.current.values()) l.setStyle(styleOf(l));
      for (const [id, m] of markerLayers.current) m.getElement()?.querySelector(".sd-mk")?.classList.toggle("on", id === selectedRef.current);
    }
    const stepOf = (id) => (planeLayers.current.has(id) ? 1 : cableLayers.current.has(id) ? 4 : 2);

    function selectFromMap(ev, id) {
      // While drawing or measuring, a click on a shape belongs to that tool.
      if (toolRef.current && toolRef.current !== "edit") return;
      Lref.current.DomEvent.stop(ev);
      setSelectedId(id);
      setStep(stepOf(id));
    }
    function placeMarker(latlng, type, id) {
      const L = Lref.current;
      const icon = L.divIcon({
        className: "sd-mk-wrap",
        html: `<span class="sd-mk">${MARKER_ABBR[type] || "?"}</span>`,
        iconSize: [30, 30], iconAnchor: [15, 15],
      });
      const mid = id || uid();
      const m = L.marker(latlng, { icon, draggable: true, pmIgnore: true, title: L3(MARKER_LABEL[type] || MARKER_LABEL.mainPanel) }).addTo(mapRef.current);
      m._sdMarkerType = type; m._sdId = mid;
      m.on("dragend", () => commit({ geometry: false }));
      m.on("click", (ev) => selectFromMap(ev, mid));
      markerLayers.current.set(mid, m);
      return m;
    }
    function attachPlane(layer, id, { tilt = 35, az = 0, roofType = "tile", guessed = false, heightM = 0, tiltSource = "estimated", group = null, shape = null, ridge = null, flip = false, skip = null, edgesMeasured = null, orient = null, maxPanels = null } = {}) {
      layer._sdKind = "plane"; layer._sdId = id;
      layer._sdHeight = clampNum(heightM, 0, 30);
      layer._sdTiltSrc = ["estimated", "measured", "typed"].includes(tiltSource) ? tiltSource : "estimated";
      layer._sdTilt = clampNum(tilt, 0, 60); layer._sdAzimuth = clampNum(az, -180, 180);
      layer._sdRoofType = ROOF_TYPES.includes(roofType) ? roofType : "tile";
      layer._sdAzGuess = guessed;
      // a side split from a building's outline knows its roof (the other sides with the same group) and its shape
      layer._sdGroup = typeof group === "string" && /^[a-z0-9]{1,24}$/.test(group) ? group : null;
      layer._sdShape = layer._sdGroup && ROOF_SHAPES.includes(shape) ? shape : null;
      layer._sdRidge = ridge === "short" ? "short" : null;
      layer._sdFlip = !!flip;
      // the panels taken out by hand, as points on the ground (lib/roofLayout.js skipPanels), and the edges measured on site
      layer._sdSkip = cleanSkip(skip);
      layer._sdEdges = Array.isArray(edgesMeasured) ? edgesMeasured.slice(0, 64).map(Boolean) : [];
      layer._sdOrient = ORIENTS.includes(orient) ? orient : null;
      // at most this many panels on the side, set by the roof designed on its own (lib/roofLayout.js capSide)
      layer._sdMax = Number.isInteger(maxPanels) && maxPanels >= 0 ? maxPanels : null;
      layer.setStyle(styleOf(layer));
      // geoman fires its edit events on the shape itself, never on the map; a side reshaped by hand no longer has the
      // lengths measured on site
      layer.on("pm:edit", () => { layer._sdEdges = []; commit({ geometry: true }); });
      layer.on("click", (ev) => selectFromMap(ev, id));
      planeLayers.current.set(id, layer);
    }
    function attachObstacle(layer, id, kind, heightM, heightTyped = false) {
      layer._sdKind = "obstacle"; layer._sdId = id;
      layer._sdObstacleKind = OBSTACLE_KINDS.includes(kind) ? kind : "chimney";
      layer._sdHeight = Number.isFinite(Number(heightM)) && heightM !== null && heightM !== "" ? clampNum(heightM, 0, 30) : (OBSTACLE_HEIGHT_DEFAULT[layer._sdObstacleKind] ?? 0);
      layer._sdHTyped = heightTyped === true;
      layer.setStyle(styleOf(layer));
      layer.on("pm:edit", () => commit({ geometry: true }));
      layer.on("click", (ev) => selectFromMap(ev, id));
      obstacleLayers.current.set(id, layer);
    }
    // A cable route: a line on the map, DC (roof to inverter) or AC (inverter to meter), and the height it climbs or drops,
    // which the map cannot see.
    function attachCable(layer, id, kind, dropM) {
      layer._sdKind = "cable"; layer._sdId = id;
      layer._sdCable = kind === "ac" ? "ac" : "dc";
      layer._sdDrop = Math.round(clampNum(dropM ?? 0, 0, 50) * 10) / 10;
      layer.setStyle(styleOf(layer));
      layer.on("pm:edit", () => commit({ geometry: false }));
      layer.on("click", (ev) => selectFromMap(ev, id));
      cableLayers.current.set(id, layer);
    }
    const pathOf = (layer) => { const ll = layer.getLatLngs(); return (Array.isArray(ll[0]) ? ll[0] : ll).map((p) => [p.lat, p.lng]); };

    // Every edge of every drawn shape, labelled with its real length:
    // recomputed from the live geometry, never stored.
    function renderDimensionLabels() {
      const map = mapRef.current, L = Lref.current;
      if (!map || !L) return;
      if (!dimensionGroupRef.current) dimensionGroupRef.current = L.layerGroup().addTo(map);
      dimensionGroupRef.current.clearLayers();
      if (!showDimensionsRef.current || map.getZoom() < 18) return;
      for (const layer of [...planeLayers.current.values(), ...obstacleLayers.current.values()]) {
        const ring = ringToLatLon(layer);
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i], b = ring[(i + 1) % ring.length];
          const lengthM = map.distance(L.latLng(a), L.latLng(b));
          // an edge too short on screen for its label would only bury the shape
          if (map.latLngToContainerPoint(a).distanceTo(map.latLngToContainerPoint(b)) < 48) continue;
          const icon = L.divIcon({
            className: "sd-dim-icon",
            html: `<div class="sd-dim-label" style="transform:rotate(${edgeAngleDeg(a, b).toFixed(1)}deg)">${nf(lengthM, 1)} m</div>`,
            iconSize: [56, 18], iconAnchor: [28, 9],
          });
          L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { icon, interactive: false, pmIgnore: true, keyboard: false }).addTo(dimensionGroupRef.current);
        }
      }
    }

    // What is saved. The fields added with the roof shapes, the panels taken out, the measured edges and the cables are
    // written only when they hold something, so a roof drawn before them saves exactly as it did.
    function snapshotShapes() {
      const cables = [...cableLayers.current.entries()].map(([id, l]) => ({ id, kind: l._sdCable, path: pathOf(l), dropM: l._sdDrop || 0 })).filter((c) => c.path.length >= 2);
      return {
        planes: [...planeLayers.current.entries()].map(([id, l]) => ({
          id, polygon: ringToLatLon(l), tiltDeg: l._sdTilt, azimuthDeg: l._sdAzimuth, roofType: l._sdRoofType,
          heightM: l._sdHeight || 0, tiltSource: l._sdTiltSrc || "estimated",
          ...(l._sdGroup ? { group: l._sdGroup, shape: l._sdShape } : {}),
          ...(l._sdRidge ? { ridge: l._sdRidge } : {}),
          ...(l._sdFlip ? { flip: true } : {}),
          ...(l._sdSkip?.length ? { skip: l._sdSkip } : {}),
          ...(l._sdEdges?.some(Boolean) ? { edgesMeasured: l._sdEdges } : {}),
          ...(l._sdOrient ? { orient: l._sdOrient } : {}),
          ...(l._sdMax != null ? { maxPanels: l._sdMax } : {}),
        })),
        obstacles: [...obstacleLayers.current.entries()].map(([id, l]) => ({ id, polygon: ringToLatLon(l), kind: l._sdObstacleKind, heightM: l._sdHeight ?? 0, ...(l._sdHTyped ? { heightTyped: true } : {}) })),
        markers: [...markerLayers.current.entries()].map(([id, m]) => { const ll = m.getLatLng(); return { id, type: m._sdMarkerType, lat: ll.lat, lon: ll.lng }; }),
        ...(cables.length ? { cables } : {}),
      };
    }
    // React's copy of what is on the map, for the side panel.
    function mirror() {
      setShapes({
        planes: [...planeLayers.current.entries()].map(([id, l]) => ({
          id, tilt: l._sdTilt, az: l._sdAzimuth, roofType: l._sdRoofType, guessed: !!l._sdAzGuess, heightM: l._sdHeight || 0, tiltSource: l._sdTiltSrc || "estimated", area: slopeAreaM2(ringToLatLon(l), RACK_ROOFS.includes(l._sdRoofType) ? 0 : l._sdTilt ?? 35),
          polygon: ringToLatLon(l), group: l._sdGroup, shape: l._sdShape, ridge: l._sdRidge, flip: !!l._sdFlip, skipN: l._sdSkip?.length || 0, edges: l._sdEdges || [], orient: l._sdOrient || null, maxPanels: l._sdMax ?? null,
        })),
        obstacles: [...obstacleLayers.current.entries()].map(([id, l]) => ({ id, kind: l._sdObstacleKind, heightM: l._sdHeight ?? 0, heightTyped: !!l._sdHTyped })),
        markers: [...markerLayers.current.entries()].map(([id, m]) => ({ id, type: m._sdMarkerType })),
        cables: [...cableLayers.current.entries()].map(([id, l]) => { const path = pathOf(l); return { id, kind: l._sdCable, dropM: l._sdDrop || 0, path, lengthM: routeLengthM(path) }; }),
      });
    }
    function clearAllLayers() {
      const map = mapRef.current;
      for (const l of planeLayers.current.values()) map.removeLayer(l);
      for (const l of obstacleLayers.current.values()) map.removeLayer(l);
      for (const l of markerLayers.current.values()) map.removeLayer(l);
      for (const l of cableLayers.current.values()) map.removeLayer(l);
      planeLayers.current.clear(); obstacleLayers.current.clear(); markerLayers.current.clear(); cableLayers.current.clear();
    }
    // Shared by the first draw and by undo/redo: a stored snapshot becomes map layers.
    function loadSnapshot(snap) {
      const L = Lref.current, map = mapRef.current;
      clearAllLayers();
      (snap?.planes || []).forEach((pl) => {
        if (!Array.isArray(pl.polygon) || pl.polygon.length < 3) return;
        // a roof drawn before the pitch was marked as an estimate or measured counts as one the installer entered
        attachPlane(L.polygon(pl.polygon).addTo(map), pl.id || uid(), {
          tilt: pl.tiltDeg ?? 35, az: pl.azimuthDeg ?? 0, roofType: pl.roofType, heightM: pl.heightM ?? 0, tiltSource: pl.tiltSource || "typed",
          group: pl.group, shape: pl.shape, ridge: pl.ridge, flip: pl.flip, skip: pl.skip, edgesMeasured: pl.edgesMeasured, orient: pl.orient, maxPanels: pl.maxPanels,
        });
      });
      (snap?.obstacles || []).forEach((ob) => {
        if (!Array.isArray(ob.polygon) || ob.polygon.length < 3) return;
        // no height recorded (drawn before heights existed): none, so its roof keeps the panels it had
        attachObstacle(L.polygon(ob.polygon).addTo(map), ob.id || uid(), ob.kind, ob.heightM ?? 0, ob.heightTyped === true);
      });
      (snap?.markers || []).forEach((mk) => {
        if (mk.lat == null || mk.lon == null || !MARKER_ABBR[mk.type]) return;
        placeMarker([mk.lat, mk.lon], mk.type, mk.id);
      });
      (Array.isArray(snap?.cables) ? snap.cables : []).forEach((c) => {
        if (!Array.isArray(c?.path) || c.path.length < 2 || !c.path.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite))) return;
        attachCable(L.polyline(c.path).addTo(map), typeof c.id === "string" && c.id ? c.id : uid(), c.kind, c.dropM);
      });
      if (selectedRef.current && !planeLayers.current.has(selectedRef.current) && !obstacleLayers.current.has(selectedRef.current) && !markerLayers.current.has(selectedRef.current) && !cableLayers.current.has(selectedRef.current)) setSelectedId(null);
      mirror();
      renderDimensionLabels();
    }

    function pushHistory(snap) {
      if (history.restoring) return;
      history.list = history.list.slice(0, history.index + 1);
      history.list.push(snap);
      while (history.list.length > 60) history.list.shift();
      history.index = history.list.length - 1;
      setCanUndo(history.index > 0);
      setCanRedo(false);
    }
    function restoreHistoryStep(i) {
      history.restoring = true;
      history.index = i;
      loadSnapshot(history.list[i]);
      onChangeRef.current?.({ ...history.list[i], layout: settingsRef.current, sides: sidesRef.current, ...statusRef.current, ...photoFields(photoRef.current), ...wiringFields(handRef.current) });
      history.restoring = false;
      setCanUndo(history.index > 0);
      setCanRedo(history.index < history.list.length - 1);
      scheduleLayout(0);
    }
    const undo = () => { if (history.index > 0) restoreHistoryStep(history.index - 1); };
    const redo = () => { if (history.index < history.list.length - 1) restoreHistoryStep(history.index + 1); };

    // Something changed on the roof: save it, remember it for undo, and
    // refit the panels. A moved outline drops the old panels at once (so a
    // stale layout never looks current) and refits after a short pause.
    function commit({ geometry }) {
      const snap = snapshotShapes();
      mirror();
      // the roof changed by hand: what the automatic design said is no longer about this roof
      setAutoNote(null);
      onChangeRef.current?.({ ...snap, layout: settingsRef.current, sides: sidesRef.current, ...statusRef.current, ...photoFields(photoRef.current), ...wiringFields(handRef.current) });
      renderDimensionLabels();
      pushHistory(snap);
      // the old panels, their shade and their strings go at once: a layout that no longer fits never looks current
      if (geometry) { panelGroupRef.current?.clearLayers(); shadeGroupRef.current?.clearLayers(); stringGroupRef.current?.clearLayers(); }
      scheduleLayout(geometry ? 350 : 0);
    }
    function scheduleLayout(ms) {
      clearTimeout(layoutTimer.current);
      layoutTimer.current = setTimeout(() => api.current.runLayout?.(), ms);
    }

    let stopReadout = () => {};
    function endTool() {
      stopReadout();
      if (toolRef.current === "find") clearBuildings();
      const map = mapRef.current;
      if (map) {
        // the drawing layer can be gone while the planner closes: ending a tool then is a no-op
        if (map.pm) {
          map.pm.disableDraw();
          if (map.pm.globalEditModeEnabled()) map.pm.disableGlobalEditMode();
        }
        map.getContainer().style.cursor = "";
      }
      pendingKind.current = null;
      measurePtsRef.current = [];
      if (measureLayerRef.current && map) { map.removeLayer(measureLayerRef.current); measureLayerRef.current = null; }
      toolRef.current = null;
      setTool(null);
      setMeasureResult(null);
      setWirePick([]);
    }
    function startTool(next) {
      endTool();
      const map = mapRef.current;
      if (!next || !map || !map.pm) return;
      if (next === "plane" || next === "obstacle" || next === "outline") {
        pendingKind.current = next;
        stopReadout = drawReadout(map, (m, a) => readoutText.current?.(m, a) || "");
        map.pm.enableDraw("Polygon", { pathOptions: next === "obstacle" ? OBSTACLE_STYLE : PLANE_ON, snappable: true, snapDistance: 8, allowSelfIntersection: false, templineStyle: { color: "#E89B2D" }, hintlineStyle: { color: "#E89B2D", dashArray: [5, 5] } });
      } else if (next === "cable") {
        pendingKind.current = "cable";
        stopReadout = drawReadout(map, (m) => readoutText.current?.(m, null) || "");
        const st = CABLE_STYLE[cableKindRef.current] || CABLE_STYLE.dc;
        map.pm.enableDraw("Line", { pathOptions: st, snappable: true, snapDistance: 8, templineStyle: { color: st.color }, hintlineStyle: { color: st.color, dashArray: [5, 5] } });
      } else if (next === "tree") {
        map.pm.enableDraw("Circle", { pathOptions: TREE_STYLE, snappable: true });
      } else if (next === "measure" || next === "marker" || next === "place" || next === "panels" || next === "wire" || next === "find") {
        map.getContainer().style.cursor = next === "measure" ? "crosshair" : next === "panels" || next === "wire" || next === "find" ? "pointer" : "copy";
      } else if (next === "edit") {
        map.pm.enableGlobalEditMode({ allowSelfIntersection: false, snappable: true });
      }
      toolRef.current = next;
      setTool(next);
    }

    function removeShape(id) {
      const map = mapRef.current;
      const l = planeLayers.current.get(id) || obstacleLayers.current.get(id) || markerLayers.current.get(id) || cableLayers.current.get(id);
      if (!l || !map) return;
      map.removeLayer(l);
      planeLayers.current.delete(id); obstacleLayers.current.delete(id); markerLayers.current.delete(id); cableLayers.current.delete(id);
      if (selectedRef.current === id) setSelectedId(null);
      commit({ geometry: true });
    }
    function focusShape(id) {
      const map = mapRef.current;
      const l = planeLayers.current.get(id) || obstacleLayers.current.get(id) || cableLayers.current.get(id);
      if (l && map) map.fitBounds(l.getBounds(), { padding: [70, 70], maxZoom: 20 });
      const m = markerLayers.current.get(id);
      if (m && map) map.panTo(m.getLatLng());
    }
    function recenter() {
      const map = mapRef.current, L = Lref.current;
      if (!map || !L) return;
      if (planeLayers.current.size) map.fitBounds(L.featureGroup([...planeLayers.current.values()]).getBounds(), { padding: [70, 70], maxZoom: 20 });
      else map.setView([lat, lon], 19);
    }
    // The sides split from one outline (the same group): a roof built at one pitch, of one material, at one height.
    function groupOf(id) {
      const l = planeLayers.current.get(id);
      if (!l) return [];
      if (!l._sdGroup) return [[id, l]];
      return [...planeLayers.current.entries()].filter(([, x]) => x._sdGroup === l._sdGroup);
    }
    function updatePlane(id, patch) {
      const l = planeLayers.current.get(id);
      if (!l) return;
      // the pitch, the material and the height are the whole roof's; the facing stays each side's own
      const all = groupOf(id).map(([, x]) => x);
      for (const x of all) {
        if (patch.tilt != null && Number.isFinite(patch.tilt)) { x._sdTilt = Math.round(clampNum(patch.tilt, 0, 60)); x._sdTiltSrc = patch.tiltSource === "measured" ? "measured" : "typed"; }
        if (patch.heightM != null && Number.isFinite(patch.heightM)) x._sdHeight = Math.round(clampNum(patch.heightM, 0, 30) * 10) / 10;
        if (patch.roofType) {
          x._sdRoofType = patch.roofType;
          // on a flat roof or the ground the pitch is the racks' angle: an estimated pitch follows to a usual one
          if (x._sdTiltSrc === "estimated" && RACK_ROOFS.includes(patch.roofType)) x._sdTilt = patch.roofType === "ground" ? 25 : 15;
        }
      }
      if (patch.az != null && Number.isFinite(patch.az)) { l._sdAzimuth = Math.round(clampNum(patch.az, -180, 180)); l._sdAzGuess = false; }
      // the panels' direction is the side's own
      if ("orient" in patch) l._sdOrient = ORIENTS.includes(patch.orient) ? patch.orient : null;
      // the limit the roof designed on its own set, taken off by hand
      if ("maxPanels" in patch) l._sdMax = Number.isInteger(patch.maxPanels) && patch.maxPanels >= 0 ? patch.maxPanels : null;
      mirror();
      // a slider sends many small moves: save and remember the last one
      clearTimeout(commitTimer.current);
      commitTimer.current = setTimeout(() => { commitTimer.current = null; commit({ geometry: false }); }, 280);
    }
    function updateObstacle(id, patch) {
      const l = obstacleLayers.current.get(id);
      if (!l) return;
      const p = typeof patch === "string" ? { kind: patch } : patch || {};
      if (p.kind && OBSTACLE_KINDS.includes(p.kind)) {
        l._sdObstacleKind = p.kind;
        // a new kind brings that kind's usual height, unless the height was set in the same breath
        if (p.heightM == null) { l._sdHeight = OBSTACLE_HEIGHT_DEFAULT[p.kind] ?? 0; l._sdHTyped = false; }
      }
      if (p.heightM != null && Number.isFinite(Number(p.heightM))) { l._sdHeight = Math.round(clampNum(p.heightM, 0, 30) * 10) / 10; l._sdHTyped = true; }
      l.setStyle(styleOf(l));
      mirror();
      commit({ geometry: true });
    }
    // One click sets a vent, a pipe, a chimney or a skylight down at its real size.
    function placePreset(latlng, kind) {
      const L = Lref.current, map = mapRef.current;
      const ring = presetRing(kind, [latlng.lat, latlng.lng]);
      if (!ring) return null;
      const id = uid();
      attachObstacle(L.polygon(ring).addTo(map), id, kind, OBSTACLE_HEIGHT_DEFAULT[kind]);
      return id;
    }
    function setDimensions(on) {
      showDimensionsRef.current = on;
      renderDimensionLabels();
    }

    // A roof's sides from the building's outline (lib/roofShapes.js): one group, one pitch, each side facing its own way.
    function addRoof(kind, ring, keep = {}) {
      const L = Lref.current, map = mapRef.current;
      const prev = [...planeLayers.current.values()].filter((x) => !RACK_ROOFS.includes(x._sdRoofType)).pop();
      const pitch = keep.tilt ?? prev?._sdTilt ?? 35;
      const res = roofFromOutline(kind, ring, { pitch, ridge: keep.ridge || "long", flip: !!keep.flip, rackTilt: 15 });
      if (res.error || !res.sides?.length) return { error: res.error || "outline" };
      const group = keep.group || uid();
      const ids = [];
      for (const s of res.sides) {
        const sid = uid();
        ids.push(sid);
        attachPlane(L.polygon(s.polygon).addTo(map), sid, {
          tilt: s.roofType === "flat" ? s.tiltDeg : pitch, az: s.azimuthDeg,
          roofType: s.roofType || keep.roofType || prev?._sdRoofType || "tile",
          heightM: keep.heightM ?? 0, tiltSource: keep.tiltSource || "estimated",
          group, shape: kind, ridge: keep.ridge === "short" ? "short" : null, flip: !!keep.flip,
        });
      }
      return { ids };
    }
    // The buildings OpenStreetMap has round the pin (app/api/building-outline), drawn to pick one; the one under the pin stands
    // out. Shown only while the find tool is on.
    function showBuildings(list) {
      const L = Lref.current, map = mapRef.current;
      if (!L || !map || toolRef.current !== "find" || !Array.isArray(list) || !list.length) return;
      clearBuildings();
      const group = L.layerGroup().addTo(map);
      osmGroupRef.current = group;
      for (const b of list) {
        const poly = L.polygon(b.ring, { ...(b.inside ? OSM_HOME : OSM_STYLE), pmIgnore: true, bubblingMouseEvents: false });
        poly.on("click", () => takeBuilding(b));
        poly.addTo(group);
      }
      map.attributionControl?.addAttribution(OSM_ATTR);
      const home = list.find((b) => b.inside) || list[0];
      map.fitBounds(L.polygon(home.ring).getBounds(), { padding: [110, 110], maxZoom: 20 });
    }
    function clearBuildings() {
      const map = mapRef.current;
      if (osmGroupRef.current && map) map.removeLayer(osmGroupRef.current);
      osmGroupRef.current = null;
      if (!guideRef.current) map?.attributionControl?.removeAttribution(OSM_ATTR);
    }
    function clearGuide() {
      const map = mapRef.current;
      if (guideRef.current && map) map.removeLayer(guideRef.current);
      guideRef.current = null;
      if (!osmGroupRef.current) map?.attributionControl?.removeAttribution(OSM_ATTR);
      setGuideOn(false);
    }
    // A building picked: split into its roof when its shape is plain (four or six square corners), else kept as a guide to
    // draw the sides over by hand. Its outline follows the walls and may sit a little off the picture: said once.
    function takeBuilding(b) {
      const L = Lref.current, map = mapRef.current;
      endTool();
      clearGuide();
      const res = b.kind ? addRoof(b.kind, b.tidy, { ridge: b.ridge }) : { error: "shape" };
      if (!res.error) {
        selectedRef.current = res.ids[0];
        setSelectedId(res.ids[0]);
        setShapeKind(b.kind);
        setStep(1);
        restyle();
        commit({ geometry: true });
        setNotice("osmTaken");
        return;
      }
      guideRef.current = L.polygon(b.ring, { ...OSM_GUIDE, pmIgnore: true }).addTo(map);
      map.attributionControl?.addAttribution(OSM_ATTR);
      setGuideOn(true);
      setShapeKind("sides");
      startTool("plane");
      setNotice("osmByHand");
    }

    // No outline to take (the building map failed or has nothing at the pin): a ready gable roof, 12 by 9 m (a common
    // Moldovan house), set on the pin for the installer to move over the photo and reshape, instead of corner by corner.
    // Never over a roof already drawn.
    function readyRoof() {
      const L = Lref.current, map = mapRef.current;
      if (!L || !map || planeLayers.current.size) return false;
      endTool();
      clearGuide();
      const ring = unproject([[-6, -4.5], [6, -4.5], [6, 4.5], [-6, 4.5]], lat, lon);
      const res = addRoof("gable", ring, { ridge: "long" });
      if (res.error) return false;
      selectedRef.current = res.ids[0];
      setSelectedId(res.ids[0]);
      setShapeKind("gable");
      setStep(1);
      restyle();
      commit({ geometry: true });
      map.fitBounds(L.featureGroup([...planeLayers.current.values()]).getBounds(), { padding: [110, 110], maxZoom: 20 });
      return true;
    }

    // Turn a gable's or a hip's ridge to the other walls, or slope a shed roof the other way: the roof is split again from
    // its outline (the outer corners of its sides). Only for a roof with all its sides still there.
    const FULL = { gable: 2, hip: 4, shed: 1, flat: 1 };
    function canReshape(id) {
      const members = groupOf(id);
      const s = members[0]?.[1]?._sdShape;
      return !!s && FULL[s] === members.length;
    }
    function reshapeRoof(id, change) {
      if (!canReshape(id)) return;
      const members = groupOf(id);
      const l0 = members[0][1];
      const pts = members.flatMap(([, x]) => ringToLatLon(x));
      const [lat0, lon0] = pts[0];
      const outline = unproject(hullXY(project(pts, lat0, lon0)), lat0, lon0);
      const kind = ["gable", "hip", "shed", "flat"].includes(change.kind) ? change.kind : l0._sdShape;
      const keep = {
        group: l0._sdGroup, tilt: l0._sdTilt, roofType: l0._sdRoofType, heightM: l0._sdHeight, tiltSource: l0._sdTiltSrc,
        ridge: change.ridge ?? (l0._sdRidge || "long"), flip: change.flip ?? l0._sdFlip,
      };
      // off a flat roof: a pitched roof of the usual pitch and material, until they are set
      if (l0._sdShape === "flat" && kind !== "flat") Object.assign(keep, { tilt: 35, tiltSource: "estimated", roofType: RACK_ROOFS.includes(l0._sdRoofType) ? "tile" : l0._sdRoofType });
      if (kind === "flat" && l0._sdShape !== "flat") keep.tiltSource = "estimated";
      const map = mapRef.current;
      for (const [mid, x] of members) { map.removeLayer(x); planeLayers.current.delete(mid); }
      const res = addRoof(kind, outline, keep);
      if (res.error) { loadSnapshot(history.list[history.index]); setNotice("err_" + res.error); return; }
      selectedRef.current = res.ids[0];
      setSelectedId(res.ids[0]);
      restyle();
      commit({ geometry: true });
    }
    // Square one side's corners (the button on its card); Undo puts the drawn shape back.
    function squarePlane(id) {
      const l = planeLayers.current.get(id);
      if (!l) return;
      const sq = squareRing(ringToLatLon(l));
      if (!sq.changed) return;
      l.setLatLngs(sq.ring);
      l._sdEdges = [];
      commit({ geometry: true });
    }
    // What stands on a roof goes with it when the roof is moved, turned or resized.
    function standingOn(rings) {
      return [...obstacleLayers.current.values()].filter((o) => { const c = centroidOf(ringToLatLon(o)); return rings.some((r) => insideLL(c, r)); });
    }
    // A length measured on site, typed for one edge: the whole roof is stretched along that edge to match it.
    function setEdgeLength(id, i, lengthM) {
      const l = planeLayers.current.get(id);
      if (!l) return;
      const st = edgeStretch(ringToLatLon(l), i, lengthM, RACK_ROOFS.includes(l._sdRoofType) ? 0 : l._sdTilt, l._sdAzimuth);
      if (!st) { setNotice("err_stretch"); return; }
      const members = groupOf(id).map(([, x]) => x);
      const rings = members.map(ringToLatLon);
      for (const o of standingOn(rings)) o.setLatLngs(applyStretch(ringToLatLon(o), st));
      for (const x of members) {
        x.setLatLngs(applyStretch(ringToLatLon(x), st));
        if (x._sdSkip?.length) x._sdSkip = applyStretch(x._sdSkip, st);
      }
      const edges = (l._sdEdges || []).slice();
      edges[i] = true;
      l._sdEdges = Array.from({ length: ringToLatLon(l).length }, (_, k) => !!edges[k]);
      commit({ geometry: true });
    }
    // Move (metres east and north) or turn (degrees, counter-clockwise seen from above) the whole roof: its sides, what stands
    // on them, the panels taken out by hand. A turned side faces round by the same angle. The map moves at once; the save
    // waits for a pause, so a held arrow key is one step to undo.
    function shiftRoof(id, { dx = 0, dy = 0, deg = 0 }) {
      const members = groupOf(id).map(([, x]) => x);
      if (!members.length) return;
      const rings = members.map(ringToLatLon);
      const obs = standingOn(rings);
      const parts = [...rings, ...obs.map(ringToLatLon), ...members.map((x) => x._sdSkip || [])];
      const moved = deg ? turnRings(parts, deg) : moveRings(parts, dx, dy);
      members.forEach((x, k) => x.setLatLngs(moved[k]));
      obs.forEach((o, k) => o.setLatLngs(moved[members.length + k]));
      members.forEach((x, k) => { if (x._sdSkip?.length) x._sdSkip = moved[members.length + obs.length + k]; });
      if (deg) {
        const a = (deg * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a);
        for (const x of members) {
          const [ux, uy] = downOf(x._sdAzimuth);
          let az = Math.round(azimuthOfDown([ux * cs - uy * sn, ux * sn + uy * cs]));
          if (az <= -180) az += 360;
          x._sdAzimuth = az;
        }
      }
      panelGroupRef.current?.clearLayers(); shadeGroupRef.current?.clearLayers(); stringGroupRef.current?.clearLayers();
      mirror();
      renderDimensionLabels();
      clearTimeout(moveTimer.current);
      moveTimer.current = setTimeout(() => { moveTimer.current = null; commit({ geometry: true }); }, 300);
    }
    // The panel tool: a click on a panel takes it out (a point on the ground the fit skips, lib/roofLayout.js skipPanels);
    // a click on a dashed place puts that panel back.
    function tapPanel(latlng) {
      const p = [latlng.lat, latlng.lng];
      for (const f of fitsRef.current) {
        const l = planeLayers.current.get(f.id);
        if (!l) continue;
        const back = (f.skipped || []).find((r) => insideLL(p, r));
        if (back) { l._sdSkip = (l._sdSkip || []).filter((q) => !insideLL(q, back)); commit({ geometry: false }); return; }
        const hit = (f.panels || []).find((r) => insideLL(p, r));
        if (hit) { l._sdSkip = [...(l._sdSkip || []), centroidOf(hit)].slice(0, 400); commit({ geometry: false }); return; }
      }
    }
    // The wiring tool: a click on a placed panel picks it, a second click lets it go; the side panel moves the picked ones.
    function pickPanel(latlng) {
      const p = [latlng.lat, latlng.lng];
      for (const f of fitsRef.current) {
        const i = (f.panels || []).findIndex((r) => insideLL(p, r));
        if (i < 0) continue;
        const k = `${f.id}:${i}`;
        setWirePick((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]));
        return;
      }
    }
    // Take out many at once (the shaded ones): [{id, at:[lat, lon]}].
    function skipPoints(list) {
      let any = false;
      for (const { id, at } of Array.isArray(list) ? list : []) {
        const l = planeLayers.current.get(id);
        if (!l || !Array.isArray(at)) continue;
        l._sdSkip = [...(l._sdSkip || []), at].slice(0, 400);
        any = true;
      }
      if (any) commit({ geometry: false });
    }
    function putBack(id) {
      const l = planeLayers.current.get(id);
      if (!l || !l._sdSkip?.length) return;
      l._sdSkip = [];
      commit({ geometry: false });
    }
    function updateCable(id, patch) {
      const l = cableLayers.current.get(id);
      if (!l) return;
      if (patch.kind) l._sdCable = patch.kind === "ac" ? "ac" : "dc";
      if (patch.dropM != null && Number.isFinite(Number(patch.dropM))) l._sdDrop = Math.round(clampNum(patch.dropM, 0, 50) * 10) / 10;
      l.setStyle(styleOf(l));
      mirror();
      clearTimeout(commitTimer.current);
      commitTimer.current = setTimeout(() => { commitTimer.current = null; commit({ geometry: false }); }, 280);
    }
    // every side's limit at once, as the roof designed on its own chose them (none: all that fit); remembered for undo, saved
    // by the caller with the settings it changes
    function setSideCaps(caps) {
      for (const [id, l] of planeLayers.current) {
        const n = caps && Object.prototype.hasOwnProperty.call(caps, id) ? caps[id] : null;
        l._sdMax = Number.isInteger(n) && n >= 0 ? n : null;
      }
      mirror();
      pushHistory(snapshotShapes());
    }
    api.current = {
      ...api.current, commitNow: () => commit({ geometry: false }), setSideCaps, undo, redo, startTool, endTool, removeShape, focusShape, recenter, updatePlane, updateObstacle, restyle, setDimensions, snapshotShapes, scheduleLayout,
      canReshape, reshapeRoof, squarePlane, setEdgeLength, shiftRoof, tapPanel, skipPoints, putBack, updateCable, showBuildings, clearGuide, readyRoof,
    };

    async function init() {
      // leaflet-geoman's bundle expects a global `L` (it was built to run after
      // Leaflet's own <script> tag), so Leaflet is imported and published to
      // window.L first, then geoman.
      const { default: L } = await import("leaflet");
      if (cancelled || !mapEl.current) return;
      window.L = L;
      await import("@geoman-io/leaflet-geoman-free");
      await import("@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css");
      if (cancelled || !mapEl.current) return;
      Lref.current = L;

      const map = L.map(mapEl.current, { zoomControl: false, maxZoom: 21 }).setView([lat, lon], 19);
      mapRef.current = map;
      L.control.zoom({ position: "bottomright" }).addTo(map);
      // leaflet-geoman attaches map.pm when the map is made; if it missed this map, attach it now
      if (!map.pm && L.PM?.Map) map.pm = new L.PM.Map(map);
      drawLang(map, lang);

      const googleKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
      const googleLayer = googleKey ? await loadGoogleSatelliteLayer(L, googleKey) : null;
      if (googleLayer) googleLayer.addTo(map);
      else {
        // Esri has real imagery to z18 everywhere in Moldova and Romania, and
        // to z19 or z20 over some towns. But each level can be a different
        // photograph: over Chișinău z19 is a 2018 photo stated to ±10 m and
        // z18 a 2025 one to ±5 m, a few metres apart, so a roof drawn on one
        // landed beside the house on the other and zooming in or out moved the
        // picture under the drawing. So every zoom a roof is drawn at (18 and
        // in) shows ONE photograph: the level lib/satZoom.js imageryLevel()
        // picks (the deeper level only when it is the same photo as z18's or
        // newer), which the offer stores too (lib/proposalSnapshot.js), so the
        // client sees the roof on the photograph it was drawn on.
        // The base layer stops at z18 (no grey "no data" filler: the last real
        // tile is upscaled), so where z18 is the level it is already one
        // photograph at every working zoom. Where a deeper level is picked, a
        // second layer pinned to it covers zooms 18 to 21, drawn from the deep
        // tiles even at zoom 18; further out, where the house is a few pixels,
        // the ordinary overview shows. Both sit at zIndex 0, under the street
        // names (lib/mapLabels.js, the default 1) that are added first.
        const esri = L.tileLayer(SAT_ESRI, { maxZoom: 21, maxNativeZoom: 18, zIndex: 0, attribution: "Tiles &copy; Esri" }).addTo(map);
        // The level is remembered per place, and its tiles kept for the offline
        // worker: on a roof with no signal the check cannot run, and falling
        // back to z18 would bring back the other photograph.
        const levelKey = `vm-sat-level:${lat.toFixed(4)},${lon.toFixed(4)}`;
        let known = 18;
        try { known = Number(localStorage.getItem(levelKey)) || 18; } catch { /* private mode */ }
        (navigator.onLine === false ? Promise.resolve(known) : imageryLevel(lat, lon)).catch(() => 18).then((z) => {
          try { localStorage.setItem(levelKey, String(z)); } catch { /* private mode */ }
          if (cancelled || z <= 18 || !map.hasLayer(esri)) return;
          L.tileLayer(SAT_ESRI, { minZoom: 18, maxZoom: 21, minNativeZoom: z, maxNativeZoom: z, zIndex: 0, attribution: "Tiles &copy; Esri" }).addTo(map);
          postTiles(tilesAround({ lat, lon }, 150, [z], [SAT_ESRI], 200));
        });
      }
      if (cancelled || !mapEl.current) return;
      namesLayer.current = labelLayer(L);
      { const on = namesPref(); setShowNames(on); if (on) namesLayer.current.addTo(map); }
      // the imagery and names around the house, kept for a roof with no signal
      postTiles(tilesAround({ lat, lon }, 250, [17, 18, 19], [SAT_ESRI, ...LABEL_TILES], 400));
      L.marker([lat, lon], {
        icon: L.divIcon({ className: "sd-pin-wrap", html: PIN_SVG, iconSize: [32, 40], iconAnchor: [16, 39] }),
        interactive: false, keyboard: false, pmIgnore: true, zIndexOffset: -100,
      }).addTo(map);

      loadSnapshot(siteDesign);
      history.list = [snapshotShapes()];
      history.index = 0;
      setCanUndo(false); setCanRedo(false);
      if (planeLayers.current.size) map.fitBounds(L.featureGroup([...planeLayers.current.values()]).getBounds(), { padding: [70, 70], maxZoom: 20 });

      map.on("pm:create", (e) => {
        let id = uid();
        let squared = null;
        if (e.shape === "Polygon") {
          const kind = pendingKind.current || "plane";
          if (kind === "outline") {
            // the building's outline becomes the roof's sides; the outline itself is not kept
            const ring = ringToLatLon(e.layer);
            map.removeLayer(e.layer);
            endTool();
            const res = addRoof(shapeRef.current, ring);
            if (res.error) { setNotice("err_" + res.error); return; }
            id = res.ids[0];
          } else if (kind === "plane") {
            const ring = ringToLatLon(e.layer);
            const prev = [...planeLayers.current.values()].pop();
            const az = facingFromShape(ring);
            attachPlane(e.layer, id, { tilt: prev?._sdTilt ?? 35, az: az ?? 0, roofType: prev?._sdRoofType || "tile", guessed: az != null });
            // corners drawn nearly square are made square; the shape as drawn is kept first, so Undo puts it back
            const sq = squareRing(ring);
            if (sq.changed) squared = sq.ring;
          } else {
            attachObstacle(e.layer, id, "chimney");
          }
        } else if (e.shape === "Circle") {
          const ring = circleToRing(e.layer.getLatLng(), e.layer.getRadius(), 24);
          map.removeLayer(e.layer);
          attachObstacle(L.polygon(ring).addTo(map), id, "tree");
        } else if (e.shape === "Line") {
          const path = pathOf(e.layer);
          if (path.length < 2 || routeLengthM(path) < 0.2) { map.removeLayer(e.layer); endTool(); return; }
          attachCable(e.layer, id, cableKindRef.current, 0);
        } else {
          return;
        }
        endTool();
        selectedRef.current = id;
        setSelectedId(id);
        setStep(stepOf(id));
        restyle();
        commit({ geometry: true });
        if (squared) {
          const l = planeLayers.current.get(id);
          l.setLatLngs(squared);
          if (l._sdAzGuess) { const az2 = facingFromShape(squared); if (az2 != null) l._sdAzimuth = az2; }
          commit({ geometry: true });
          setNotice("squared");
        }
      });
      map.on("click", (e) => {
        const t = toolRef.current;
        if (t === "panels") { tapPanel(e.latlng); return; }
        if (t === "wire") { pickPanel(e.latlng); return; }
        if (t === "place") {
          const id = placePreset(e.latlng, placeKindRef.current);
          if (!id) return;
          // stay in the tool: a roof usually has several vents; Esc or Done ends it
          selectedRef.current = id;
          setSelectedId(id);
          restyle();
          commit({ geometry: true });
          return;
        }
        if (t === "marker") {
          const id = uid();
          placeMarker(e.latlng, markerTypeRef.current, id);
          endTool();
          selectedRef.current = id;
          setSelectedId(id);
          setStep(2);
          restyle();
          commit({ geometry: false });
          return;
        }
        if (t === "measure") {
          measurePtsRef.current.push(e.latlng);
          if (measureLayerRef.current) { map.removeLayer(measureLayerRef.current); measureLayerRef.current = null; }
          if (measurePtsRef.current.length === 1) {
            setMeasureResult(null);
            measureLayerRef.current = L.circleMarker(e.latlng, { radius: 5, color: "#fff", weight: 2, fillColor: "#E89B2D", fillOpacity: 1, pmIgnore: true, interactive: false }).addTo(map);
          } else {
            const [p1, p2] = measurePtsRef.current;
            measureLayerRef.current = L.polyline([p1, p2], { color: "#E89B2D", weight: 3, dashArray: "6 6", pmIgnore: true, interactive: false }).addTo(map);
            setMeasureResult(map.distance(p1, p2));
            measurePtsRef.current = [];
          }
          return;
        }
        if (!t) setSelectedId(null);
      });
      map.on("zoomend", renderDimensionLabels);

      setReady(true);
      if (planeLayers.current.size) scheduleLayout(50);
    }

    init().catch((e) => {
      if (cancelled) return;
      console.error("SiteDesigner failed to load:", e?.message || e);
      setLoadError(true);
    });

    return () => {
      cancelled = true;
      clearTimeout(layoutTimer.current);
      clearTimeout(shadeTimer.current);
      // closed within a moment of a change: save it now rather than drop it
      if (commitTimer.current || moveTimer.current) {
        clearTimeout(commitTimer.current); clearTimeout(moveTimer.current); commitTimer.current = null; moveTimer.current = null;
        try { api.current.commitNow?.(); } catch { /* the map is already gone */ }
      }
      mapRef.current?.remove();
      mapRef.current = null;
      planeLayers.current.clear();
      obstacleLayers.current.clear();
      markerLayers.current.clear();
      cableLayers.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // a fresh map each time the designer opens, at the address the quote has now

  // The map fills whatever space it is given: keep Leaflet's size in step
  // (a phone turning, the side panel wrapping under the map).
  useEffect(() => {
    if (!mapEl.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => mapRef.current?.invalidateSize());
    ro.observe(mapEl.current);
    return () => ro.disconnect();
  }, []);

  // Selection: highlight on the map, bring the card into view.
  useEffect(() => {
    selectedRef.current = selectedId;
    api.current.restyle?.();
    // on a phone the cards sit under the map: scrolling to one would push the map off screen
    if (selectedId && !window.matchMedia("(max-width: 860px)").matches) document.getElementById("sd-item-" + selectedId)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  // Fits the chosen module into every drawn side, skipping every obstacle,
  // and draws rails and panels on the map.
  function runLayout() {
    const L = Lref.current, map = mapRef.current;
    if (!L || !map) return;
    if (!panelGroupRef.current) panelGroupRef.current = L.layerGroup().addTo(map);
    panelGroupRef.current.clearLayers();
    clearTimeout(shadeTimer.current);
    if (planeLayers.current.size === 0) { fitsRef.current = []; setLayout(null); setShade(null); setWiring(null); return; }
    const s = settingsRef.current;
    const panel = findPanel(s.panelId) || recommendPanel();
    const { w, h } = panel.dimensionsMm || { w: 1909, h: 1134 };
    ensurePanelPattern(map);

    let totalCount = 0, roofAreaM2 = 0, fitCount = 0, skippedCount = 0;
    const perPlane = [];
    // the one fit the quote and the offer use too (lib/roofLayout.js fitSidesFor): on the real slope, obstacles kept
    // clear with their shadows, a higher roof level shading the lower one, the panels taken out by hand left out
    const snap = api.current.snapshotShapes();
    const fits = fitSidesFor({ ...snap, layout: s }, { w, h });
    const placedFits = limitPanels(fits, s.fillCount);
    fitsRef.current = placedFits;
    // only as many as chosen, the sides facing nearest south first; the rest stay as faint outlines
    for (const { id, polygon, panels, count, rows, spare, skipped = [] } of placedFits) {
      const layer = planeLayers.current.get(id);
      totalCount += count;
      fitCount += count + spare.length;
      const areaM2 = slopeAreaM2(polygon, RACK_ROOFS.includes(layer._sdRoofType) ? 0 : layer._sdTilt ?? 35);
      roofAreaM2 += areaM2;
      const [clat, clon] = centroidOf(polygon);
      perPlane.push({ id, tiltDeg: layer._sdTilt ?? 35, azimuthDeg: layer._sdAzimuth ?? 0, roofType: layer._sdRoofType || "tile", tiltSource: layer._sdTiltSrc || "estimated", lat: clat, lon: clon, count, areaM2 });
      // rails first, panels on top: the same rows lib/mountingEstimate.js counts
      rows.forEach((r) => {
        L.polyline(r.rail1, { color: "#5B6B7A", weight: 3, opacity: 0.85, interactive: false, pmIgnore: true }).addTo(panelGroupRef.current);
        L.polyline(r.rail2, { color: "#5B6B7A", weight: 3, opacity: 0.85, interactive: false, pmIgnore: true }).addTo(panelGroupRef.current);
      });
      // the panels of a side as one shape each way (placed, and the places left free): one map element, not hundreds
      if (panels.length) L.polygon(panels.map((c) => [c]), { color: "#B9C4CE", weight: 1, fillColor: "url(#sdPanelCells)", fillOpacity: 1, interactive: false, pmIgnore: true }).addTo(panelGroupRef.current);
      if (spare.length) L.polygon(spare.map((c) => [c]), { color: "#DDE3E8", weight: 1, opacity: 0.6, dashArray: "3 3", fill: false, interactive: false, pmIgnore: true }).addTo(panelGroupRef.current);
      // the places of the panels taken out by hand: dashed amber, a click with the panel tool puts one back
      if (skipped.length) L.polygon(skipped.map((c) => [c]), { color: "#E89B2D", weight: 1.5, dashArray: "4 3", fillColor: "#E89B2D", fillOpacity: 0.1, interactive: false, pmIgnore: true }).addTo(panelGroupRef.current);
      skippedCount += skipped.length;
    }
    const kw = Math.round(((totalCount * panel.watt) / 1000) * 10) / 10;
    setLayout({
      totalCount, kw, perPlane, panelId: panel.id, panelBrand: panel.brand, panelModel: panel.model, panelWatt: panel.watt,
      panelAreaM2: (totalCount * w * h) / 1e6, roofAreaM2, fitCount, skippedCount,
    });
    // The strings for the quote's inverter, on the panels just placed (lib/roofWiring.js: the ones set by hand while they
    // still fit, else the automatic plan); quick, so at once.
    const g = gearRef.current;
    // (the panel and inverter they are planned on go with them, for planning again at once after a move by hand)
    const wireGear = { panel: g.regPanel ? { ...g.regPanel, dimensionsMm: panel.dimensionsMm } : panel, inverter: g.inverter, inverters: g.count || 1, market: marketRef.current };
    let wire = null;
    try {
      wire = totalCount > 0 ? stringsFor(placedFits, handRef.current, wireGear) : null;
    } catch { wire = null; }
    // strings set by hand that no longer fit the panels: said once, and the roof is saved without them
    if (wire?.dropped) { handRef.current = null; setNotice("wiringReset"); saveDesign(); }
    setWiring(wire ? { ...wire, fits: placedFits, gear: wireGear } : null);
    // The year's shade (lib/roofShade.js) takes a moment on a big roof: worked out just after the panels are drawn.
    if (totalCount > 0) {
      shadeTimer.current = setTimeout(() => {
        try {
          const sh = roofShade(snap, placedFits);
          if (aliveRef.current) setShade({ ...sh, fits: placedFits });
        } catch { if (aliveRef.current) setShade(null); }
      }, 40);
    } else setShade(null);
  }
  api.current.runLayout = runLayout;

  // The roof as it is now, saved (the strings set by hand with it).
  function saveDesign() {
    if (!api.current.snapshotShapes) return;
    onChangeRef.current?.({ ...api.current.snapshotShapes(), layout: settingsRef.current, sides: sidesRef.current, ...statusRef.current, ...photoFields(photoRef.current), ...wiringFields(handRef.current) });
  }
  // Strings changed by hand: checked again at once against the inverter's limits, and saved.
  function restring(next) {
    handRef.current = next;
    if (wiring?.fits && wiring.gear) {
      let nw = null;
      try { nw = stringsFor(wiring.fits, next, wiring.gear); } catch { nw = null; }
      if (nw) setWiring({ ...nw, fits: wiring.fits, gear: wiring.gear });
    }
    saveDesign();
  }
  const wireLabels = wiring?.mppts && wiring.gear ? trackersFor(wiring.gear.panel, wiring.gear.inverter, wiring.gear.inverters).map((x) => x.label) : [];
  // the strings shown now, in the shape they are saved in (handRef is only read here from a click)
  const wireBase = () => (wiring?.hand && handRef.current ? handRef.current : savedWiring(wiring, wiring?.fits));
  function moveWire(to) {
    if (!wirePick.length || !Array.isArray(wiring?.strings)) return;
    restring(movePanels(wireBase(), wirePick, to, { labels: wireLabels }));
    setWirePick([]);
  }
  function setWireInput(no, mppt) {
    if (!Array.isArray(wiring?.strings)) return;
    restring(setStringInput(wireBase(), no, mppt));
  }
  function wireAuto() { setWirePick([]); restring(null); }

  // The roof designed on its own: every side packed its best way (lib/roofLayout.js pack "best"), both ways round; the quote's
  // panels, or as many as fit; and of those the most that can all be wired into strings on the quote's inverter, no string
  // across two facings, a side too small for a string left empty (lib/roofWiring.js autoRoofCount; the sides' limits are
  // site_design plane.maxPanels, lib/roofLayout.js capSide). The setback, the clearance round obstacles and the panels taken out by hand stay: they
  // are the installer's choices. Strings set by hand were made for the panels as they were, so the automatic ones return.
  function autoDesign() {
    if (!api.current.snapshotShapes || planeLayers.current.size === 0) { setNotice("autoNoRoof"); return; }
    const s = { ...settingsRef.current, pack: "best", orientation: "auto" };
    const pnl = findPanel(s.panelId) || recommendPanel();
    // planned on every place that fits: the limits an earlier automatic design set on the sides go first
    const snap = api.current.snapshotShapes();
    const free = { ...snap, planes: (snap.planes || []).map(({ maxPanels, ...pl }) => pl) };
    const fits = fitSidesFor({ ...free, layout: s }, pnl.dimensionsMm || { w: 1909, h: 1134 });
    const g = gearRef.current;
    const wireGear = { panel: g.regPanel ? { ...g.regPanel, dimensionsMm: pnl.dimensionsMm } : pnl, inverter: g.inverter, inverters: g.count || 1, market: marketRef.current };
    const want = quoteN || targetPanels || 0;
    const r = autoRoofCount(fits, want, wireGear);
    // how many panels each side holds, where the plan leaves a side empty or part full (none: every side all that fits)
    api.current.setSideCaps?.(r.caps);
    handRef.current = null;
    setPack("best");
    setOrientation("auto");
    if (r.count > 0 && r.count === targetPanels) setFill("target");
    else if (!want && r.count === r.capacity) setFill("roof");
    else { setFillOwn(r.count); setFill("own"); }
    setAutoNote(r);
    setCloseAsk(false);
    setNotice("");
    setStep(3);
    // saved and drawn with the new settings (a roof already set this way changes no setting: its strings still return)
    setTimeout(() => { if (aliveRef.current) { saveDesign(); api.current.scheduleLayout?.(0); } }, 0);
  }
  // opened to design the roof on its own: once, as soon as the roof is loaded
  const autoRan = useRef(false);
  useEffect(() => {
    if (!autoStart || !ready || autoRan.current) return;
    autoRan.current = true;
    autoDesign();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, ready]);

  // The quote's inverter changed (the roof was applied to the quote, say): the strings are planned again.
  const gearKey = `${gear.name}|${gear.count}|${gear.inverter?.id || ""}`;
  const lastGear = useRef(gearKey);
  useEffect(() => {
    if (!ready || gearKey === lastGear.current) return;
    lastGear.current = gearKey;
    api.current.scheduleLayout?.(0);
  }, [ready, gearKey]);

  // The shade map over the panels: the darker a panel, the more of its direct sun it loses over the year.
  useEffect(() => {
    const map = mapRef.current, L = Lref.current;
    if (!ready || !map || !L) return;
    if (!shadeGroupRef.current) shadeGroupRef.current = L.layerGroup().addTo(map);
    shadeGroupRef.current.clearLayers();
    if (!showShade || !shade?.fits) return;
    for (const f of shade.fits) {
      const s = shade.sides.find((x) => x.id === f.id);
      if (!s) continue;
      for (const [lo, hi, op] of SHADE_BANDS) {
        const rings = (f.panels || []).filter((_, i) => s.panels[i] >= lo && s.panels[i] < hi);
        if (rings.length) L.polygon(rings.map((r) => [r]), { stroke: false, fillColor: "#04100A", fillOpacity: op, interactive: false, pmIgnore: true }).addTo(shadeGroupRef.current);
      }
    }
  }, [ready, shade, showShade]);

  // The strings on the map while wiring: a line through each string's panels in its own colour, its number at its start.
  useEffect(() => {
    const map = mapRef.current, L = Lref.current;
    if (!ready || !map || !L) return;
    if (!stringGroupRef.current) stringGroupRef.current = L.layerGroup().addTo(map);
    stringGroupRef.current.clearLayers();
    if (step !== 4 || !wiring?.fits) return;
    const bySide = new Map(wiring.fits.map((f) => [f.id, f]));
    // the panels picked with the wiring tool: amber, under the string lines
    if (tool === "wire") {
      for (const k of wirePick) {
        const m = /^(.+):(\d+)$/.exec(k);
        const ring = m ? bySide.get(m[1])?.panels?.[Number(m[2])] : null;
        if (ring) L.polygon(ring, { color: "#E89B2D", weight: 3, fillColor: "#E89B2D", fillOpacity: 0.4, interactive: false, pmIgnore: true }).addTo(stringGroupRef.current);
      }
    }
    if (!(showStrings || tool === "wire") || !wiring.strings?.length) return;
    for (const st of wiring.strings) {
      const color = STRING_COLORS[(st.no - 1) % STRING_COLORS.length];
      const pts = st.panels.map(({ side, i }) => bySide.get(side)?.panels?.[i]).filter(Boolean).map(centroidOf);
      if (!pts.length) continue;
      L.polyline(pts, { color: "#fff", weight: 6, opacity: 0.85, interactive: false, pmIgnore: true }).addTo(stringGroupRef.current);
      L.polyline(pts, { color, weight: 3, opacity: 1, interactive: false, pmIgnore: true }).addTo(stringGroupRef.current);
      L.marker(pts[0], {
        icon: L.divIcon({ className: "sd-str-icon", html: `<span class="sd-str" style="--c:${color}">S${st.no}</span>`, iconSize: [34, 20], iconAnchor: [17, 10] }),
        interactive: false, keyboard: false, pmIgnore: true,
      }).addTo(stringGroupRef.current);
    }
  }, [ready, wiring, step, showStrings, tool, wirePick]);

  // A changed panel or spacing refits at once and is saved with the roof,
  // so the quote and the proposal fit panels the same way.
  const settingsJson = JSON.stringify(settings);
  const lastSettings = useRef(settingsJson);
  useEffect(() => {
    if (!ready || settingsJson === lastSettings.current) return;
    lastSettings.current = settingsJson;
    onChangeRef.current?.({ ...api.current.snapshotShapes(), layout: settingsRef.current, sides: sidesRef.current, ...statusRef.current, ...photoFields(photoRef.current), ...wiringFields(handRef.current) });
    api.current.scheduleLayout?.(200);
  }, [ready, settingsJson]);

  // Keyboard: Esc ends the tool (or closes), Ctrl+Z / Ctrl+Shift+Z undo and
  // redo, Delete removes what is selected. Never while typing in a field.
  useEffect(() => {
    function onKey(e) {
      const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || "");
      if (e.key === "Escape") {
        e.preventDefault();
        // in a field, Esc leaves the field; it never throws the whole designer away
        if (typing) e.target.blur();
        else if (toolRef.current) api.current.endTool?.();
        else requestCloseRef.current?.();
        return;
      }
      if (typing) return;
      const k = e.key.toLowerCase();
      // while an outline is being drawn, Ctrl+Z takes back its last corner, not the shape before it
      const draw = mapRef.current?.pm?.Draw?.Polygon;
      if ((e.ctrlKey || e.metaKey) && k === "z" && !e.shiftKey && toolRef.current && draw?._enabled && draw._layer?.getLatLngs?.().length) {
        e.preventDefault(); draw._removeLastVertex?.(); return;
      }
      // 1, 2, 3... pick the tools in the toolbar's order, the same in every language
      if (!e.ctrlKey && !e.metaKey && !e.altKey && /^[1-9]$/.test(e.key)) {
        const b = document.querySelectorAll(".sd-tools .sd-tool")[Number(e.key) - 1];
        if (b) { e.preventDefault(); b.click(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && k === "z") { e.preventDefault(); if (e.shiftKey) api.current.redo?.(); else api.current.undo?.(); }
      else if ((e.ctrlKey || e.metaKey) && k === "y") { e.preventDefault(); api.current.redo?.(); }
      else if ((e.key === "Delete" || e.key === "Backspace") && selectedRef.current && !toolRef.current) { e.preventDefault(); api.current.removeShape?.(selectedRef.current); }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // With a roof side selected and no tool on, the arrow keys move its roof (10 cm, 1 m with Shift) and [ ] turn it (1°,
  // 5° with Shift). Caught before the map, which would otherwise pan with the same keys.
  useEffect(() => {
    function onMoveKey(e) {
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName || "") || e.ctrlKey || e.metaKey || e.altKey) return;
      // in the side panel the arrows keep scrolling it
      if (e.target?.closest?.(".sd-side")) return;
      const id = selectedRef.current;
      if (!id || toolRef.current || !planeLayersHas(id)) return;
      const d = e.shiftKey ? 1 : 0.1, a = e.shiftKey ? 5 : 1;
      const k = e.key;
      const move = k === "ArrowUp" ? { dy: d } : k === "ArrowDown" ? { dy: -d } : k === "ArrowLeft" ? { dx: -d } : k === "ArrowRight" ? { dx: d }
        : k === "[" || k === "{" ? { deg: a } : k === "]" || k === "}" ? { deg: -a } : null;
      if (!move) return;
      e.preventDefault();
      e.stopPropagation();
      api.current.shiftRoof?.(id, move);
    }
    const planeLayersHas = (id) => planeLayers.current.has(id);
    window.addEventListener("keydown", onMoveKey, true);
    return () => window.removeEventListener("keydown", onMoveKey, true);
  }, []);

  // The page behind stays put while the designer is open.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    shellRef.current?.focus();
    return () => { document.body.style.overflow = prev; };
  }, []);

  /* ------------------------------------------------------------ numbers --- */
  // Real payback/CO2 for the layout's own kWp: the same engine call the
  // quote uses, with only kw swapped, so the two can never disagree.
  // the sky is asked once per place (to a metre or so the light is the same), the first side with panels giving the place
  const skyKeyNow = useMemo(() => {
    const pl = (layout?.perPlane || []).find((x) => x.count > 0 && Number.isFinite(Number(x.lat)) && Number.isFinite(Number(x.lon)));
    return pl ? `${Number(pl.lat).toFixed(3)},${Number(pl.lon).toFixed(3)}` : "";
  }, [layout]);
  useEffect(() => {
    if (!skyKeyNow) return;
    let off = false;
    const [la, lo] = skyKeyNow.split(",").map(Number);
    const hit = SKY_MEMO.get(skyKeyNow);
    const done = (r) => { if (!off && aliveRef.current) setSky(r ? { key: skyKeyNow, ...r } : { key: skyKeyNow, failed: true }); };
    if (hit) { Promise.resolve(hit).then(done); return () => { off = true; }; }
    fetchSky(la, lo).then((r) => { if (r) SKY_MEMO.set(skyKeyNow, r); done(r); });
    return () => { off = true; };
  }, [skyKeyNow, skyTry]);
  const skyNow = sky && sky.key === skyKeyNow ? sky : null;
  const skyState = !skyKeyNow ? "none" : !skyNow ? "loading" : skyNow.failed ? "failed" : "ok";
  const skySteps = useMemo(() => (skyKeyNow ? stepsAt(...skyKeyNow.split(",").map(Number)) : null), [skyKeyNow]);
  // each side's yield (PVGIS, for its pitch and facing) with the shade of what is drawn taken off, month by month: the
  // side's share of direct sun blocked × the direct share of the light on it (lib/skyShare.js)
  const perYield = useMemo(() => (layout?.perPlane || []).map((pl) => {
    const base = { ...pl, ...(yields[sideKey(pl)] || {}) };
    const sh = pl.count > 0 ? shade?.sides?.find((x) => x.id === pl.id) : null;
    const loss = sh && skyNow && !skyNow.failed && skySteps ? lossOf(sh.monthly, directShares(skyNow, pl, skySteps)) : null;
    if (!loss) return base;
    const w = withLoss(base, loss);
    return w ? { ...base, ...w, yieldRaw: base.yieldPerKwp, shadeLoss: loss } : { ...base, shadeLoss: loss };
  }), [layout, yields, shade, skyNow, skySteps]);
  // a side still being looked up is neither used nor counted as failed
  const liveBlend = useMemo(() => blendYields(perYield.filter((x) => !x.pending)), [perYield]);
  const sidesNow = useMemo(() => sideSummaries(perYield, layout?.panelWatt), [perYield, layout]);
  // what the shade takes off the whole roof's year, once counted (null: not counted)
  const shadeIn = useMemo(() => roofShadePct(sidesNow), [sidesNow]);
  // the shade is still being worked out, or taken off: the quote waits for it
  const shadeBusyNow = !!layout && layout.totalCount > 0 && (!shade || (shade.lossPct > 0 && skyState === "loading"));
  const retrySky = () => { setSky(null); setSkyTry((n) => n + 1); };
  useEffect(() => {
    const per = layout?.perPlane || [];
    const todo = per.filter((pl) => pl.count > 0 && !yieldCache.current.has(sideKey(pl)));
    if (!todo.length) return;
    const t = setTimeout(async () => {
      todo.forEach((pl) => yieldCache.current.set(sideKey(pl), { pending: true }));
      if (aliveRef.current) setYields(Object.fromEntries(yieldCache.current));
      for (const pl of todo) {
        const r = await fetchSideYield(pl);
        // a failed lookup is not remembered: the next refit tries again
        if (r.yieldPerKwp) yieldCache.current.set(sideKey(pl), r); else yieldCache.current.set(sideKey(pl), { failed: true });
      }
      if (aliveRef.current) setYields(Object.fromEntries(yieldCache.current));
    }, 700);
    return () => clearTimeout(t);
  }, [layout]);
  // the sides' own figures go to the quote with the roof (and to the offer from there)
  const sidesJson = JSON.stringify(sidesNow);
  const lastSides = useRef(JSON.stringify(Array.isArray(siteDesign?.sides) ? siteDesign.sides : []));
  useEffect(() => {
    if (!ready || !layout || sidesJson === lastSides.current) return;
    lastSides.current = sidesJson;
    sidesRef.current = sidesNow;
    onChangeRef.current?.({ ...api.current.snapshotShapes(), layout: settingsRef.current, sides: sidesNow, ...statusRef.current, ...photoFields(photoRef.current), ...wiringFields(handRef.current) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, sidesJson]);
  // the design status is saved with the roof as soon as it changes
  useEffect(() => {
    const next = { status: designStatus, verifiedAt: designStatus === "verified" ? verifiedAt : "", verifiedWhat: designStatus === "verified" ? verifiedWhat : null };
    if (JSON.stringify(next) === JSON.stringify(statusRef.current)) return;
    statusRef.current = next;
    if (ready) onChangeRef.current?.({ ...api.current.snapshotShapes(), layout: settingsRef.current, sides: sidesRef.current, ...next, ...photoFields(photoRef.current), ...wiringFields(handRef.current) });
  }, [ready, designStatus, verifiedAt, verifiedWhat]);

  /* ------------------------------------------------ the photo over the map --- */
  // The photo laid over the imagery and, while it is being placed, its handles: the middle one moves it, the
  // square on its right edge sizes and turns it. The map is updated at once while a handle is dragged; the
  // state (and the save) only when it is let go.
  const setPhotoPlace = (patch) => setPhoto((p) => (p?.place ? { ...p, place: cleanPlace({ ...p.place, ...patch }) } : p));
  useEffect(() => {
    const map = mapRef.current, L = Lref.current;
    if (!ready || !map || !L) return;
    const url = photo?.url, place = photo?.place;
    let layer = photoLayerRef.current;
    if (layer && (!place || layer._url !== url)) { map.removeLayer(layer); layer = photoLayerRef.current = null; }
    if (place && url) {
      if (!layer) {
        if (!photoClassRef.current) photoClassRef.current = makePhotoLayer(L);
        // the picture's own shape, once it has loaded, so the map and the offer draw it undistorted
        layer = new photoClassRef.current(url, place, (aspect) => setPhoto((p) => (p?.place && Math.abs(p.place.aspect - aspect) > 0.001 ? { ...p, place: cleanPlace({ ...p.place, aspect }) } : p)));
        layer.addTo(map);
        photoLayerRef.current = layer;
      } else layer.setPlace(place);
    }
    let h = photoHandlesRef.current;
    const showHandles = !!place && photoAdjust && !tool;
    if (h && !showHandles) { h.group.remove(); photoHandlesRef.current = h = null; }
    if (!showHandles) return;
    if (h) {
      h.frame.setLatLngs(photoCorners(place));
      h.link.setLatLngs([[place.lat, place.lon], handleLatLon(place)]);
      h.move.setLatLng([place.lat, place.lon]);
      h.size.setLatLng(handleLatLon(place));
      return;
    }
    const icon = (cls) => L.divIcon({ className: "sd-photo-h " + cls, iconSize: [28, 28], iconAnchor: [14, 14] });
    const mk = (ll, cls, title) => L.marker(ll, { draggable: true, pmIgnore: true, keyboard: false, title, icon: icon(cls), zIndexOffset: 800 });
    const frame = L.polygon(photoCorners(place), { color: "#fff", weight: 2, dashArray: "7 5", fill: false, interactive: false, pmIgnore: true });
    const link = L.polyline([[place.lat, place.lon], handleLatLon(place)], { color: "#E89B2D", weight: 2, dashArray: "3 5", interactive: false, pmIgnore: true });
    const move = mk([place.lat, place.lon], "move", tr("photoMove"));
    const size = mk(handleLatLon(place), "size", tr("photoSize"));
    const group = L.layerGroup([frame, link, move, size]).addTo(map);
    const live = { place, moved: false };
    const sync = (pl) => { live.place = pl; live.moved = true; photoLayerRef.current?.setPlace(pl); frame.setLatLngs(photoCorners(pl)); link.setLatLngs([[pl.lat, pl.lon], handleLatLon(pl)]); };
    move.on("drag", (e) => { const base = photoRef.current?.place; if (!base) return; const pl = placeAt(base, e.latlng.lat, e.latlng.lng); sync(pl); size.setLatLng(handleLatLon(pl)); });
    size.on("drag", (e) => { const base = photoRef.current?.place; if (!base) return; sync(placeFromHandle(base, e.latlng.lat, e.latlng.lng)); });
    const end = () => { if (!live.moved) return; live.moved = false; setPhoto((p) => (p?.place ? { ...p, place: live.place } : p)); };
    move.on("dragend", end);
    size.on("dragend", end);
    photoHandlesRef.current = { group, frame, link, move, size };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, photo, photoAdjust, tool]);
  // the photo and where it lies are saved with the roof as soon as they change
  const photoJson = JSON.stringify(photoFields(photo));
  const lastPhoto = useRef(photoJson);
  useEffect(() => {
    if (!ready || photoJson === lastPhoto.current) return;
    lastPhoto.current = photoJson;
    onChangeRef.current?.({ ...api.current.snapshotShapes(), layout: settingsRef.current, sides: sidesRef.current, ...statusRef.current, ...photoFields(photoRef.current), ...wiringFields(handRef.current) });
  }, [ready, photoJson]);
  // a first place for a photo: the middle of what the map shows now
  function viewPlace() {
    const map = mapRef.current;
    if (!map) return null;
    const c = map.getCenter();
    return startPlace({ lat: c.lat, lon: c.lng }, map.getSize().x * metersPerPixel(c.lat, map.getZoom()));
  }
  async function addPhoto(file) {
    if (!file || !projectId) return;
    setPhotoBusy(true); setPhotoFail(false);
    try {
      const url = await uploadRoofPhoto(projectId, file);
      setPhoto({ url, place: viewPlace() });
      setPhotoAdjust(true);
    } catch {
      setPhotoFail(true);
    } finally {
      setPhotoBusy(false);
    }
  }
  const layPhoto = () => {
    const place = viewPlace();
    if (place) { setPhoto((p) => (p ? { ...p, place } : p)); setPhotoAdjust(true); }
  };
  const quoteResult = useMemo(
    () => (layout && layout.totalCount > 0 && typeof onComputeQuote === "function"
      // the sun each side really gets, so a changed pitch or facing moves the payback too
      ? onComputeQuote(layout.kw, liveBlend.yieldOverride ? { yieldOverride: liveBlend.yieldOverride, ...(liveBlend.monthlyYieldShape ? { monthlyYieldShape: liveBlend.monthlyYieldShape } : {}) } : undefined)
      : null),
    [layout, onComputeQuote, liveBlend]);
  let bands = null, prodMonthly = null, consMonthly = null, co2Year = 0;
  if (quoteResult) {
    bands = { pess: quoteResult.p, expc: quoteResult.e, opti: quoteResult.o };
    const shape = liveBlend.monthlyYieldShape || (Array.isArray(projectInputs?.monthlyYieldShape) && projectInputs.monthlyYieldShape.length === 12
      ? projectInputs.monthlyYieldShape : SOLAR_SEASON);
    const shapeSum = shape.reduce((a, b) => a + (Number(b) || 0), 0) || 1;
    prodMonthly = shape.map((f) => (quoteResult.e.prod0 * (Number(f) || 0)) / shapeSum);
    const consEff = Math.max(0, Number(effectiveConsumption(projectInputs || {})) || 0);
    consMonthly = (projectInputs?.useMonthly && Array.isArray(projectInputs.consMonthly) && projectInputs.consMonthly.length === 12)
      ? projectInputs.consMonthly.map((v) => Number(v) || 0)
      : new Array(12).fill(consEff / 12);
    co2Year = quoteResult.e.prod0 * (CO2_FACTOR[projectInputs?.market] ?? CO2_FACTOR.MD);
  }
  const countFor = (id) => layout?.perPlane.find((p) => p.id === id)?.count ?? null;

  /* ------------------------------------------------------------- render --- */
  // The map's own toolbar: the drawing tools, then the two that work on
  // anything already drawn. Electrical points live in the Obstacles tab.
  const TOOLS = [
    { id: "plane", Icon: Pentagon, label: tr("t_plane") },
    { id: "obstacle", Icon: Box, label: tr("t_obstacle") },
    { id: "tree", Icon: TreeDeciduous, label: tr("t_tree") },
    "sep",
    { id: "measure", Icon: Ruler, label: tr("t_measure") },
    { id: "edit", Icon: Move, label: tr("t_edit") },
    { id: "panels", Icon: Grid2x2, label: tr("t_panels") },
    { id: "cable", Icon: Cable, label: tr("t_cable") },
  ];
  const TOOL_TAB = { plane: 1, outline: 1, find: 1, obstacle: 2, tree: 2, marker: 2, panels: 3, cable: 4, wire: 4 };
  const pick = (id) => {
    const next = tool === id ? null : id;
    setNotice("");
    if (next && TOOL_TAB[next]) setStep(TOOL_TAB[next]);
    api.current.startTool?.(next);
    // On a phone the tabs sit under the map: bring the map back into view to draw on.
    const r = stageRef.current?.getBoundingClientRect();
    if (next && r && (r.top < 0 || r.bottom > window.innerHeight + 1)) stageRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // Find the house: the buildings OpenStreetMap has round the pin, drawn on the map to click one (once per place)
  const hasPin = Number.isFinite(Number(lat)) && Number.isFinite(Number(lon)) && !(Number(lat) === 0 && Number(lon) === 0);
  // The designer starts by itself (Studio review, 2026-12-20): opened on a pinned address with nothing drawn, it looks for
  // the house straight away, once per opening; a failed or empty lookup sets the ready roof (readyRoof above).
  const autoFind = useRef(false);
  useEffect(() => {
    if (autoFind.current || !ready || !hasPin || shapes.planes.length > 0 || siteDesign?.planes?.length > 0) return;
    autoFind.current = true;
    findHouse();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, hasPin]);
  async function findHouse() {
    if (!ready || !hasPin || osm === "loading") return;
    if (tool === "find") { api.current.endTool?.(); setOsm(""); return; }
    setNotice("");
    const key = `${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;
    let list = OSM_MEMO.get(key);
    if (!list) {
      setOsm("loading");
      try {
        const r = await fetch(`/api/building-outline?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`, { cache: "no-store" });
        const j = r.ok ? await r.json() : null;
        list = Array.isArray(j?.buildings) ? j.buildings.filter((b) => Array.isArray(b?.ring) && b.ring.length >= 3) : null;
      } catch { list = null; }
      if (!list) { setOsm(api.current.readyRoof?.() ? "ready" : "failed"); return; }
      OSM_MEMO.set(key, list);
    }
    if (!list.length) { setOsm(api.current.readyRoof?.() ? "ready" : "none"); return; }
    setOsm("ok");
    setStep(1);
    api.current.startTool?.("find");
    api.current.showBuildings?.(list);
    const r = stageRef.current?.getBoundingClientRect();
    if (r && (r.top < 0 || r.bottom > window.innerHeight + 1)) stageRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  // the site check (lib/siteCheck.js) on what is drawn now, and the panels placed on each side
  const check = useMemo(() => {
    const counts = Object.fromEntries((layout?.perPlane || []).map((p) => [p.id, p.count]));
    return siteCheck({ planes: shapes.planes.map((p) => ({ ...p, edgesMeasured: p.edges })), obstacles: shapes.obstacles }, counts);
  }, [shapes, layout]);
  // the pitch from the phone's tilt sensor
  const [measuring, setMeasuring] = useState(null);
  const [pitchMsg, setPitchMsg] = useState("");
  const [placeKind, setPlaceKind] = useState("vent");
  async function measurePitch(id) {
    setPitchMsg(""); setMeasuring(id);
    const r = await measurePhoneTilt();
    setMeasuring(null);
    if (r.ok) api.current.updatePlane?.(id, { tilt: r.tiltDeg, tiltSource: "measured" });
    else setPitchMsg(tr(r.error === "denied" ? "pitchDenied" : "pitchNoSensor"));
  }
  const pickPlace = (kind) => {
    const same = tool === "place" && placeKind === kind;
    placeKindRef.current = kind; setPlaceKind(kind);
    api.current.startTool?.(same ? null : "place");
    const r = stageRef.current?.getBoundingClientRect();
    if (!same && r && (r.top < 0 || r.bottom > window.innerHeight + 1)) stageRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // what the sun gives this side, once looked up
  const sideYieldLine = (pl) => {
    const lp = layout?.perPlane.find((x) => x.id === pl.id);
    if (!lp || !(lp.count > 0)) return null;
    const y = yields[sideKey(lp)];
    const row = sidesNow.find((s) => s.id === pl.id);
    if (!y || y.pending) return <p className="sd-note">{tr("yieldLoading")}</p>;
    if (y.failed || !row?.yieldPerKwp) return <p className="sd-note">{tr("yieldNone")}</p>;
    return <p className="sd-note">{row.shadePct > 0
      ? tr("yieldSideShade", { y: nf(row.yieldPerKwp, 0), kwh: nf(row.kwh, 0), p: nf(row.shadePct, 1) })
      : tr("yieldSide", { y: nf(row.yieldPerKwp, 0), kwh: nf(row.kwh, 0) })}</p>;
  };
  const hasPlanes = shapes.planes.length > 0;
  const hasObstacles = shapes.obstacles.length > 0;
  const hasPoints = shapes.markers.length > 0;
  const fitsAny = !!layout && layout.totalCount > 0;
  const nStrings = wiring?.strings?.length || 0;
  // the offer's panels and the roof's: when they differ, closing asks first (the design checks would flag it otherwise)
  const offerN = quoteN || targetPanels;
  const onRoofN = layout?.totalCount || 0;
  const roofDiffers = fitsAny && offerN > 0 && onRoofN !== offerN;
  const roofFull = roofDiffers && onRoofN < offerN && (layout?.fitCount ?? 0) <= onRoofN;
  // the automatic design's note, while the roof is still as it left it (same count, packing and strings not set by hand)
  const autoNoteNow = autoNote && layout && layout.totalCount === autoNote.count && pack === "best" && orientation === "auto" && !wiring?.hand ? autoNote : null;
  // the sides the automatic design left empty: too small for a string, or no inverter input left for their facing (said only
  // when the roof holds fewer than wanted)
  const autoEmpty = { small: [], inputs: [] };
  if (autoNoteNow && Array.isArray(autoNoteNow.empty)) {
    const fewer = autoNoteNow.count < Math.min(autoNoteNow.wanted, autoNoteNow.capacity);
    for (const e of autoNoteNow.empty) {
      const item = tr("autoSide", { dir: compassLabel(e.azimuthDeg, lang).toLowerCase(), n: e.n });
      if (e.small && autoNoteNow.min) autoEmpty.small.push(item);
      else if (fewer) autoEmpty.inputs.push(item);
    }
  }
  function requestClose() {
    if (roofDiffers && !closeAsk && !applying) { setCloseAsk(true); return; }
    onClose?.();
  }
  requestCloseRef.current = requestClose;
  // the offer's count on the roof: following the quote where the designer fits its panel, else that count by hand
  function placeOffer() {
    setCloseAsk(false);
    if (targetPanels === offerN) setFill("target");
    else { setFillOwn(offerN); setFill("own"); }
  }
  // the quick start's steps done: a roof, every pitch set (not the estimate), anything on the roof, panels
  const pitchesSet = hasPlanes && shapes.planes.filter((p) => !RACK_ROOFS.includes(p.roofType)).every((p) => p.tiltSource !== "estimated");
  const quickDoneN = [hasPlanes, pitchesSet, hasObstacles || hasPoints, fitsAny].filter(Boolean).length;
  const tabDone = { 1: hasPlanes, 2: hasObstacles || hasPoints, 3: fitsAny, 4: nStrings > 0 };
  // the cable each route needs, two wires per string on the DC side (lib/roofStrings.js cableRuns, as the roof plan counts it)
  const runs = useMemo(() => cableRuns(shapes.cables, nStrings), [shapes.cables, nStrings]);
  // the year's shade: the panels that lose more than a fifth of their direct sun, ready to be taken out
  const shadedOut = useMemo(() => (shade?.fits ? shadedPanels(shade.fits, shade, SHADE_OUT_PCT) : []), [shade]);
  const shadeOf = (id) => shade?.sides?.find((x) => x.id === id) || null;
  const sideName = (id) => tr("plane", { n: shapes.planes.findIndex((p) => p.id === id) + 1 });
  const panel = findPanel(panelId);
  // what the quote asks for: its kW in panels of the chosen model, and the clear roof they need
  // (the panels' own area plus about a quarter for the gaps, the edges and the walkways)
  const panelM2 = panel?.dimensionsMm ? (panel.dimensionsMm.w / 1000) * (panel.dimensionsMm.h / 1000) : 2;
  const targetM2 = Math.round(targetPanels * panelM2 * 1.25);
  const placed = layout?.totalCount || 0;
  const meterPct = targetPanels ? Math.min(100, Math.round((placed / targetPanels) * 100)) : 0;
  const tabSub = {
    1: hasPlanes ? (shapes.planes.length === 1 ? tr("sub1_one") : tr("sub1", { n: shapes.planes.length })) : tr("sub1_none"),
    2: hasObstacles || hasPoints ? tr("sub2", { n: shapes.obstacles.length + shapes.markers.length }) : tr("sub2_none"),
    3: fitsAny ? `${placed} ${panelsNoun(placed, lang)}` : tr("sub3_none"),
    4: nStrings ? (nStrings === 1 ? tr("sub4_one") : tr("sub4", { n: nStrings })) : tr("sub4_none"),
  };

  // The roof plan for the crew (app/api/projects/[id]/roof-plan-pdf): the tab opens inside the click (popup blockers), the
  // roof is saved first, then the tab goes to the PDF.
  async function openPlan() {
    if (!projectId || planBusy) return;
    const tab = window.open("", "_blank");
    showPreparing(tab, { title: tr("planBusy"), lang });
    setPlanBusy(true);
    try {
      clearTimeout(commitTimer.current); clearTimeout(moveTimer.current);
      commitTimer.current = null; moveTimer.current = null;
      api.current.commitNow?.();
      await onFlush?.();
    } catch { /* the plan shows what is saved */ }
    setPlanBusy(false);
    const url = `/api/projects/${projectId}/roof-plan-pdf?lang=${encodeURIComponent(lang)}`;
    // a blocked tab: one more try from here, the editor itself stays where it is
    if (tab) { tab.opener = null; tab.location.href = url; } else window.open(url, "_blank", "noopener");
  }

  let hint = null;
  if (tool === "outline") hint = tr("h_outline");
  else if (tool === "find") hint = tr("h_find");
  else if (tool === "panels") hint = tr("h_panels");
  else if (tool === "wire") hint = wirePick.length ? tr("wirePicked", { n: wirePick.length }) : tr("h_wire");
  else if (tool === "cable") hint = tr("h_cable");
  else if (tool === "plane") hint = tr("h_plane");
  else if (tool === "obstacle") hint = tr("h_obstacle");
  else if (tool === "tree") hint = tr("h_tree");
  else if (tool === "measure") hint = tr("h_measure");
  else if (tool === "marker") hint = tr("h_marker");
  else if (tool === "place") hint = tr("h_place");
  else if (tool === "edit") hint = tr("h_edit");

  // One roof side: a summary row, and when it is the one being worked on,
  // its material, pitch and facing.
  const planeCard = (pl, i) => {
    const name = tr("plane", { n: i + 1 });
    const open = selectedId === pl.id || shapes.planes.length === 1;
    const dir = nearestDir(pl.az);
    const count = countFor(pl.id);
    // the roof this side belongs to, when it was split from a building's outline; its ridge turns only while all its sides are there
    const members = pl.group ? shapes.planes.filter((x) => x.group === pl.group) : [pl];
    const reshapable = !!pl.shape && { gable: 2, hip: 4, shed: 1, flat: 1 }[pl.shape] === members.length;
    const flatSurface = RACK_ROOFS.includes(pl.roofType);
    const edges = Array.isArray(pl.polygon) && pl.polygon.length >= 3 ? edgeLengths(pl.polygon, flatSurface ? 0 : pl.tilt, pl.az) : [];
    const canSquare = Array.isArray(pl.polygon) && pl.polygon.length >= 4 && squareRing(pl.polygon).changed;
    const sh = count > 0 ? shadeOf(pl.id) : null;
    const nudge = (e, m) => api.current.shiftRoof?.(pl.id, e.shiftKey ? { dx: (m.dx || 0) * 10, dy: (m.dy || 0) * 10, deg: (m.deg || 0) * 5 } : m);
    return (
      <article key={pl.id} id={"sd-item-" + pl.id} className={"sd-plane" + (selectedId === pl.id ? " on" : "")}>
        <div className="sd-plane-top">
          <button type="button" className="sd-plane-name" onClick={() => { setSelectedId(pl.id); api.current.focusShape?.(pl.id); }} aria-expanded={open}>
            <i className="sd-swatch" aria-hidden="true" />
            <span>
              <b>{name}</b>
              <small>{tr("planeSum", { a: nf(pl.area, 0), tilt: pl.tilt, dir: compassLabel(pl.az, lang).toLowerCase() })}</small>
            </span>
          </button>
          {count != null && <span className="sd-plane-fit">{count} {panelsNoun(count, lang)}</span>}
          <button type="button" className="sd-ibtn del" onClick={() => api.current.removeShape?.(pl.id)} aria-label={tr("del", { name })} title={tr("del", { name })}>
            <Trash2 size={17} />
          </button>
        </div>
        {open && (
          <div className="sd-plane-body">
            {pl.shape && (
              <div className="sd-field">
                <p className="sd-note">{tr("groupNote", { shape: tr("shape_" + pl.shape).toLowerCase() })}</p>
                {reshapable && (
                  <div className="sd-shapes four" role="radiogroup" aria-label={tr("shapeChange")}>
                    {["gable", "hip", "shed", "flat"].map((k) => (
                      <button key={k} type="button" role="radio" aria-checked={pl.shape === k} className={"sd-shape" + (pl.shape === k ? " on" : "")}
                        onClick={() => { if (pl.shape !== k) api.current.reshapeRoof?.(pl.id, { kind: k }); }}>
                        <ShapeFig kind={k} /><span>{tr("shape_" + k)}</span>
                      </button>
                    ))}
                  </div>
                )}
                {reshapable && pl.shape !== "flat" && (
                  <div className={pl.shape === "shed" ? "sd-pair" : undefined}>
                    <button type="button" className="sd-btn big" onClick={() => api.current.reshapeRoof?.(pl.id, { ridge: members.some((x) => x.ridge === "short") ? "long" : "short" })}>
                      <RotateCw size={18} aria-hidden="true" />{tr("turnRidge")}
                    </button>
                    {pl.shape === "shed" && (
                      <button type="button" className="sd-btn big" onClick={() => api.current.reshapeRoof?.(pl.id, { flip: !members[0]?.flip })}>
                        <ArrowDown size={18} aria-hidden="true" />{tr("flipShed")}
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}
            <label className="sd-field">
              <span className="sd-lbl">{tr("material")}</span>
              <select className="sd-select" value={pl.roofType} onChange={(e) => api.current.updatePlane?.(pl.id, { roofType: e.target.value })}>
                {ROOF_TYPES.map((k) => <option key={k} value={k}>{L3(ROOF_TYPE_LABEL[k])}</option>)}
              </select>
            </label>
            <div className="sd-field">
              <span className="sd-lbl-row">
                <span className="sd-lbl" id={"sd-pitch-" + pl.id}>{tr(RACK_ROOFS.includes(pl.roofType) ? "rackAngle" : "pitch")}</span>
                <span className="sd-numwrap">
                  <NumInput className="sd-num" min="0" max="60" step="1" value={pl.tilt} aria-labelledby={"sd-pitch-" + pl.id}
                    onValue={(v) => api.current.updatePlane?.(pl.id, { tilt: v })} />
                  <span className="sd-unit">°</span>
                </span>
              </span>
              <input type="range" className="sd-slider" min="0" max="60" step="1" value={pl.tilt} aria-labelledby={"sd-pitch-" + pl.id}
                style={{ "--fill": (pl.tilt / 60) * 100 + "%" }} onChange={(e) => api.current.updatePlane?.(pl.id, { tilt: +e.target.value })} />
              {RACK_ROOFS.includes(pl.roofType) && <span className="sd-note">{tr("rackHelp")}</span>}
              {!flatSurface && (
                <div className="sd-pitches" role="group" aria-label={tr("pitchCommon")}>
                  {[15, 25, 30, 35, 45].map((d) => (
                    <button key={d} type="button" className={"sd-pitch" + (pl.tilt === d ? " on" : "")} aria-pressed={pl.tilt === d}
                      onClick={() => api.current.updatePlane?.(pl.id, { tilt: d })}>{d}°</button>
                  ))}
                </div>
              )}
              {/* a pitch nobody measured or entered is an estimate, and said to be: the yield rests on it */}
              {pl.tiltSource === "estimated" && <p className="sd-guess"><Info size={15} aria-hidden="true" />{tr("pitchEst")}</p>}
              {pl.tiltSource === "measured" && <p className="sd-note">{tr("pitchMeasured")}</p>}
              <div className={flatSurface ? undefined : "sd-pair"}>
                <button type="button" className="sd-btn" disabled={measuring === pl.id} onClick={() => measurePitch(pl.id)}>
                  {measuring === pl.id ? tr("pitchReading") : tr("pitchMeasure")}
                </button>
                {!flatSurface && <HeightsPitch key={pl.id} tr={tr} nf={nf} runM={sideRunM(pl.polygon, pl.az)} onUse={(d) => api.current.updatePlane?.(pl.id, { tilt: d })} />}
              </div>
              <span className="sd-note">{tr("pitchHow")}</span>
              {pitchMsg && measuring === null && selectedId === pl.id && <p className="sd-warn" role="alert">{pitchMsg}</p>}
              {sideYieldLine(pl)}
              <span className="sd-scale" aria-hidden="true"><span>0° {tr("flat")}</span><span>30°</span><span>60°</span></span>
            </div>
            <div className="sd-field">
              <span className="sd-lbl" id={"sd-or-" + pl.id}>{tr("orientH")}</span>
              <div className="sd-seg sd-seg-wrap" role="radiogroup" aria-labelledby={"sd-or-" + pl.id}>
                {[null, "portrait", "landscape", "auto"].map((o) => (
                  <button key={o || "all"} type="button" role="radio" aria-checked={(pl.orient || null) === o} className={(pl.orient || null) === o ? "on" : ""}
                    onClick={() => api.current.updatePlane?.(pl.id, { orient: o })}>{o ? tr(o) : tr("orient_all")}</button>
                ))}
              </div>
            </div>
            {shapes.planes.length > 1 && (
              <div className="sd-field">
                <span className="sd-lbl-row">
                  <span className="sd-lbl" id={"sd-h-" + pl.id}>{tr("planeHeight")}</span>
                  <span className="sd-numwrap">
                    <NumInput className="sd-num" min="0" max="30" step="0.5" value={pl.heightM || 0} aria-labelledby={"sd-h-" + pl.id}
                      onValue={(v) => api.current.updatePlane?.(pl.id, { heightM: v })} />
                    <span className="sd-unit">m</span>
                  </span>
                </span>
                <span className="sd-note">{tr("planeHeightHelp")}</span>
              </div>
            )}
            <div className="sd-field">
              <span className="sd-lbl">{tr("facing")}</span>
              <div className="sd-compass-row">
                <div className="sd-compass" role="radiogroup" aria-label={tr("facing")}>
                  {DIRS.map((d, k) => d ? (
                    <button key={k} type="button" role="radio" aria-checked={dir.az === d.az} className={"sd-dir" + (dir.az === d.az ? " on" : "")}
                      onClick={() => api.current.updatePlane?.(pl.id, { az: d.az })} title={compassLabel(d.az, lang)}>{d[lang] || d.en}</button>
                  ) : (
                    <span key={k} className="sd-compass-mid" aria-hidden="true">
                      {/* points down the slope: facing south points down the compass */}
                      <svg width="24" height="24" viewBox="0 0 24 24" style={{ transform: `rotate(${pl.az + 180}deg)` }}>
                        <path d="M12 3 L18 15 H13.5 V21 H10.5 V15 H6 Z" fill="currentColor" />
                      </svg>
                    </span>
                  ))}
                </div>
                <div className="sd-compass-side">
                  <b>{tr("facesDir", { dir: compassLabel(pl.az, lang) })}</b>
                  <label className="sd-field">
                    <span className="sd-lbl">{tr("exact")}</span>
                    <span className="sd-numwrap">
                      <input type="number" className="sd-num" min="-180" max="180" step="5" value={pl.az}
                        onChange={(e) => e.target.value !== "" && e.target.value !== "-" && api.current.updatePlane?.(pl.id, { az: +e.target.value })} />
                      <span className="sd-unit">°</span>
                    </span>
                  </label>
                  <span className="sd-note">{tr("exactHelp")}</span>
                </div>
              </div>
              {pl.guessed && <p className="sd-guess"><Info size={15} aria-hidden="true" />{tr("guessed")}</p>}
            </div>
            {edges.length > 0 && (
              <div className="sd-field">
                <span className="sd-lbl">{tr("edgesH")}</span>
                <ul className="sd-edges">
                  {edges.map((ed, k) => (
                    <li key={k}>
                      <label htmlFor={`sd-edge-${pl.id}-${k}`}>{tr("edge", { n: k + 1 })}</label>
                      {pl.edges?.[k] && <span className="sd-tag">{tr("measuredTag")}</span>}
                      <span className="sd-numwrap">
                        <LenInput id={`sd-edge-${pl.id}-${k}`} className="sd-num" value={Math.round(ed.slope * 100) / 100}
                          onCommit={(v) => api.current.setEdgeLength?.(pl.id, k, v)} />
                        <span className="sd-unit">m</span>
                      </span>
                    </li>
                  ))}
                </ul>
                <span className="sd-note">{tr("edgesP")}</span>
                {canSquare && (
                  <button type="button" className="sd-btn" onClick={() => api.current.squarePlane?.(pl.id)}>{tr("squareBtn")}</button>
                )}
              </div>
            )}
            <div className="sd-field">
              <span className="sd-lbl">{tr("moveH")}</span>
              <div className="sd-nudge" role="group" aria-label={tr("moveH")}>
                <button type="button" className="sd-ibtn" onClick={(e) => nudge(e, { deg: 1 })} aria-label={tr("turnL")} title={tr("turnL")}><RotateCcw size={18} /></button>
                <button type="button" className="sd-ibtn" onClick={(e) => nudge(e, { dy: 0.1 })} aria-label={tr("mN")} title={tr("mN")}><ArrowUp size={18} /></button>
                <button type="button" className="sd-ibtn" onClick={(e) => nudge(e, { deg: -1 })} aria-label={tr("turnR")} title={tr("turnR")}><RotateCw size={18} /></button>
                <button type="button" className="sd-ibtn" onClick={(e) => nudge(e, { dx: -0.1 })} aria-label={tr("mW")} title={tr("mW")}><ArrowLeft size={18} /></button>
                <button type="button" className="sd-ibtn" onClick={(e) => nudge(e, { dy: -0.1 })} aria-label={tr("mS")} title={tr("mS")}><ArrowDown size={18} /></button>
                <button type="button" className="sd-ibtn" onClick={(e) => nudge(e, { dx: 0.1 })} aria-label={tr("mE")} title={tr("mE")}><ArrowRight size={18} /></button>
              </div>
              <span className="sd-note">{tr("moveP")}</span>
            </div>
            {sh && <p className="sd-note">{sh.lossPct > 0 ? tr("shadeSide", { p: nf(sh.lossPct, 1) }) : tr("shadeNone")}</p>}
            {pl.skipN > 0 && (
              <div className="sd-lbl-row">
                <span className="sd-note">{tr("skippedLine", { n: pl.skipN })}</span>
                <button type="button" className="sd-btn" onClick={() => api.current.putBack?.(pl.id)}>{tr("putBack")}</button>
              </div>
            )}
            {pl.maxPanels != null && (
              <div className="sd-lbl-row">
                <span className="sd-note">{pl.maxPanels === 0 ? tr("capNone") : tr("capLine", { n: `${pl.maxPanels} ${panelsNoun(pl.maxPanels, lang)}` })}</span>
                <button type="button" className="sd-btn" onClick={() => api.current.updatePlane?.(pl.id, { maxPanels: null })}>{tr("capOff")}</button>
              </div>
            )}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="sd-scrim" onMouseDown={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <section className="sd-shell" role="dialog" aria-modal="true" aria-labelledby="sd-title" ref={shellRef} tabIndex={-1}>
        <header className="sd-head">
          <span className="sd-head-ic" aria-hidden="true"><House size={20} /></span>
          <div className="sd-head-tx">
            <h2 id="sd-title">{tr("title")}</h2>
            <p>{address || tr("noAddress")}</p>
          </div>
          <div className="sd-head-acts">
            <button type="button" className="sd-ibtn" disabled={!ready || !canUndo} onClick={() => api.current.undo?.()}
              aria-label={tr("undo")} title={tr("undo") + " (Ctrl+Z)"}><Undo2 size={19} /></button>
            <button type="button" className="sd-ibtn" disabled={!ready || !canRedo} onClick={() => api.current.redo?.()}
              aria-label={tr("redo")} title={tr("redo") + " (Ctrl+Shift+Z)"}><Redo2 size={19} /></button>
            <span className="sd-head-sep" aria-hidden="true" />
            <button type="button" className="sd-ibtn" onClick={requestClose} aria-label={tr("close")} title={tr("close") + " (Esc)"}><X size={20} /></button>
          </div>
        </header>

        <div className="sd-body">
          {/* ------------------------------------------------------ map */}
          <div className={"sd-stage" + (tool ? " tooling" : "")} ref={stageRef}>
            <div ref={mapEl} className="sd-map" />
            {/* until the map and its drawing tools are ready: the VoltMira mark writing itself */}
            {!ready && !loadError && <div className="sd-loading"><LogoLoader label={tr("loadingMap")} /></div>}
            {ready && (
              <div className="sd-tools" role="toolbar" aria-label={tr("tools")}>
                {TOOLS.map((tl, i) => tl === "sep"
                  ? <span key={"sep" + i} className="sd-tool-sep" aria-hidden="true" />
                  : (
                    <button key={tl.id} type="button" className={"sd-tool" + (tool === tl.id ? " on" : "")} aria-pressed={tool === tl.id}
                      onClick={() => pick(tl.id)} title={`${tl.label} (${TOOLS.filter((x) => x !== "sep").indexOf(tl) + 1})`} aria-keyshortcuts={String(TOOLS.filter((x) => x !== "sep").indexOf(tl) + 1)}>
                      <tl.Icon size={18} aria-hidden="true" /><span>{tl.label}</span>
                    </button>
                  ))}
              </div>
            )}
            {hint && (
              <div className="sd-hint" role="status">
                <div className="sd-hint-tx">
                  {tool === "measure" && measureResult != null ? tr("h_measured", { d: nf(measureResult, 2) }) : hint}
                  {tool === "marker" && (
                    <div className="sd-hint-types" role="radiogroup" aria-label={tr("t_marker")}>
                      {MARKER_TYPES.map((mt) => (
                        <button key={mt} type="button" role="radio" aria-checked={markerType === mt} className={markerType === mt ? "on" : ""}
                          onClick={() => setMarkerType(mt)}>{L3(MARKER_LABEL[mt])}</button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="button" className="sd-hint-end" onClick={() => api.current.endTool?.()}>
                  {tool === "edit" || tool === "measure" || tool === "place" || tool === "panels" || tool === "wire" ? tr("done") : tr("cancel")}
                </button>
              </div>
            )}
            {!hint && notice && (
              <div className={"sd-hint" + (notice.startsWith("err_") ? " err" : "")} role={notice.startsWith("err_") ? "alert" : "status"}>
                <div className="sd-hint-tx">{tr(notice)}</div>
                <button type="button" className="sd-hint-end" onClick={() => setNotice("")}>{tr("close")}</button>
              </div>
            )}
            {ready && (
              <div className="sd-mapctl">
                <button type="button" className={"sd-chip" + (showDimensions ? " on" : "")} aria-pressed={showDimensions}
                  onClick={() => { const on = !showDimensions; setShowDimensions(on); api.current.setDimensions?.(on); }}>
                  <Eye size={16} aria-hidden="true" />{tr("lengths")}
                </button>
                <button type="button" className={"sd-chip" + (showNames ? " on" : "")} aria-pressed={showNames}
                  onClick={() => {
                    const on = !showNames, m = mapRef.current, l = namesLayer.current;
                    setShowNames(on); setNamesPref(on);
                    if (m && l) { if (on) l.addTo(m); else m.removeLayer(l); }
                  }}>
                  <Signpost size={16} aria-hidden="true" />{tr("names")}
                </button>
                <button type="button" className="sd-chip" onClick={() => api.current.recenter?.()}>
                  <LocateFixed size={16} aria-hidden="true" />{tr("recenter")}
                </button>
                {fitsAny && (
                  <button type="button" className={"sd-chip" + (showShade ? " on" : "")} aria-pressed={showShade} onClick={() => setShowShade((v) => !v)}>
                    <Sun size={16} aria-hidden="true" />{tr("shadeChip")}
                  </button>
                )}
                {step === 4 && nStrings > 0 && (
                  <button type="button" className={"sd-chip" + (showStrings ? " on" : "")} aria-pressed={showStrings} onClick={() => setShowStrings((v) => !v)}>
                    <Waypoints size={16} aria-hidden="true" />{tr("stringsChip")}
                  </button>
                )}
              </div>
            )}
            {!ready && loadError && <div className="sd-loading err" role="alert">{tr("loadError")}</div>}
          </div>

          {/* ---------------------------------------------- the four tabs */}
          <aside className="sd-side">
            <nav className="sd-tabs" role="tablist" aria-label={tr("title")}>
              {[1, 2, 3, 4].map((n) => (
                <button key={n} type="button" role="tab" id={"sd-tab-" + n} aria-selected={step === n} aria-controls="sd-tabpanel"
                  className={"sd-tab" + (step === n ? " on" : "") + (tabDone[n] ? " done" : "")} onClick={() => setStep(n)}>
                  {/* a step with something in it shows its number filled in */}
                  <span className="sd-tab-n" aria-hidden="true">{n}</span>
                  <span className="sd-tab-tx">{tr("tab" + n)}<small>{tabSub[n]}</small></span>
                </button>
              ))}
            </nav>

            <div className="sd-scroll" id="sd-tabpanel" role="tabpanel" aria-labelledby={"sd-tab-" + step}>
              {step === 1 && (
                <>
                  <header className="sd-step-h">
                    <h3>{tr("st1h")}</h3>
                  </header>
                  {/* the four steps from an address to a designed roof; a step done shows its number filled in */}
                  <button type="button" className="sd-quick-h" aria-expanded={quickOpen} aria-controls="sd-quick" onClick={() => setQuickOpen((v) => !v)}>
                    {quickOpen ? <ChevronDown size={18} aria-hidden="true" /> : <ChevronRight size={18} aria-hidden="true" />}
                    <b>{tr("quickH")}</b>
                    <small>{tr("quickDone", { d: quickDoneN })}</small>
                  </button>
                  {quickOpen && <ol className="sd-quick" id="sd-quick" aria-label={tr("quickH")}>
                    <li className={hasPlanes ? "done" : ""}>
                      <span className="sd-quick-n" aria-hidden="true">1</span>
                      <div className="sd-quick-b">
                        <b>{tr("q1")}</b>
                        <span className="sd-note">{tr("q1p")}</span>
                        <button type="button" className={"sd-btn big" + (tool === "find" ? " on" : hasPlanes ? "" : " key")} onClick={findHouse}
                          disabled={!ready || !hasPin || osm === "loading"} aria-busy={osm === "loading"}>
                          {tool === "find"
                            ? <><X size={19} aria-hidden="true" />{tr("findStop")}</>
                            : <><Search size={19} aria-hidden="true" />{osm === "loading" ? tr("findBusy") : tr("findBtn")}</>}
                        </button>
                        {!hasPin && <p className="sd-note">{tr("findNoPin")}</p>}
                        {osm === "none" && <p className="sd-guess" role="status"><Info size={15} aria-hidden="true" />{tr("findNone")}</p>}
                        {osm === "failed" && <p className="sd-warn" role="alert">{tr("findFail")}</p>}
                        {osm === "ready" && <p className="sd-guess" role="status"><Info size={15} aria-hidden="true" />{tr("findFailReady")}</p>}
                        {guideOn && <button type="button" className="sd-linkbtn" onClick={() => api.current.clearGuide?.()}>{tr("guideOff")}</button>}
                      </div>
                    </li>
                    <li className={pitchesSet ? "done" : ""}>
                      <span className="sd-quick-n" aria-hidden="true">2</span>
                      <div className="sd-quick-b"><b>{tr("q2")}</b><span className="sd-note">{tr("q2p")}</span></div>
                    </li>
                    <li className={hasObstacles || hasPoints ? "done" : ""}>
                      <span className="sd-quick-n" aria-hidden="true">3</span>
                      <div className="sd-quick-b">
                        <b>{tr("q3")}</b><span className="sd-note">{tr("q3p")}</span>
                        {hasPlanes && <button type="button" className="sd-linkbtn" onClick={() => setStep(2)}>{tr("q3go")}</button>}
                      </div>
                    </li>
                    <li className={fitsAny ? "done" : ""}>
                      <span className="sd-quick-n" aria-hidden="true">4</span>
                      <div className="sd-quick-b">
                        <b>{tr("q4")}</b><span className="sd-note">{tr("q4p")}</span>
                        {hasPlanes && <button type="button" className="sd-linkbtn" onClick={() => setStep(3)}>{tr("q4go")}</button>}
                      </div>
                    </li>
                  </ol>}
                  <div className="sd-sub-h sd-hand-h"><h4>{tr("handH")}</h4></div>
                  {/* the roof's shape: drawn side by side, or split from the building's outline */}
                  <div className="sd-field">
                    <span className="sd-lbl" id="sd-shape">{tr("shapeH")}</span>
                    <div className="sd-shapes" role="radiogroup" aria-labelledby="sd-shape">
                      {["sides", ...ROOF_SHAPES].map((k) => (
                        <button key={k} type="button" role="radio" aria-checked={shapeKind === k} className={"sd-shape" + (shapeKind === k ? " on" : "")}
                          onClick={() => { setShapeKind(k); setNotice(""); if (tool === "plane" || tool === "outline") api.current.endTool?.(); }}>
                          <ShapeFig kind={k} /><span>{tr("shape_" + k)}</span>
                        </button>
                      ))}
                    </div>
                    <span className="sd-note">{tr(shapeKind === "sides" ? "shapeP_sides" : shapeKind === "l" ? "shapeP_l" : "shapeP")}</span>
                  </div>
                  {shapeKind === "sides" ? (
                    <button type="button" className={"sd-btn big" + (tool === "plane" ? " on" : " key")} onClick={() => pick("plane")} disabled={!ready}>
                      {tool === "plane"
                        ? <><X size={19} aria-hidden="true" />{tr("drawCancel")}</>
                        : <><Pentagon size={19} aria-hidden="true" />{hasPlanes ? tr("drawMore") : tr("drawFirst")}</>}
                    </button>
                  ) : (
                    <button type="button" className={"sd-btn big" + (tool === "outline" ? " on" : " key")} onClick={() => pick("outline")} disabled={!ready}>
                      {tool === "outline"
                        ? <><X size={19} aria-hidden="true" />{tr("drawCancel")}</>
                        : <><House size={19} aria-hidden="true" />{tr("drawOutline")}</>}
                    </button>
                  )}
                  {!hasPlanes && (
                    <div className="sd-goal">
                      <h4>{tr("goalH")}</h4>
                      <p>{targetPanels ? tr("goal", { kw: nf(targetKw, 1), n: targetPanels, w: panelW, m2: nf(targetM2) }) : tr("goalNone")}</p>
                    </div>
                  )}
                  {(tool === "plane" || tool === "outline" || !hasPlanes) && (
                    <div className="sd-howcard">
                      <h4>{tr("howH")}</h4>
                      <div className="sd-howbody">
                        {/* a roof side drawn the way the map wants it: corner by corner, back to the first */}
                        <svg className="sd-howfig" viewBox="0 0 120 92" aria-hidden="true">
                          <path d="M14 70 L34 18 L98 18 L108 70 Z" className="sd-howfig-shape" />
                          <path d="M14 70 L34 18 L98 18 L108 70" className="sd-howfig-line" />
                          {/* the last click closes the shape on the first corner */}
                          <path d="M108 70 L22 70" className="sd-howfig-close" />
                          <circle cx="34" cy="18" r="5" className="sd-howfig-dot" />
                          <circle cx="98" cy="18" r="5" className="sd-howfig-dot" />
                          <circle cx="108" cy="70" r="5" className="sd-howfig-dot" />
                          <circle cx="14" cy="70" r="9" className="sd-howfig-dot one" /><text x="14" y="73.5">1</text>
                        </svg>
                        <ol className="sd-how">
                          <li><span aria-hidden="true">1</span>{tr("how1")}</li>
                          <li><span aria-hidden="true">2</span>{tr("how2")}</li>
                          <li><span aria-hidden="true">3</span>{tr("how3")}</li>
                        </ol>
                      </div>
                      <p className="sd-keys">{tr("keys")}</p>
                    </div>
                  )}
                  {projectId && (
                    <div className="sd-sub sd-photo">
                      <div className="sd-sub-h"><h4>{tr("photoH")}</h4></div>
                      <input ref={photoFile} type="file" accept="image/*" hidden
                        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; addPhoto(f); }} />
                      <p className="sd-help">{!photo ? tr("photoP") : photo.place ? tr("photoAlign") : tr("photoOnly")}</p>
                      {photoFail && <p className="sd-warn" role="alert">{tr("photoFail")}</p>}
                      {photo?.place && (
                        <>
                          <div className="sd-field">
                            <span className="sd-lbl-row">
                              <span className="sd-lbl" id="sd-ph-op">{tr("photoOpacity")}</span>
                              <span className="sd-numwrap">
                                <NumInput className="sd-num" min="20" max="100" step="5" value={Math.round(photo.place.opacity * 100)} aria-labelledby="sd-ph-op"
                                  onValue={(v) => setPhotoPlace({ opacity: v / 100 })} />
                                <span className="sd-unit">%</span>
                              </span>
                            </span>
                            <input type="range" className="sd-slider" min="20" max="100" step="5" value={Math.round(photo.place.opacity * 100)} aria-labelledby="sd-ph-op"
                              style={{ "--fill": ((Math.round(photo.place.opacity * 100) - 20) / 80) * 100 + "%" }} onChange={(e) => setPhotoPlace({ opacity: +e.target.value / 100 })} />
                          </div>
                          <div className="sd-grid2">
                            <div className="sd-field">
                              <span className="sd-lbl-row">
                                <span className="sd-lbl" id="sd-ph-turn">{tr("photoTurn")}</span>
                                <span className="sd-numwrap">
                                  <NumInput className="sd-num" min="-180" max="180" step="1" value={Math.round(photo.place.rotDeg)} aria-labelledby="sd-ph-turn"
                                    onValue={(v) => setPhotoPlace({ rotDeg: v })} />
                                  <span className="sd-unit">°</span>
                                </span>
                              </span>
                            </div>
                            <div className="sd-field">
                              <span className="sd-lbl-row">
                                <span className="sd-lbl" id="sd-ph-w">{tr("photoWidth")}</span>
                                <span className="sd-numwrap">
                                  <NumInput className="sd-num" min="5" max="600" step="1" value={Math.round(photo.place.widthM)} aria-labelledby="sd-ph-w"
                                    onValue={(v) => setPhotoPlace({ widthM: v })} />
                                  <span className="sd-unit">m</span>
                                </span>
                              </span>
                            </div>
                          </div>
                        </>
                      )}
                      {photo && !photo.place && (
                        <button type="button" className="sd-btn big key" disabled={!ready} onClick={layPhoto}>
                          <ImagePlus size={19} aria-hidden="true" />{tr("photoLay")}
                        </button>
                      )}
                      {photo?.place && (
                        <button type="button" className={"sd-btn big" + (photoAdjust ? " on" : "")} aria-pressed={photoAdjust} onClick={() => setPhotoAdjust((v) => !v)}>
                          <Move size={19} aria-hidden="true" />{photoAdjust ? tr("photoAdjustDone") : tr("photoAdjust")}
                        </button>
                      )}
                      <div className={photo ? "sd-pair" : undefined}>
                        <button type="button" className={"sd-btn big" + (!photo ? " key" : "")} disabled={!ready || photoBusy} aria-busy={photoBusy} onClick={() => photoFile.current?.click()}>
                          <ImagePlus size={19} aria-hidden="true" />{photoBusy ? tr("photoBusy") : photo ? tr("photoChange") : tr("photoAdd")}
                        </button>
                        {photo && (
                          <button type="button" className="sd-btn big" disabled={photoBusy} onClick={() => setPhoto(null)}>
                            <Trash2 size={19} aria-hidden="true" />{tr("photoRemove")}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                  {hasPlanes && <div className="sd-cards">{shapes.planes.map(planeCard)}</div>}
                  {hasPlanes && (
                    <button type="button" className="sd-btn big" onClick={() => setStep(2)}>{tr("next2")}<ChevronRight size={19} aria-hidden="true" /></button>
                  )}
                </>
              )}

              {step === 2 && (
                <>
                  <header className="sd-step-h">
                    <h3>{tr("st2h")}</h3>
                    <p>{tr("st2p")}</p>
                  </header>
                  <div className="sd-sub sd-presets">
                    <div className="sd-sub-h"><h4>{tr("presetsH")}</h4></div>
                    <p className="sd-help">{tr("presetsP")}</p>
                    <div className="sd-seg" role="group" aria-label={tr("presetsH")}>
                      {Object.keys(OBSTACLE_PRESETS).map((k) => (
                        <button key={k} type="button" aria-pressed={tool === "place" && placeKind === k} className={tool === "place" && placeKind === k ? "on" : ""}
                          disabled={!ready} onClick={() => pickPlace(k)}>{L3(KIND_LABEL[k])}</button>
                      ))}
                    </div>
                  </div>
                  <div className="sd-pair">
                    <button type="button" className={"sd-btn big" + (tool === "obstacle" ? " on" : "")} onClick={() => pick("obstacle")} disabled={!ready}>
                      <Box size={19} aria-hidden="true" />{tr("addOb")}
                    </button>
                    <button type="button" className={"sd-btn big" + (tool === "tree" ? " on" : "")} onClick={() => pick("tree")} disabled={!ready}>
                      <TreeDeciduous size={19} aria-hidden="true" />{tr("addTree")}
                    </button>
                  </div>
                  {hasObstacles && shapes.obstacles.some((ob) => !ob.heightTyped) && <p className="sd-note">{tr("hUsual")}</p>}
                  {hasObstacles && (
                    <ul className="sd-list">
                      {shapes.obstacles.map((ob) => (
                        <li key={ob.id} id={"sd-item-" + ob.id} className={"sd-row" + (selectedId === ob.id ? " on" : "")}>
                          <button type="button" className={"sd-row-ic " + (ob.kind === "tree" ? "tree" : "ob")} onClick={() => { setSelectedId(ob.id); api.current.focusShape?.(ob.id); }}
                            aria-label={L3(KIND_LABEL[ob.kind] || KIND_LABEL.other)}>
                            {ob.kind === "tree" ? <TreeDeciduous size={17} aria-hidden="true" /> : <Box size={17} aria-hidden="true" />}
                          </button>
                          <select className="sd-select" value={ob.kind} onChange={(e) => api.current.updateObstacle?.(ob.id, { kind: e.target.value })} aria-label={tr("obstacles")}>
                            {OBSTACLE_KINDS.map((k) => <option key={k} value={k}>{L3(KIND_LABEL[k])}</option>)}
                          </select>
                          <span className={"sd-numwrap" + (ob.heightTyped ? "" : " usual")} title={tr("obHeight")}>
                            <NumInput className="sd-num" min="0" max="30" step="0.1" value={ob.heightM ?? 0} aria-label={tr("obHeight")}
                              onValue={(v) => api.current.updateObstacle?.(ob.id, { heightM: v })} />
                            <span className="sd-unit">m</span>
                          </span>
                          <button type="button" className="sd-ibtn del" onClick={() => api.current.removeShape?.(ob.id)}
                            aria-label={tr("del", { name: L3(KIND_LABEL[ob.kind] || KIND_LABEL.other) })}><Trash2 size={17} /></button>
                        </li>
                      ))}
                    </ul>
                  )}

                  <div className="sd-sub">
                    <div className="sd-sub-h">
                      <h4>{tr("points")}</h4>
                      <span className="sd-tag">{tr("optional")}</span>
                    </div>
                    <p className="sd-help">{tr("pointsP")}</p>
                    <button type="button" className={"sd-btn big" + (tool === "marker" ? " on" : "")} onClick={() => pick("marker")} disabled={!ready}>
                      <Plug size={19} aria-hidden="true" />{tr("addPoint")}
                    </button>
                    {hasPoints && (
                      <ul className="sd-list">
                        {shapes.markers.map((mk) => (
                          <li key={mk.id} id={"sd-item-" + mk.id} className={"sd-row" + (selectedId === mk.id ? " on" : "")}>
                            <span className="sd-row-ic mk" aria-hidden="true">{MARKER_ABBR[mk.type]}</span>
                            <button type="button" className="sd-row-name" onClick={() => { setSelectedId(mk.id); api.current.focusShape?.(mk.id); }}>
                              {L3(MARKER_LABEL[mk.type] || MARKER_LABEL.mainPanel)}
                            </button>
                            <button type="button" className="sd-ibtn del" onClick={() => api.current.removeShape?.(mk.id)}
                              aria-label={tr("del", { name: L3(MARKER_LABEL[mk.type] || MARKER_LABEL.mainPanel) })}><Trash2 size={17} /></button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <button type="button" className="sd-btn big" onClick={() => setStep(3)}>{tr("next3")}<ChevronRight size={19} aria-hidden="true" /></button>
                </>
              )}

              {step === 3 && (
                <>
                  <header className="sd-step-h">
                    <h3>{tr("st3h")}</h3>
                    <p>{tr("st3p")}</p>
                  </header>
                  <div className="sd-field">
                    <button type="button" className="sd-btn big key" onClick={autoDesign} disabled={!ready || !hasPlanes}>
                      <WandSparkles size={19} aria-hidden="true" />{tr("autoBtn")}
                    </button>
                    <span className="sd-note">{tr("autoHelp")}</span>
                  </div>
                  <div className="sd-field">
                    <span className="sd-lbl" id="sd-fill">{tr("howMany")}</span>
                    <div className="sd-seg" role="radiogroup" aria-labelledby="sd-fill">
                      {targetPanels > 0 && <button type="button" role="radio" aria-checked={fill === "target"} className={fill === "target" ? "on" : ""} onClick={() => setFill("target")}>{tr("fillTarget", { n: targetPanels })}</button>}
                      <button type="button" role="radio" aria-checked={fill === "roof" || (fill === "target" && !targetPanels)} className={fill === "roof" || (fill === "target" && !targetPanels) ? "on" : ""} onClick={() => setFill("roof")}>{tr("fillRoof", { n: layout?.fitCount ?? 0 })}</button>
                      <button type="button" role="radio" aria-checked={fill === "own"} className={fill === "own" ? "on" : ""}
                        onClick={() => { if (!fillOwn) setFillOwn(layout?.totalCount || targetPanels || 1); setFill("own"); }}>{tr("fillOwn")}</button>
                    </div>
                    {fill === "own" && (
                      <span className="sd-lbl-row">
                        <span className="sd-lbl" id="sd-fill-own">{tr("fillOwnLbl")}</span>
                        <span className="sd-numwrap">
                          <NumInput className="sd-num" min="1" max="2000" step="1" value={fillOwn || ""} aria-labelledby="sd-fill-own" onValue={(v) => setFillOwn(Math.round(v))} />
                        </span>
                      </span>
                    )}
                    <span className="sd-note">{tr("fillHelp")}</span>
                  </div>
                  <label className="sd-field">
                    <span className="sd-lbl">{tr("module")}</span>
                    <select className="sd-select" value={panelId} onChange={(e) => setPanelId(e.target.value)}>
                      {PANELS.map((pnl) => <option key={pnl.id} value={pnl.id}>{pnl.brand} {pnl.model}, {pnl.watt} W</option>)}
                    </select>
                    <span className="sd-note">
                      {panel?.dimensionsMm ? `${nf(panel.dimensionsMm.w / 1000, 2)} × ${nf(panel.dimensionsMm.h / 1000, 2)} m` : ""}
                      {bomPanelId && bomPanelId === panelId ? (panel?.dimensionsMm ? ". " : "") + tr("fromQuote") : ""}
                    </span>
                  </label>
                  <div className="sd-field">
                    <span className="sd-lbl" id="sd-laid">{tr("laid")}</span>
                    <div className="sd-seg sd-seg-wrap" role="radiogroup" aria-labelledby="sd-laid">
                      {["portrait", "landscape", "auto"].map((o) => (
                        <button key={o} type="button" role="radio" aria-checked={orientation === o} className={orientation === o ? "on" : ""} onClick={() => setOrientation(o)}>{tr(o)}</button>
                      ))}
                    </div>
                  </div>
                  <div className="sd-field">
                    <span className="sd-lbl-row">
                      <span className="sd-lbl" id="sd-setback">{tr("setback")}</span>
                      <span className="sd-numwrap">
                        <NumInput className="sd-num" min="0" max="100" value={setbackCm} onValue={setSetbackCm} aria-labelledby="sd-setback" />
                        <span className="sd-unit">cm</span>
                      </span>
                    </span>
                    <input type="range" className="sd-slider" min="0" max="100" step="5" value={setbackCm} style={{ "--fill": setbackCm + "%" }} onChange={(e) => setSetbackCm(+e.target.value)} aria-labelledby="sd-setback" />
                  </div>
                  <div className="sd-field">
                    <span className="sd-lbl-row">
                      <span className="sd-lbl" id="sd-clear">{tr("clearance")}</span>
                      <span className="sd-numwrap">
                        <NumInput className="sd-num" min="0" max="50" value={clearanceCm} onValue={setClearanceCm} aria-labelledby="sd-clear" />
                        <span className="sd-unit">cm</span>
                      </span>
                    </span>
                    <span className="sd-note">{tr("clearanceHelp", { deg: Math.round(shadeElevationDeg(lat)) })}</span>
                  </div>
                  <div className="sd-field">
                    <span className="sd-lbl" id="sd-status">{tr("statusH")}</span>
                    <div className="sd-seg" role="radiogroup" aria-labelledby="sd-status">
                      {["satellite", "verified"].map((k) => (
                        <button key={k} type="button" role="radio" aria-checked={designStatus === k} className={designStatus === k ? "on" : ""}
                          // verified on site only once the site check is done; a roof verified already stays so
                          disabled={k === "verified" && designStatus !== "verified" && !check.ready}
                          onClick={() => {
                            if (designStatus === k) return;
                            setDesignStatus(k);
                            if (k === "verified") {
                              setVerifiedAt(new Date().toISOString().slice(0, 10));
                              setVerifiedWhat({ edges: [check.edges.done, check.edges.total], pitches: [check.pitches.done, check.pitches.total], heights: [check.heights.done, check.heights.total] });
                            } else setVerifiedWhat(null);
                          }}>{tr("status_" + (k === "verified" ? "ver" : "sat"))}</button>
                      ))}
                    </div>
                    <span className="sd-note">{tr("statusHelp")}</span>
                  </div>
                  <div className="sd-sub sd-check">
                    <div className="sd-sub-h"><h4>{tr("checkH")}</h4></div>
                    <p className="sd-help">{tr("checkP")}</p>
                    <ul className="sd-check-list">
                      {[["chkEdges", check.edges], ["chkPitch", check.pitches], ["chkHeights", check.heights]].map(([k, c]) => (
                        <li key={k} className={c.done === c.total ? "done" : ""}>
                          <span>{tr(k)}</span><b>{tr("chkOf", { d: c.done, t: c.total })}</b>
                        </li>
                      ))}
                    </ul>
                    {check.edges.total === 0 && <p className="sd-note">{tr("chkNoPanels")}</p>}
                    {designStatus !== "verified" && check.edges.total > 0 && !check.ready && <p className="sd-note">{tr("chkWait")}</p>}
                    {designStatus === "verified" && !verifiedWhat && <p className="sd-note">{tr("chkKept")}</p>}
                    {designStatus === "verified" && verifiedWhat && !check.ready && <p className="sd-guess"><Info size={15} aria-hidden="true" />{tr("chkStale")}</p>}
                  </div>
                  {fitsAny && (
                    <div className="sd-sub">
                      <div className="sd-sub-h"><h4>{tr("shadeH")}</h4></div>
                      <p className="sd-help">{tr("shadeP")}</p>
                      {!shade ? <p className="sd-note" role="status">{tr("shadeBusy")}</p> : shade.lossPct > 0 ? (
                        <>
                          <p className="sd-shade-all">{tr("shadeAll", { p: nf(shade.lossPct, 1) })}</p>
                          {shade.sides.filter((s) => s.panels.length).length > 1 && (
                            <ul className="sd-shade-list">
                              {shade.sides.filter((s) => s.panels.length).map((s) => (
                                <li key={s.id}><span>{sideName(s.id)}</span><b>{nf(s.lossPct, 1)}%</b></li>
                              ))}
                            </ul>
                          )}
                          {skyState === "failed" ? (
                            <p className="sd-warn" role="status">{tr("shadeNoSky")} <button type="button" className="sd-linkbtn" onClick={retrySky}>{tr("skyRetry")}</button></p>
                          ) : shadeIn != null ? <p className="sd-note">{tr("shadeIn", { p: nf(shadeIn, 1) })}</p>
                            : <p className="sd-note" role="status">{tr("shadeCounting")}</p>}
                        </>
                      ) : <p className="sd-note">{tr("shadeNone")}</p>}
                      <div className="sd-pair">
                        <button type="button" className={"sd-btn" + (showShade ? " on" : "")} aria-pressed={showShade} onClick={() => setShowShade((v) => !v)}>
                          <Sun size={18} aria-hidden="true" />{tr("shadeChip")}
                        </button>
                        <button type="button" className={"sd-btn" + (tool === "panels" ? " on" : "")} aria-pressed={tool === "panels"} onClick={() => pick("panels")} disabled={!ready}>
                          <Grid2x2 size={18} aria-hidden="true" />{tr("t_panels")}
                        </button>
                      </div>
                      {showShade && <p className="sd-note">{tr("shadeLegend")}</p>}
                      {shadedOut.length > 0 && (
                        <button type="button" className="sd-btn big" onClick={() => api.current.skipPoints?.(shadedOut)}>
                          {tr("shadeOut", { n: `${shadedOut.length} ${panelsNoun(shadedOut.length, lang)}` })}
                        </button>
                      )}
                      {layout?.skippedCount > 0 && <p className="sd-note">{tr("skippedLine", { n: layout.skippedCount })}</p>}
                    </div>
                  )}
                  <details className="sd-more">
                    <summary><ChevronDown size={17} aria-hidden="true" />{tr("more")}</summary>
                    <div className="sd-field">
                      <span className="sd-lbl" id="sd-pack">{tr("packLbl")}</span>
                      <div className="sd-seg sd-seg-wrap" role="radiogroup" aria-labelledby="sd-pack">
                        {["best", "grid"].map((k) => (
                          <button key={k} type="button" role="radio" aria-checked={pack === k} className={pack === k ? "on" : ""} onClick={() => setPack(k)}>{tr(k === "best" ? "packBest" : "packGrid")}</button>
                        ))}
                      </div>
                      <span className="sd-note">{tr("packHelp")}</span>
                    </div>
                    <div className="sd-grid2">
                      <label className="sd-field"><span className="sd-lbl">{tr("rowGap")} (cm)</span>
                        <NumInput className="sd-num wide" min="0" max="20" value={rowSpacingCm} onValue={setRowSpacingCm} /></label>
                      <label className="sd-field"><span className="sd-lbl">{tr("colGap")} (cm)</span>
                        <NumInput className="sd-num wide" min="0" max="20" value={colSpacingCm} onValue={setColSpacingCm} /></label>
                      <label className="sd-field"><span className="sd-lbl">{tr("blockW")} (m)</span>
                        <NumInput className="sd-num wide" min="0" max="30" step="0.5" value={clusterMaxW} onValue={setClusterMaxW} /></label>
                      <label className="sd-field"><span className="sd-lbl">{tr("blockH")} (m)</span>
                        <NumInput className="sd-num wide" min="0" max="30" step="0.5" value={clusterMaxH} onValue={setClusterMaxH} /></label>
                      <label className="sd-field"><span className="sd-lbl">{tr("blockGap")} (m)</span>
                        <NumInput className="sd-num wide" min="0" max="10" step="0.1" value={clusterGap} onValue={setClusterGap} /></label>
                      <p className="sd-help">{tr("blockHelp")}</p>
                    </div>
                  </details>
                  {quoteResult && (
                    <details className="sd-more">
                      <summary><ChevronDown size={17} aria-hidden="true" />{tr("charts")}</summary>
                      <div className="sd-chart">
                        <h4>{tr("monthly")}</h4>
                        <MonthlySVG prod={prodMonthly} cons={consMonthly} lang={lang} loc={loc} narrow />
                      </div>
                      <div className="sd-chart">
                        <h4>{tr("cash")}</h4>
                        <CashflowSVG bands={bands} cost={quoteResult.e.cost} horizon={quoteResult.e.horizon} lang={lang} money={fmtMoney} narrow />
                      </div>
                    </details>
                  )}
                  {fitsAny && (
                    <button type="button" className="sd-btn big" onClick={() => setStep(4)}>{tr("next4")}<ChevronRight size={19} aria-hidden="true" /></button>
                  )}
                </>
              )}

              {step === 4 && (
                <>
                  <header className="sd-step-h">
                    <h3>{tr("st4h")}</h3>
                    <p>{tr("st4p")}</p>
                  </header>
                  {!fitsAny ? <p className="sd-help">{tr("strNone")}</p>
                    : !gear.inverter ? <p className="sd-guess"><Info size={15} aria-hidden="true" />{tr("strNoInv")}</p>
                      : wiring?.error === "no_panel" ? <p className="sd-guess"><Info size={15} aria-hidden="true" />{tr("strNoPanel")}</p>
                        : wiring?.error === "incompatible" ? <p className="sd-warn" role="alert">{tr("strIncompat")}</p>
                          : wiring?.mppts ? (
                            <div className="sd-field">
                              <p className="sd-help">{tr("strInv", { name: gear.name, min: wiring.range.min, max: wiring.range.max })}</p>
                              {wiring.mppts.length > 0 && (
                                <div className="sd-tablewrap">
                                  <table className="sd-table">
                                    <thead><tr><th scope="col">{tr("colInput")}</th><th scope="col">{tr("colStrings")}</th><th scope="col">{tr("colV")}</th><th scope="col">{tr("colA")}</th></tr></thead>
                                    <tbody>
                                      {wiring.mppts.map((m) => (
                                        <tr key={m.label} className={m.ok ? undefined : "bad"}>
                                          <th scope="row">{m.label}</th>
                                          <td>
                                            <span className="sd-strs">{m.numbers.map((no) => <span key={no} className="sd-str" style={{ "--c": STRING_COLORS[(no - 1) % STRING_COLORS.length] }}>S{no}</span>)}</span>
                                            <small>{m.uneven ? m.lengths.join(" + ") : `${m.strings} × ${m.perString}`}</small>
                                          </td>
                                          <td>{nf(m.vocCold, 0)} V<small>/ {nf(m.maxDcV, 0)} V</small></td>
                                          <td>{nf(m.isc, 1)} A{m.maxA ? <small>/ {nf(m.maxA, 1)} A</small> : null}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )}
                              {wiring.strings.filter((st) => st.ok === false).map((st) => <p key={"b" + st.no} className="sd-warn" role="alert">{tr("strBadLen", { n: st.no, k: st.n, min: wiring.range.min, max: wiring.range.max })}</p>)}
                              {wiring.mppts.filter((m) => m.uneven).map((m) => <p key={"u" + m.label} className="sd-warn" role="alert">{tr("strUneven", { l: m.label })}</p>)}
                              {wiring.mppts.filter((m) => !m.ok && !m.uneven).map((m) => <p key={"o" + m.label} className="sd-warn" role="alert">{tr("strOver", { l: m.label })}</p>)}
                              {wiring.mppts.filter((m) => m.mixed).map((m) => <p key={"m" + m.label} className="sd-guess"><Info size={15} aria-hidden="true" />{tr("strMixed", { l: m.label })}</p>)}
                              {wiring.leftover.length > 0 && <p className="sd-warn">{tr(wiring.hand ? "strLeftHand" : "strLeft", { n: `${wiring.leftover.length} ${panelsNoun(wiring.leftover.length, lang)}` })}</p>}
                              <div className="sd-wire">
                                <button type="button" className={"sd-btn" + (tool === "wire" ? " on" : "")} aria-pressed={tool === "wire"} onClick={() => pick("wire")} disabled={!ready}>
                                  {tool === "wire" ? <><X size={17} aria-hidden="true" />{tr("done")}</> : <><Spline size={17} aria-hidden="true" />{tr("wireBtn")}</>}
                                </button>
                                {wiring.hand && (
                                  <p className="sd-help">{tr("wireHand")} <button type="button" className="sd-linkbtn" onClick={wireAuto}>{tr("wireAuto")}</button></p>
                                )}
                                {tool === "wire" && (
                                  <>
                                    <p className="sd-help" aria-live="polite">{wirePick.length ? tr("wirePicked", { n: wirePick.length }) : tr("h_wire")}</p>
                                    <div className="sd-wire-to" role="group" aria-label={tr("wireTo")}>
                                      {wiring.strings.map((st) => (
                                        <button key={st.no} type="button" className={"sd-str sd-str-btn" + (st.ok === false ? " bad" : "")} style={{ "--c": STRING_COLORS[(st.no - 1) % STRING_COLORS.length] }}
                                          disabled={!wirePick.length} onClick={() => moveWire(st.no)}>S{st.no}<small>{st.n}</small></button>
                                      ))}
                                      <button type="button" className="sd-chip sd-chip-s" disabled={!wirePick.length} onClick={() => moveWire("new")}>{tr("wireNew")}</button>
                                      <button type="button" className="sd-chip sd-chip-s" disabled={!wirePick.length} onClick={() => moveWire(null)}>{tr("wireNone")}</button>
                                      {wirePick.length > 0 && <button type="button" className="sd-chip sd-chip-s" onClick={() => setWirePick([])}>{tr("wireClear")}</button>}
                                    </div>
                                    {wireLabels.length > 1 && wiring.strings.length > 0 && (
                                      <ul className="sd-wire-list">
                                        {wiring.strings.map((st) => (
                                          <li key={st.no}>
                                            <span className="sd-str" style={{ "--c": STRING_COLORS[(st.no - 1) % STRING_COLORS.length] }}>S{st.no}</span>
                                            <span className="sd-wire-n">{st.n} {panelsNoun(st.n, lang)}</span>
                                            <select className="sd-select" value={st.mppt} onChange={(e) => setWireInput(st.no, e.target.value)} aria-label={tr("strInputOf", { n: st.no })}>
                                              {wireLabels.map((l) => <option key={l} value={l}>{tr("colInput")} {l}</option>)}
                                            </select>
                                          </li>
                                        ))}
                                      </ul>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          ) : null}

                  <div className="sd-sub">
                    <div className="sd-sub-h"><h4>{tr("cablesH")}</h4></div>
                    <p className="sd-help">{tr("cablesP")}</p>
                    <div className="sd-seg" role="radiogroup" aria-label={tr("cableKind")}>
                      {["dc", "ac"].map((k) => (
                        <button key={k} type="button" role="radio" aria-checked={cableKind === k} className={cableKind === k ? "on" : ""}
                          onClick={() => { setCableKind(k); if (tool === "cable") api.current.endTool?.(); }}>{tr("cable_" + k)}</button>
                      ))}
                    </div>
                    <button type="button" className={"sd-btn big" + (tool === "cable" ? " on" : " key")} onClick={() => pick("cable")} disabled={!ready}>
                      {tool === "cable"
                        ? <><X size={19} aria-hidden="true" />{tr("drawCancel")}</>
                        : <><Cable size={19} aria-hidden="true" />{tr("addCable")}</>}
                    </button>
                    {shapes.cables.length > 0 && (
                      <ul className="sd-list">
                        {shapes.cables.map((c) => {
                          const r = runs.routes.find((x) => x.id === c.id);
                          return (
                            <li key={c.id} id={"sd-item-" + c.id} className={"sd-row sd-cable" + (selectedId === c.id ? " on" : "")}>
                              <button type="button" className={"sd-row-ic cable " + c.kind} onClick={() => { setSelectedId(c.id); api.current.focusShape?.(c.id); }}
                                aria-label={tr("cable_" + c.kind)}><Cable size={17} aria-hidden="true" /></button>
                              <select className="sd-select" value={c.kind} onChange={(e) => api.current.updateCable?.(c.id, { kind: e.target.value })} aria-label={tr("cableKind")}>
                                {["dc", "ac"].map((k) => <option key={k} value={k}>{tr("cable_" + k)}</option>)}
                              </select>
                              <button type="button" className="sd-ibtn del" onClick={() => api.current.removeShape?.(c.id)}
                                aria-label={tr("del", { name: tr("cable_" + c.kind) })}><Trash2 size={17} /></button>
                              <div className="sd-cable-b">
                                <span className="sd-numwrap">
                                  <label className="sd-note" htmlFor={"sd-drop-" + c.id}>{tr("cableDrop")}</label>
                                  <NumInput id={"sd-drop-" + c.id} className="sd-num" min="0" max="50" step="0.5" value={c.dropM}
                                    onValue={(v) => api.current.updateCable?.(c.id, { dropM: v })} />
                                </span>
                                <b>{tr("cableLen", { m: nf(r?.cableM ?? 0, 1) })}</b>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {shapes.cables.length > 0 && <p className="sd-help">{tr("cableTotal", { dc: nf(runs.dcM, 0), ac: nf(runs.acM, 0), s: nStrings })}</p>}
                  </div>

                  {projectId && (
                    <div className="sd-sub">
                      <div className="sd-sub-h"><h4>{tr("planH")}</h4></div>
                      <p className="sd-help">{tr("planP")}</p>
                      <button type="button" className="sd-btn big" disabled={!hasPlanes || planBusy} aria-busy={planBusy} onClick={openPlan}>
                        <FileText size={19} aria-hidden="true" />{planBusy ? tr("planBusy") : tr("planBtn")}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* the result, always in view */}
            <div className="sd-result" aria-live="polite">
              {closeAsk && roofDiffers && (
                <div className="sd-closeask" role="alert" ref={closeAskRef}>
                  <p>{tr(roofFull ? "askFull" : "askDiff", { np: `${onRoofN} ${panelsNoun(onRoofN, lang)}`, m: offerN })}</p>
                  <div className={!roofFull && (layout?.fitCount ?? 0) >= offerN ? "sd-pair" : undefined}>
                    {!roofFull && (layout?.fitCount ?? 0) >= offerN && <button type="button" className="sd-btn" onClick={placeOffer}>{tr("askPlace", { m: offerN })}</button>}
                    <button type="button" className="sd-btn" onClick={() => onClose?.()}>{tr("askClose")}</button>
                  </div>
                </div>
              )}
              {targetPanels > 0 && (
                <div className="sd-meter" role="img" aria-label={placed > targetPanels ? tr("meterOver", { n: placed, kw: nf(targetKw, 1) }) : placed ? tr("meter", { n: placed, t: targetPanels, kw: nf(targetKw, 1) }) : tr("meterEmpty", { t: targetPanels, kw: nf(targetKw, 1) })}>
                  <div className="sd-meter-bar"><span className={placed >= targetPanels ? "full" : ""} style={{ width: meterPct + "%" }} /></div>
                  <p>{placed > targetPanels ? tr("meterOver", { n: placed, kw: nf(targetKw, 1) }) : placed ? tr("meter", { n: placed, t: targetPanels, kw: nf(targetKw, 1) }) : tr("meterEmpty", { t: targetPanels, kw: nf(targetKw, 1) })}</p>
                </div>
              )}
              {!layout ? (
                <p className="sd-result-empty">{tr("resultEmpty")}</p>
              ) : (
                <>
                  <div className="sd-result-top">
                    <div className="sd-big"><b>{layout.totalCount}</b><span>{panelsNoun(layout.totalCount, lang)}</span></div>
                    <div className="sd-big"><b>{nf(layout.kw, 1)}</b><span>kWp</span></div>
                    {layout.totalCount > 0 && (
                      <span className="sd-use">{tr("roofUse", { used: nf(layout.panelAreaM2, 0), roof: nf(layout.roofAreaM2, 0) })}</span>
                    )}
                  </div>
                  {layout.totalCount === 0 && <p className="sd-warn" role="alert">{tr("noFit")}</p>}
                  {liveBlend.failed > 0 && <p className="sd-warn" role="status">{tr("yieldFailed", { n: liveBlend.failed })}</p>}
                  {fitsAny && shade?.lossPct > 0 && (shadeBusyNow ? <p className="sd-note" role="status">{tr("shadeCounting")}</p>
                    : skyState === "failed" ? <p className="sd-warn" role="status">{tr("shadeNoSky")}</p>
                    : shadeIn > 0 ? <p className="sd-help">{tr("shadeResult", { p: nf(shadeIn, 1) })}</p> : null)}
                  {layout.fitCount > layout.totalCount && layout.totalCount > 0 && <p className="sd-help">{tr("spareLine", { fit: layout.fitCount, free: layout.fitCount - layout.totalCount })}</p>}
                  {/* what the automatic design did, while the roof is as it left it; else what the strings are now */}
                  {autoNoteNow ? (
                    <div className="sd-autonote" role="status">
                      <p className={autoNoteNow.wired === false ? "sd-warn" : autoNoteNow.wired ? "sd-okline" : "sd-help"}>
                        {autoNoteNow.wired === true ? tr("autoDone", { np: `${autoNoteNow.count} ${panelsNoun(autoNoteNow.count, lang)}`, ns: `${autoNoteNow.strings} ${stringsNoun(autoNoteNow.strings, lang)}`, s: autoNoteNow.strings })
                          : autoNoteNow.wired === false ? tr("autoDoneLeft", { np: `${autoNoteNow.count} ${panelsNoun(autoNoteNow.count, lang)}` })
                            : tr("autoDoneNoWire", { np: `${autoNoteNow.count} ${panelsNoun(autoNoteNow.count, lang)}` })}
                      </p>
                      {autoNoteNow.count < Math.min(autoNoteNow.wanted, autoNoteNow.capacity) && (
                        <p className="sd-help">{tr("autoFewer", { k: Math.min(autoNoteNow.wanted, autoNoteNow.capacity) - autoNoteNow.count, m: Math.min(autoNoteNow.wanted, autoNoteNow.capacity), n: autoNoteNow.count })}</p>
                      )}
                      {autoEmpty.small.length > 0 && <p className="sd-help">{tr("autoSmall", { list: autoEmpty.small.join(", "), min: autoNoteNow.min })}</p>}
                      {autoEmpty.inputs.length > 0 && <p className="sd-help">{tr("autoInputs", { list: autoEmpty.inputs.join(", ") })}</p>}
                      {autoNoteNow.capacity < autoNoteNow.wanted ? (
                        <p className="sd-help">{tr("autoShort", { cap: autoNoteNow.capacity, m: autoNoteNow.wanted, n: autoNoteNow.count })}</p>
                      ) : quoteN > 0 && autoNoteNow.count !== quoteN ? (
                        <p className="sd-help">{tr("autoUse", { n: `${autoNoteNow.count} ${panelsNoun(autoNoteNow.count, lang)}` })}</p>
                      ) : null}
                    </div>
                  ) : fitsAny && wiring?.mppts && !wiring.error ? (
                    wiring.leftover.length === 0 && wiring.mppts.length > 0 && wiring.mppts.every((m) => m.ok) && wiring.strings.every((st) => st.ok !== false)
                      ? <p className="sd-okline" role="status">{tr("wireAllOk", { np: `${onRoofN} ${panelsNoun(onRoofN, lang)}`, ns: `${nStrings} ${stringsNoun(nStrings, lang)}`, s: nStrings })}</p>
                      : <p className="sd-warn" role="status">{tr("wireIssues")} <button type="button" className="sd-linkbtn" onClick={() => setStep(4)}>{tr("st4h")}</button></p>
                  ) : null}
                  {quoteResult && (
                    <dl className="sd-metrics">
                      <div><dt>{tr("price")}</dt><dd>{fmtMoney(quoteResult.e.cost)}</dd></div>
                      <div><dt>{tr("payback")}</dt><dd>{yearsLabel(quoteResult.e.payback, lang)}</dd></div>
                      <div><dt>{tr("co2")}</dt><dd>{tr("perYear", { t: nf(co2Year / 1000, 1) })}</dd></div>
                    </dl>
                  )}
                  <button type="button" className="sd-btn primary big sd-apply" disabled={!fitsAny || applying || shadeBusyNow} aria-busy={applying || shadeBusyNow}
                    onClick={() => onApply?.({ ...layout, perPlane: perYield, sides: sidesNow, blend: liveBlend })}>
                    {applying ? tr("applying") : tr("apply", { n: `${layout.totalCount} ${panelsNoun(layout.totalCount, lang)}` })}
                  </button>
                </>
              )}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
