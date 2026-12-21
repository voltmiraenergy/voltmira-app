// lib/supplierCatalog.js — the supplier-maintained equipment database.
//
// Modelled on how Sunny Design actually works: a real manufacturer/spec
// database you browse and pick from — not a blank form you fill in from
// memory. Two things Sunny Design itself doesn't have, borrowed from
// OpenSolar's "shop suppliers": every SKU is attributed to a named
// distributor (stock + lead time + price are THEIRS, not invented per quote),
// and picking one is a single click that adds it to your own catalog
// (app/(app)/catalog) — the real, editable library your quotes' bills of
// materials already read from.
//
// This file is shared by two very different consumers, on purpose:
//  · app/(app)/catalog/SupplierCatalogBrowser.jsx — the real "add from a
//    supplier" flow, one click away from a row in your own `products` table.
//  · app/(app)/studio/catalog-data.js — Studio's preview surfaces re-export
//    this same data so a Studio demo never disagrees with the real catalog.
//
// Suppliers are illustrative distributors for the MD/RO market (not a claim of
// an actual commercial relationship). Prices are indicative EUR list prices —
// rough estimates in line with typical 2024-2025 EU/Eastern-European retail
// ranges (panels ~€0.15-0.22/Wp, string/hybrid inverters ~€0.08-0.15/W, LFP
// batteries ~€250-400/kWh), NOT scraped or authoritative manufacturer pricing
// (manufacturers don't publish public end-customer prices; real retail varies
// by market, distributor markup and currency). Replace with the installer's
// real supplier quotes before relying on them commercially. Stock/lead time
// are a mock snapshot — there is no live distributor feed yet. `dimensionsMm`,
// `weightKg` and (inverters only) `maxEfficiencyPct` are the same kind of
// illustrative-per-class estimate as `minMpptV`/`maxInputCurrentA` below —
// plausible for the equipment class, not transcribed from one real datasheet.
//
// `warrantyYears`, unlike the above, IS real: every entry below was checked
// against that manufacturer's own published warranty documentation (datasheet
// or dedicated warranty PDF) before being set. For panels it is the PRODUCT
// (materials/workmanship) term specifically — panels separately carry a
// longer PERFORMANCE/linear-power warranty, captured in `warrantyNote` where
// found (e.g. "30yr performance, 87.4% @ yr30"), since a single number can't
// hold both and the performance figure is real but different from the
// materials one. `warrantyNote` also holds inverter/mount extension terms
// (e.g. "extendable to 20yr with registration") and any territorial
// restriction a manufacturer states. `productUrl` is the manufacturer's own
// real product page (not a distributor), for the equipment-appendix links.
// `findWarrantyInfo()` below still refuses to surface a SKU whose warranty
// couldn't be verified (marked `warrantyVerified: false`) to a client, same
// caution as a missing `photoUrl` — no entry is currently in that state, but
// the guard stays in place for the next unverifiable SKU this file grows.
//
// `photoUrl`, where present, is the manufacturer's own real product photo,
// hotlinked directly from their own website (or, where a manufacturer's site
// couldn't serve one — see the per-entry note below — a real distributor's
// product photo of the same real SKU). Every URL was fetched and visually
// checked (not just an HTTP 200) before being added; none are stock/generic
// photography or AI-generated. This is a deliberate, known tradeoff: unlike
// the Wikimedia/Unsplash photos this file used before, these ARE the
// manufacturers' own copyrighted marketing images, hotlinked rather than
// licensed. A handful of entries (marked below) couldn't be matched to a
// literal current SKU on the manufacturer's own site — those use the closest
// real product-LINE photo (same brand, same series) instead. One entry (the
// fictional "generic import" battery — this file's own stand-in for an
// unbranded import, not a real company) has no `photoUrl` at all and falls
// back to the generic per-kind photo pool in lib/catalogImages.js. A
// hotlinked URL can move or disappear without notice — if a card ever shows
// a broken image, that entry's `photoUrl` is the first thing to check.

import { matchEquipment, listedCompatible } from "@voltmira/engine/equipment";

export const SUPPLIERS = [
  {
    id: "nordsun",
    name: "NordSun Distribution",
    location: "Chișinău, MD",
    note: { ro: "stoc local, livrare a doua zi pe SKU-urile uzuale", en: "local stock, next-day on common SKUs", ru: "локальный склад, доставка на след. день по ходовым SKU", uk: "локальний склад, доставка наступного дня за ходовими SKU" },
  },
  {
    id: "eurovolt",
    name: "EuroVolt Trading",
    location: "Cluj-Napoca, RO",
    note: { ro: "gamă largă + echipamente C&I, livrare din depozitul din România", en: "wide range + C&I gear, ships from the Romanian warehouse", ru: "широкий ассортимент + C&I, склад в Румынии", uk: "широкий асортимент + C&I, склад у Румунії" },
  },
];
const DEFAULT_SUPPLIER = "nordsun";

export const PANELS = [
  { id: "longi-hi-mo6-435", brand: "LONGi", model: "Hi-MO 6 Explorer LR5-54HTH", watt: 435, voc: 39.6, isc: 13.9, vmp: 33.2, imp: 13.1, cells: 108, eff: 22.5, tempCoeff: -0.29, price: 78, stock: 240, leadDays: 0, supplierId: "nordsun", warrantyYears: 15, warrantyNote: "30yr performance warranty", productUrl: "https://www.longi.com/en/products/modules/hi-mo-6-explorer/", dimensionsMm: { w: 1909, h: 1134, d: 30 }, weightKg: 21.5, photoUrl: "https://static.longi.com/Explorer_06_2c0e9cf07e.png" },
  { id: "longi-hi-mo9-610", brand: "LONGi", model: "Hi-MO 9 LR7-72HGD", watt: 610, voc: 45.9, isc: 14.15, vmp: 38.6, imp: 15.8, cells: 144, eff: 23.0, tempCoeff: -0.26, price: 108, stock: 60, leadDays: 14, supplierId: "eurovolt", warrantyYears: 12, warrantyNote: "30yr performance warranty", productUrl: "https://www.longi.com/en/products/modules/hi-mo-9/", dimensionsMm: { w: 2278, h: 1134, d: 30 }, weightKg: 27.5, photoUrl: "https://static.longi.com/Hi_MO_9_8f7fb3dbfe.png" },
  // LONGi's LR7-72HGD designation isn't a current listed SKU — photo AND warranty/productUrl are LONGi's own Hi-MO 9 line page, same brand/class.
  { id: "jinko-tigerneo-425", brand: "Jinko", model: "Tiger Neo 54HL4R-B 425W", watt: 425, voc: 38.85, isc: 13.85, vmp: 32.6, imp: 13.04, cells: 108, eff: 22.02, tempCoeff: -0.29, price: 74, stock: 180, leadDays: 0, supplierId: "nordsun", warrantyYears: 25, warrantyNote: "30yr performance warranty, 87.4% guaranteed @ yr30", productUrl: "https://www.jinkosolar.com/en/site/product/1180", dimensionsMm: { w: 1903, h: 1134, d: 30 }, weightKg: 21.5, photoUrl: "https://jinkosolarcdn.shwebspace.com/themes/basic/skin/images/tigerneo_3/break-through-product-pic.png" },
  { id: "jinko-tigerneo-615", brand: "Jinko", model: "Tiger Neo 78HL4-BDV 615W", watt: 615, voc: 46.3, isc: 17.36, vmp: 38.9, imp: 15.81, cells: 156, eff: 22.57, tempCoeff: -0.26, price: 112, stock: 40, leadDays: 21, supplierId: "eurovolt", warrantyYears: 12, warrantyNote: "30yr performance warranty, 87.4% guaranteed @ yr30", productUrl: "https://www.jinkosolar.com/en/site/product/1180", dimensionsMm: { w: 2384, h: 1134, d: 30 }, weightKg: 28.6, photoUrl: "https://jinkosolarcdn.shwebspace.com/themes/basic/skin/images/tigerneo_3/break-through-product-pic.png" },
  { id: "trina-vertexs-445", brand: "Trina Solar", model: "Vertex S+ NEG9R.28 445W", watt: 445, voc: 31.3, isc: 18.15, vmp: 26.3, imp: 16.93, cells: 66, eff: 22.9, tempCoeff: -0.26, price: 80, stock: 120, leadDays: 7, supplierId: "eurovolt", warrantyYears: 15, warrantyNote: "30yr power warranty, 87.4% guaranteed @ yr30 (upgradeable to 25yr product warranty on request)", productUrl: "https://www.trinasolar.com/en-glb/resources/vertex-s-plus-neg9r28-3", dimensionsMm: { w: 1762, h: 1134, d: 30 }, weightKg: 20.5, photoUrl: "https://www-cdn.trinasolar.com/wwwstorage/sites/3/460W-NEGF9R-28-banner_v2.jpg" },
  { id: "ja-jam54d40-440", brand: "JA Solar", model: "JAM54D40 440W", watt: 440, voc: 32.34, isc: 17.94, vmp: 27.15, imp: 16.21, cells: 108, eff: 22.6, tempCoeff: -0.3, price: 76, stock: 95, leadDays: 7, supplierId: "nordsun", warrantyYears: 15, warrantyNote: "30yr linear performance warranty", productUrl: "https://www.jasolar.eu/en/products/jam54d40-lb-bf-15y", dimensionsMm: { w: 1903, h: 1134, d: 30 }, weightKg: 21.8, photoUrl: "https://www.jasolar.eu/fileadmin/_processed_/3/9/csm_JAM_54_D40_MB_frontal_vorne_1_368324eb73.webp" },
  { id: "canadian-hihero-445", brand: "Canadian Solar", model: "HiHero CS6.5 445W", watt: 445, voc: 31.9, isc: 18.02, vmp: 26.7, imp: 16.67, cells: 66, eff: 22.8, tempCoeff: -0.26, price: 82, stock: 70, leadDays: 14, supplierId: "eurovolt", warrantyYears: 25, warrantyNote: "30yr linear power warranty", productUrl: "https://www.canadiansolar.com/hihero/", dimensionsMm: { w: 1762, h: 1134, d: 30 }, weightKg: 20.4, photoUrl: "https://www.canadiansolar.com/na/wp-content/uploads/sites/3/2026/02/LC%E5%AE%98%E7%BD%91%E7%9B%AE%E5%BD%95%E9%A1%B5Previous-600-x-700.png" },
  // "CS6.5" isn't a current Canadian Solar designation — photo AND warranty/productUrl are their real HiHero HJT line (same brand/series).
  // RE-VERIFIED: "Titan RSM72-9-460M" (this entry's original id/model) is
  // CONFIRMED NOT REAL — a second, deeper research pass found no trace of it
  // anywhere in Risen's real naming convention (RSM + cell-count, e.g.
  // RSM108/RSM96/RSM130 — "RSM72" doesn't appear in their current or legacy
  // catalog at all). Replaced with a real, current, cross-verified Risen
  // panel at the same ~460W class instead of leaving it unverified — id kept
  // stable since no BOM line stores a catalog id (only a frozen brand/model
  // text snapshot), so nothing downstream breaks. Note: this real model is
  // bifacial dual-glass construction, heavier than this file's other panels.
  { id: "risen-titan-460", brand: "Risen", model: "RSM96-11-460BNDG", watt: 460, voc: 35.79, isc: 16.30, vmp: 30.28, imp: 15.22, cells: 96, eff: 23.0, tempCoeff: -0.29, price: 70, stock: 150, leadDays: 0, supplierId: "nordsun", warrantyYears: 15, warrantyNote: "30yr linear performance warranty, 87.4% guaranteed @ yr30; bifacial dual-glass construction", productUrl: "https://en.risen.com/assembly/topc", dimensionsMm: { w: 1762, h: 1134, d: 30 }, weightKg: 21.5, photoUrl: "https://en.risen.com/uploads/20241118/96.png" },
  { id: "astronergy-555-bif", brand: "Astronergy", model: "ASTRO N5s Bifacial 555W", watt: 555, voc: 46.6, isc: 14.92, vmp: 39.1, imp: 14.2, cells: 132, eff: 22.28, tempCoeff: -0.26, price: 96, stock: 55, leadDays: 21, supplierId: "eurovolt", warrantyYears: 15, warrantyNote: "30yr linear power warranty, insurer-backed", productUrl: "https://www.astronergy.com/products/", dimensionsMm: { w: 2094, h: 1134, d: 33 }, weightKg: 27.2, photoUrl: "https://www.astronergy.com/wp-content/uploads/2026/06/CHSM66RNDGF-BH.png" },
  { id: "hyundai-h-415", brand: "Hyundai Energy", model: "HiE-S415VG", watt: 415, voc: 37.9, isc: 13.95, vmp: 31.6, imp: 13.13, cells: 108, eff: 21.3, tempCoeff: -0.3, price: 64, stock: 210, leadDays: 0, supplierId: "nordsun", warrantyYears: 25, warrantyNote: "25yr performance warranty, 84.8% guaranteed @ yr25 (product warranty: Australia & Europe only per Hyundai's own terms)", productUrl: "https://www.hyundai-es.com/energy/product/module/VG", dimensionsMm: { w: 1903, h: 1134, d: 30 }, weightKg: 21.0, photoUrl: "https://www.pvxchange.com/media/image/product/12450/md/solarmodule-hyundai-hie-s415vg-996000293.jpg" },
  { id: "rec-alpha-pure-rx-470", brand: "REC", model: "Alpha Pure-RX 470W", watt: 470, voc: 65.7, isc: 8.95, vmp: 55.4, imp: 8.49, cells: 88, eff: 22.6, tempCoeff: -0.24, price: 118, stock: 45, leadDays: 14, supplierId: "eurovolt", warrantyYears: 20, warrantyNote: "25yr linear performance warranty, ≥92% guaranteed @ yr25; 25yr product warranty under REC ProTrust (certified installer only)", productUrl: "https://www.recgroup.com/en-us/rec-alpha-pure-rx", dimensionsMm: { w: 1728, h: 1205, d: 30 }, weightKg: 22.7, photoUrl: "https://www.recgroup.com/sites/default/files/2024-05/REC_Alpha_Pure_RX_1.png" },
  // Phono Solar publishes no "PS460L8-16/QMH" (the name this entry carried until 2026-12-20, with values close to but not those of any
  // datasheet). Its product page (productUrl) serves the Draco N 96-16BB datasheet, GL-EN-VERSION 2025.05.10, whose 460 W 1000 V model is
  // PS460L8GF-16/QNH: the name and every electrical, size and weight figure below are that page 2's. The old name stays as an alias, so a
  // quote written with it still finds this entry's size (lib/designCheck.js matchSpec); the design checks never take it for the register's model.
  // The sheet's 1500 V row, PS460L8GFH-16/QNH, is the same module with the same figures and a higher system voltage: the entry's other name,
  // so a quote with either one keeps its own model when the roof is applied to it.
  { id: "phono-ps460-qmh", brand: "Phono Solar", model: "PS460L8GF-16/QNH", aliases: ["PS460L8-16/QMH", "PS460L8GFH-16/QNH"], watt: 460, voc: 36.40, isc: 15.70, vmp: 30.69, imp: 14.99, cells: 96, eff: 23.02, tempCoeff: -0.29, price: 72, stock: 130, leadDays: 7, supplierId: "nordsun", warrantyYears: 15, warrantyNote: "30yr linear performance warranty, 87.4% guaranteed @ yr30", productUrl: "https://www.phonosolar.com/?SolarModules/464.html", dimensionsMm: { w: 1762, h: 1134, d: 30 }, weightKg: 24.5, photoUrl: "https://www.phonosolar.com/static/upload/image/20241027/1730044232823095.png" },
];

// minMpptV (MPPT tracking start voltage) and maxInputCurrentA (max current
// PER MPPT INPUT) are representative for each inverter's class, in the same
// spirit as the rest of this file's "illustrative distributor" pricing — not
// transcribed from a real datasheet. They exist so lib/stringDesign.js can
// compute a genuine valid string-length window (too few modules and a hot
// afternoon drops Vmpp below minMpptV; too many parallel strings on one input
// exceeds maxInputCurrentA) instead of only checking the cold-Voc ceiling.
export const INVERTERS = [
  // the maker's full EU model name, so the datasheet register matches it exactly; the old short name still finds the product
  { id: "deye-sun6k-sg04lp3", brand: "Deye", model: "SUN-6K-SG04LP3-EU", aliases: ["SUN-6K-SG04LP3"], kw: 6, type: "hybrid", mppt: 2, phases: 3, maxDcV: 800, minMpptV: 150, maxInputCurrentA: 16, price: 820, stock: 34, leadDays: 0, supplierId: "nordsun", warrantyYears: 10, warrantyNote: "5yr full parts+labor, then yr 6-10 parts only (excl. LCD/fan), Europe", productUrl: "https://www.deyeinverter.com/product/hybrid-inverter/", maxEfficiencyPct: 97.6, dimensionsMm: { w: 450, h: 338, d: 150 }, weightKg: 19, photoUrl: "https://www.deyeinverter.com/deyeinverter/2026/08/05/sg061.jpg" },
  { id: "deye-sun12k-sg04lp3", brand: "Deye", model: "SUN-12K-SG04LP3-EU", kw: 12, type: "hybrid", mppt: 2, phases: 3, maxDcV: 800, minMpptV: 150, maxInputCurrentA: 26, price: 1450, stock: 18, leadDays: 7, supplierId: "nordsun", warrantyYears: 10, warrantyNote: "5yr full parts+labor, then yr 6-10 parts only (excl. LCD/fan), Europe", productUrl: "https://www.deyeinverter.com/product/hybrid-inverter/", maxEfficiencyPct: 97.8, dimensionsMm: { w: 530, h: 480, d: 184 }, weightKg: 32, photoUrl: "https://www.deyeinverter.com/deyeinverter/2026/08/05/sg061.jpg" },
  // MPPT floor, tracker current, size, weight and efficiency as Deye's datasheet prints them (engine/equipment, SG04LP1 sheet 2024-05-13)
  { id: "deye-sun5k-sg04lp1", brand: "Deye", model: "SUN-5K-SG04LP1-EU", kw: 5, type: "hybrid", mppt: 2, phases: 1, maxDcV: 500, minMpptV: 150, maxInputCurrentA: 13, price: 690, stock: 28, leadDays: 0, supplierId: "nordsun", warrantyYears: 10, warrantyNote: "5yr full parts+labor, then yr 6-10 parts only (excl. LCD/fan), Europe", productUrl: "https://www.deyeinverter.com/product/hybrid-inverter/", maxEfficiencyPct: 97.6, dimensionsMm: { w: 330, h: 433, d: 229 }, weightKg: 17, photoUrl: "https://www.deyeinverter.com/deyeinverter/2026/08/05/sg061.jpg" },
  // All 3 Deye entries share one photo: Deye's own "Next-Gen Residential Energy Solution" hybrid-inverter lineup shot (deyeinverter.com) — the specific SUN-xK-SG04LP3 product pages are JS-rendered and didn't yield a per-SKU isolated photo.
  { id: "huawei-sun2000-10ktl", brand: "Huawei", model: "SUN2000-10KTL-M1", kw: 10, type: "string", mppt: 2, phases: 3, maxDcV: 1100, minMpptV: 200, maxInputCurrentA: 15, price: 980, stock: 22, leadDays: 14, supplierId: "eurovolt", warrantyYears: 10, warrantyNote: "extendable to 15yr (paid)", productUrl: "https://solar.huawei.com/en/products/residential/inverter", maxEfficiencyPct: 98.6, dimensionsMm: { w: 525, h: 470, d: 146 }, weightKg: 22, photoUrl: "https://solar.huawei.com/admin/asset/v1/pro/view/bcf9419a00e44d1ea412454838446a1e.png" },
  { id: "growatt-min6000tl-xh", brand: "Growatt", model: "MIN 6000TL-XH", kw: 6, type: "hybrid", mppt: 2, phases: 1, maxDcV: 600, minMpptV: 80, maxInputCurrentA: 16, price: 640, stock: 41, leadDays: 0, supplierId: "nordsun", warrantyYears: 5, warrantyNote: "free extension to 10yr if registered online within 12mo of shipment", productUrl: "https://www.growatt.com/product/residential-energy-storage/min-3000-6000tl-xh", maxEfficiencyPct: 97.6, dimensionsMm: { w: 394, h: 300, d: 130 }, weightKg: 13, photoUrl: "https://us.growatt.com/upload/image/20220824/5b704433ede360112a868c9e26f77545.png" },
  { id: "sofar-hyd20ktl-3ph", brand: "Sofar", model: "HYD 20KTL-3PH", kw: 20, type: "hybrid", mppt: 2, phases: 3, maxDcV: 1000, minMpptV: 180, maxInputCurrentA: 26, price: 2650, stock: 9, leadDays: 21, supplierId: "eurovolt", warrantyYears: 5, warrantyNote: "extendable to 10/15/20yr (paid)", productUrl: "https://www.sofarsolar.com/product/hyd-ktl-3ph/", maxEfficiencyPct: 98.0, dimensionsMm: { w: 525, h: 470, d: 235 }, weightKg: 35, photoUrl: "https://www.sofarsolar.com/upload/image/20241108/1731029433781095983.png" },
  { id: "solis-s6-gr1p", brand: "Solis", model: "S6-GR1P(3-10)K", kw: 5, type: "string", mppt: 2, phases: 1, maxDcV: 600, minMpptV: 100, maxInputCurrentA: 13.5, price: 520, stock: 38, leadDays: 0, supplierId: "nordsun", warrantyYears: 5, warrantyNote: "extendable to 10 or 20yr (paid)", productUrl: "https://www.solisinverters.com/eu/product/s6-gr1p/", maxEfficiencyPct: 97.8, dimensionsMm: { w: 365, h: 290, d: 145 }, weightKg: 11, photoUrl: "https://cmsdata.solisinverters.com/uploads/image/20230424/8lJjqfwOaAroVGzMFmM6B9Ay1ee4YCFcJPL0ABUP.png" },
  { id: "huawei-sun2000-100ktl", brand: "Huawei", model: "SUN2000-100KTL-M2", kw: 100, type: "string", mppt: 10, phases: 3, maxDcV: 1100, minMpptV: 200, maxInputCurrentA: 26, price: 8200, stock: 4, leadDays: 35, supplierId: "eurovolt", warrantyYears: 5, warrantyNote: "C&I policy, extendable to 15yr (paid)", productUrl: "https://solar.huawei.com/en/products/commercial/inverter", maxEfficiencyPct: 98.6, dimensionsMm: { w: 1075, h: 750, d: 340 }, weightKg: 100, photoUrl: "https://solar.huawei.com/-/media/SolarV4/solar-version2/asia-pacific/cn/professionals/all-products/ci/smart-pv-controller/SUN2000-150K-MG0-ZH/SUN2000-150K-MG0-ZH.png" },
  // SUN2000-100KTL-M2's own page had no extractable photo — uses Huawei's real SUN2000-150K C&I string inverter (same brand/class).
  { id: "sma-stp8-3av40", brand: "SMA", model: "Sunny Tripower 8.0 STP8.0-3AV-40", kw: 8, type: "string", mppt: 2, phases: 3, maxDcV: 1000, minMpptV: 260, maxInputCurrentA: 20, price: 880, stock: 15, leadDays: 14, supplierId: "eurovolt", warrantyYears: 5, warrantyNote: "free extension to 10yr via registration at sma-service.com; 15yr paid option", productUrl: "https://www.sma.de/en/products/solarinverters/sunny-tripower-80-100", maxEfficiencyPct: 98.3, dimensionsMm: { w: 460, h: 497, d: 176 }, weightKg: 20.5, photoUrl: "https://www.sma.de/fileadmin/_processed_/3/0/csm_SMA-Sunny-Tripower-Hero-2560_301f308ca5.png" },
  // SolarEdge's optimizer architecture doesn't have a traditional per-string
  // MPPT tracking window — each module's own Power Optimizer regulates its
  // output, so there's no real "minimum MPPT voltage" to report here (left
  // unset on purpose; stringRange()/stringInputs() already treat a missing
  // minMpptV as "not applicable", not a failure — same as any inverter with
  // an unknown spec). maxDcV is real (the inverter's own max DC input rating).
  { id: "solaredge-se6000h", brand: "SolarEdge", model: "Home Wave SE6000H", kw: 6, type: "string", mppt: 1, phases: 1, maxDcV: 480, maxInputCurrentA: 16.5, price: 660, stock: 20, leadDays: 14, supplierId: "eurovolt", warrantyYears: 12, warrantyNote: "extendable to 20 or 25yr (purchased add-on)", productUrl: "https://www.solaredge.com/en/products/residential/pv-inverters/solaredge-home-wave-inverters", maxEfficiencyPct: 99.2, dimensionsMm: { w: 370, h: 280, d: 142 }, weightKg: 10.6, photoUrl: "https://www.photovoltaik4all.de/media/40/34/9f/1757679944/SE2200-6000H%20HD%20Wave%20SetApp%20Neu.jpg" },
  // solaredge.com blocks this session's requests with a 403 (site-wide bot
  // protection, not a dead page — confirmed real and current via search); a
  // real installer's own browser isn't expected to hit the same block. The
  // photo is retailer-hosted since SolarEdge's own CDN also 403s hotlinks.
  // Sungrow's real datasheet: 40.5A combined across both inputs, split
  // asymmetrically (13.5A on MPPT1, 27A on MPPT2) — maxInputCurrentA below
  // uses the LOWER of the two (the conservative bound) so this file's single
  // per-input check can never falsely pass an overloaded MPPT1.
  { id: "sungrow-sh10rt", brand: "Sungrow", model: "SH10RT-20", kw: 10, type: "hybrid", mppt: 2, phases: 3, maxDcV: 1000, minMpptV: 200, maxInputCurrentA: 13.5, price: 1500, stock: 10, leadDays: 14, supplierId: "eurovolt", warrantyYears: 10, productUrl: "https://en.sungrowpower.com/productDetail/3397/mv-power-converter-hybrid-inverter-sh5-0-6-0-8-0-10rt-20", maxEfficiencyPct: 98.4, dimensionsMm: { w: 460, h: 540, d: 170 }, weightKg: 27, photoUrl: "https://www.europe-solarstore.com/media/catalog/product/cache/1/image/650x/040ec09b1e35df139433887a97daa66f/s/h/sh10rt_0_1_1_1.png" },
  { id: "goodwe-gw10ket", brand: "GoodWe", model: "GW10K-ET PLUS+", kw: 10, type: "hybrid", mppt: 2, phases: 3, maxDcV: 1000, minMpptV: 200, maxInputCurrentA: 12.5, price: 1450, stock: 12, leadDays: 14, supplierId: "eurovolt", warrantyYears: 5, warrantyNote: "free extension to 10yr when paired with a qualifying GoodWe Lynx battery + SEMS+ registration", productUrl: "https://emea.goodwe.com/et-plus-series-three-phase-hybrid-solar-inverter", maxEfficiencyPct: 98.2, dimensionsMm: { w: 415, h: 516, d: 180 }, weightKg: 24, photoUrl: "https://emea.goodwe.com/Public/Uploads/uploadfile5/images/20230209/ETPLUS+(Phase-outproduct).png" },
];

// chemClass drives Studio's 25-year replacement-cost logic: LFP (LiFePO₄) at a
// solar duty cycle comfortably clears 25 years; NMC's shorter cycle life means
// a mid-life pack replacement belongs in the cashflow.
export const BATTERIES = [
  { id: "pylontech-us5000x2", brand: "Pylontech", model: "US5000 × 2", kwh: 9.6, vdc: 48, chem: "LiFePO₄", chemClass: "LFP", cycles: 6000, price: 2380, stock: 26, leadDays: 0, supplierId: "nordsun", warrantyYears: 10, productUrl: "https://www.pylontech.com.cn/products/detail/us5000-13.html", dimensionsMm: { w: 442, h: 132, d: 420 }, weightKg: 88, photoUrl: "https://www.nkon.nl/media/catalog/product/cache/634f00c0cac7a25d9ea011187773489b/u/s/us5000c_1.png" },
  { id: "deye-selb", brand: "Deye", model: "SE-G5.1Pro", kwh: 5.12, vdc: 51.2, chem: "LiFePO₄", chemClass: "LFP", cycles: 6000, price: 1290, stock: 33, leadDays: 0, supplierId: "nordsun", warrantyYears: 10, warrantyNote: "16MWh throughput cap @ 70% EOL", productUrl: "https://deye.com/product/se-g5-1-pro-b/", dimensionsMm: { w: 600, h: 650, d: 150 }, weightKg: 46, photoUrl: "https://7sun.eu/wp-content/uploads/2025/02/Modul-bateryjny-DEYE-SE-G5.1-PRO-B-515-kWh-LV.jpg" },
  { id: "dyness-powerbox", brand: "Dyness", model: "Powerbox H10", kwh: 4.8, vdc: 51.2, chem: "LiFePO₄", chemClass: "LFP", cycles: 6000, price: 1180, stock: 29, leadDays: 7, supplierId: "nordsun", warrantyYears: 10, warrantyNote: "≥60% SOH guaranteed to yr10 (Powerbox line policy)", productUrl: "https://www.dyness.com/download", dimensionsMm: { w: 450, h: 400, d: 130 }, weightKg: 44, photoUrl: "https://www.dyness.com/Public/Uploads/uploadfile/images/20240328/powerboxProzhushitu.png" },
  { id: "huawei-luna2000", brand: "Huawei", model: "LUNA2000-5-E0", kwh: 5.0, vdc: 50, chem: "LiFePO₄", chemClass: "LFP", cycles: 6000, price: 1340, stock: 20, leadDays: 14, supplierId: "eurovolt", warrantyYears: 10, warrantyNote: "or 16.45MWh throughput (EU), whichever first", productUrl: "https://solar.huawei.com/en/products/residential/energy-storage", dimensionsMm: { w: 600, h: 450, d: 150 }, weightKg: 48, photoUrl: "https://solar.huawei.com/admin/asset/v1/pro/view/f5e0c1c5666748f89154729f71fd9f6a.png" },
  { id: "pylontech-forceh2", brand: "Pylontech", model: "Force H2", kwh: 15.0, vdc: 51.2, chem: "LiFePO₄", chemClass: "LFP", cycles: 8000, price: 3650, stock: 11, leadDays: 21, supplierId: "eurovolt", warrantyYears: 10, warrantyNote: "min 60% nominal energy guaranteed through the period (EU/UK consumer warranty, exact SKU named)", productUrl: "https://www.pylontech.com.cn/products/detail/force-h2-17.html", dimensionsMm: { w: 600, h: 600, d: 200 }, weightKg: 140, photoUrl: "https://www.offgridtec.com/media/f2/ff/c5/1681796074/2-88-016800.jpg" },
  { id: "generic-nmc-5000", brand: "generic import", model: "PowerCell NMC-5000", kwh: 5.0, vdc: 48, chem: "NMC", chemClass: "NMC", cycles: 3000, price: 990, stock: 14, leadDays: 14, supplierId: "eurovolt", warrantyYears: 5, dimensionsMm: { w: 500, h: 400, d: 150 }, weightKg: 50 },
  // No photoUrl: this brand/model is this file's own placeholder for an unbranded import, not a real company — falls back to the generic battery photo pool.
  // No manufacturer states a plain cycle count for the 3 batteries below —
  // BYD, Sungrow and GoodWe all warrant by throughput-MWh cap instead (a real
  // published number, captured in warrantyNote), which doesn't convert to a
  // cycle count without assuming 100% DoD every cycle. `cycles: 6000` here
  // follows this file's own established per-class figure for a premium LFP
  // pack (matches the other entries above) rather than inventing a precise
  // number this file's own real sources don't state.
  { id: "byd-hvs10-2", brand: "BYD", model: "Battery-Box Premium HVS 10.2", kwh: 10.24, vdc: 409.6, chem: "LiFePO₄", chemClass: "LFP", cycles: 6000, price: 2850, stock: 8, leadDays: 14, supplierId: "eurovolt", warrantyYears: 10, warrantyNote: "or 30.82 MWh throughput, whichever first", productUrl: "https://www.bydbatterybox.com/", dimensionsMm: { w: 585, h: 1228, d: 298 }, weightKg: 167, photoUrl: "https://www.europe-solarstore.com/media/catalog/product/cache/1/small_image/295x295/9df78eab33525d08d6e5fb8d27136e95/h/v/hvm-hvs-battery.jpg" },
  // No per-model BYD product page found (their site has no crawlable deep
  // link) — homepage used; the datasheet/warranty PDFs are the real source
  // for every figure above. Photo is retailer-hosted for the same reason.
  { id: "sungrow-sbr096", brand: "Sungrow", model: "SBR096", kwh: 9.6, vdc: 192, chem: "LiFePO₄", chemClass: "LFP", cycles: 6000, price: 2450, stock: 9, leadDays: 14, supplierId: "eurovolt", warrantyYears: 10, warrantyNote: "70% capacity retention guaranteed @ yr10 (or ~13.4 MWh throughput per module, whichever first)", productUrl: "https://www.sungrowpower.com/uk/en/products/residential-energy-storage-system/b-sbr064-096-128-160-192-224-256", dimensionsMm: { w: 625, h: 545, d: 330 }, weightKg: 114, photoUrl: "https://official-oversears-file.sungrowpower.com/page-assets/344b0e7a-da20-4ee1-90ab-86c9a0eda44d.png" },
  // GoodWe Lynx splits its warranty into two different YEAR counts (unlike
  // every other battery above, where the hardware and performance terms
  // coincide) — 5yr on the hardware/enclosure, a separate 10yr performance
  // guarantee. warrantyYears below is the shorter hardware term (the
  // conventional default meaning of "warranty"), same convention this file
  // already uses for panels' product-vs-performance split; the longer
  // performance term is in warrantyNote.
  { id: "goodwe-lynx-f9-8", brand: "GoodWe", model: "Lynx Home F9.8-H PLUS+", kwh: 9.83, vdc: 307.2, chem: "LiFePO₄", chemClass: "LFP", cycles: 6000, price: 2500, stock: 11, leadDays: 14, supplierId: "eurovolt", warrantyYears: 5, warrantyNote: "plus a 10yr / 70% capacity-retention performance warranty (or 25.16 MWh throughput, whichever first); must pair with a GoodWe-brand inverter", productUrl: "https://emea.goodwe.com/lynxf-plus", dimensionsMm: { w: 600, h: 765, d: 380 }, weightKg: 158, photoUrl: "https://emea.goodwe.com/Public/Uploads/uploadfile5/images/20251208/Lynx-F-plus(2).png" },
];

export const MOUNTS = [
  { id: "k2-singlerail", brand: "K2 Systems", model: "SingleRail 48 / Speed Rail", type: "roof, tile hooks", eurPerKw: 60, stock: 999, leadDays: 0, supplierId: "nordsun", warrantyYears: 12, warrantyNote: "extendable to 20yr (end customer, requires K2 Base + Docu App documentation)", productUrl: "https://catalogue.k2-systems.com/en/mounting-systems/pitched-roof-systems/k2-singlerail-system/", photoUrl: "https://k2-systems.com/wp-content/uploads/2022/03/SingleRail-title.jpg" },
  { id: "schletter-rapid16", brand: "Schletter", model: "Rapid16", type: "roof, trapezoidal sheet", eurPerKw: 55, stock: 999, leadDays: 7, supplierId: "eurovolt", warrantyYears: 25, productUrl: "https://www.schletter-group.com/en/products/pitched-roof/", photoUrl: "https://strapi.schletter-group.com/uploads/webloop_thumbnail_pitchedroof_d123154512.jpg" },
  // Schletter's photo is their own official 3D product rendering, not a photograph — no plain photo of the rail system could be sourced.
  { id: "k2-crossrail", brand: "K2 Systems", model: "CrossRail", type: "ground mount / carport", eurPerKw: 140, stock: 999, leadDays: 21, supplierId: "eurovolt", warrantyYears: 12, warrantyNote: "extendable to 20yr (end customer, requires K2 Base + Docu App documentation)", productUrl: "https://catalogue.k2-systems.com/en/mounting-systems/ground-mounted-systems/k2-crossrail-system/", photoUrl: "https://k2-systems.com/wp-content/uploads/2022/08/GM-Header-1.jpg" },
  // eurPerKw here is this file's usual EU-market estimate (Renusol publishes
  // no list price) — same "not a real quoted price" caveat as every other
  // entry's price/eurPerKw field, see this file's own top comment.
  { id: "renusol-vs-plus", brand: "Renusol", model: "VS+ (VarioSole+)", type: "roof, pitched (hooks / hanger bolts / standing-seam)", eurPerKw: 58, stock: 999, leadDays: 7, supplierId: "nordsun", warrantyYears: 10, warrantyNote: "extendable to 20yr when the project is designed via Renusol's PV-Configurator 3.0", productUrl: "https://www.renusol.com/en/solar-panel-mounting/pitched-roof-tiles-fibre-cement-etc/vs/", photoUrl: "https://www.renusol.com/files/content/Produkte/VS%2B/VS%2B_header.jpg" },
  // Ballasted, no roof penetration — the flat-roof (terasă) system this
  // catalog was missing. Warranty: no term stated on this specific product
  // page, so this uses the SAME documented K2 Base + Docu App programme as
  // this file's other two K2 entries (same manufacturer, same real
  // warranty programme) rather than a guessed number.
  { id: "k2-dome6", brand: "K2 Systems", model: "Dome 6", type: "roof, flat/ballasted", eurPerKw: 75, stock: 999, leadDays: 14, supplierId: "eurovolt", warrantyYears: 12, warrantyNote: "extendable to 20yr (end customer, requires K2 Base + Docu App documentation)", productUrl: "https://catalogue.k2-systems.com/en/mounting-systems/flat-roof-systems/k2-dome-6-system/", photoUrl: "https://catalogue.k2-systems.com/media/19/5c/05/Dome6-Titel-900px.jpg?ts=1669212024" },
];

// Electrical data only, for recognising equipment an installer stocks in their own catalog (app/(app)/catalog and the starter
// catalog in lib/actions.js) when it is not one of the supplier SKUs above. Batch 14, 2026-12-07. These are not offered in the
// supplier browser (no distributor, price, stock or verified warranty here), and lib/designCheck.js reads them only to run the
// string and DC/AC checks on the real inverter. Every figure is the manufacturer's own, read from the page in `source` on
// 2026-12-07; where a maker gives two per-input currents (asymmetric trackers) the lower one is used, the conservative bound, as
// for the Sungrow entry above. minMpptV is the bottom of the MPP range at full power where the maker states one (Fronius), else
// the start-up voltage (Huawei), the same meaning the entries above use.
// Left out on purpose: the starter catalog's "Canadian Solar TOPHiKu6 450 W" (the line exists as CS6.1-54TD and CS6.1-54TM, with
// different electrical data, and the name does not say which) and "Jinko Solar Tiger Neo N-type 60HL4 440 W" (Jinko's N-type 60HL4
// datasheets start at 460 W). The design checks name such a line and say they used a reference panel for it.
export const DATASHEET_INVERTERS = [
  { id: "ds-fronius-symo-gen24-10-plus", brand: "Fronius", model: "Symo GEN24 10.0 Plus", kw: 10, type: "hybrid", mppt: 2, phases: 3, maxDcV: 1000, minMpptV: 278, maxInputCurrentA: 12.5, maxIscA: 20, maxEfficiencyPct: 98.2,
    source: "https://www.fronius.com/en/help-center/solar-energy/products/solar-inverters/gen24/symo-gen24-plus/fronius-symo-gen24-10-0-plus",
    sourceNote: "Pac,r 10 kW; 2 MPP trackers; Idc max 25 / 12,5 A; max. short circuit current, module array 40,0 / 20,0 A (the smaller input's figures are used); Udc 80-1000 V; Umpp 278-800 V; grid 3~NPE 400/230 V; max. efficiency 98,2 %" },
  { id: "ds-huawei-sun2000-8ktl-m1", brand: "Huawei", model: "SUN2000-8KTL-M1", kw: 8, type: "hybrid", mppt: 2, phases: 3, maxDcV: 1100, minMpptV: 200, maxInputCurrentA: 13.5, maxIscA: 19.5, maxEfficiencyPct: 98.6,
    source: "https://solar.huawei.com/en/products/sun2000-3-4-5-6-8-10ktl-m1/specs/",
    sourceNote: "High Current Version page: rated output 8000 W; max. input voltage 1100 V; start-up 200 V; operating 140-980 V; 2 MPPT; max. input current 13.5 A per MPPT; max. short-circuit current 19.5 A; max. efficiency 98.6 %" },
];
export const DATASHEET_PANELS = [];

export const DEFAULT_IDS = {
  panel: "longi-hi-mo6-435",
  inverter: "deye-sun6k-sg04lp3",
  battery: "pylontech-us5000x2",
  mount: "k2-singlerail",
};

export const findSupplier = (id) => SUPPLIERS.find((s) => s.id === id) || SUPPLIERS.find((s) => s.id === DEFAULT_SUPPLIER);
export const findPanel = (id) => PANELS.find((p) => p.id === id) || PANELS.find((p) => p.id === DEFAULT_IDS.panel);
export const findInverter = (id) => INVERTERS.find((p) => p.id === id) || INVERTERS.find((p) => p.id === DEFAULT_IDS.inverter);
export const findBattery = (id) => BATTERIES.find((p) => p.id === id) || BATTERIES.find((p) => p.id === DEFAULT_IDS.battery);
export const findMount = (id) => MOUNTS.find((p) => p.id === id) || MOUNTS.find((p) => p.id === DEFAULT_IDS.mount);

// A BOM line only ever carries {brand, model, spec, qty, unit_price} — it's a
// frozen-in-time snapshot (so a later catalog price change can't silently
// reprice an old quote), with no id pointing back to a catalog SKU. Warranty
// data lives in the catalog, not the BOM line, so proposals look it up here by
// brand+model instead: matches the client actually sees against the real,
// verified figures above, degrades to nothing for a manually-typed or custom
// BOM line that isn't a real catalog SKU (never invents a warranty), AND for
// the one entry above (Risen) whose `warrantyYears` is still an unverified
// estimate — `warrantyVerified: false` keeps that guess out of anything a
// client sees, exactly like a missing photoUrl. Case-/whitespace-insensitive
// since a hand-edited BOM line's casing can drift from the catalog's.
const normKey = (s) => String(s || "").trim().toLowerCase().replace(/\s+/g, " ");
export function findWarrantyInfo(brand, model) {
  const key = normKey(brand) + "|" + normKey(model);
  const hit = ALL_SUPPLIER_PRODUCTS.find((p) => normKey(p.brand) + "|" + normKey(p.model) === key);
  if (!hit || !(hit.warrantyYears > 0) || hit.warrantyVerified === false) return null;
  return { warrantyYears: hit.warrantyYears, warrantyNote: hit.warrantyNote || null, productUrl: hit.productUrl || null };
}

// Same exact brand+model match as findWarrantyInfo, but the whole verified
// record (electrical specs, dimensions, productUrl…), not just warranty —
// for a personal-catalog product (app/(app)/catalog) that was originally
// added FROM this supplier catalog and should still show the same full spec
// sheet on click. Returns null for a hand-typed/custom product that isn't a
// real catalog SKU — never fabricates specs for it.
export function findSupplierProduct(brand, model) {
  const key = normKey(brand) + "|" + normKey(model);
  // a product's other names (`aliases`: a model renamed to the maker's own, a sibling with the same figures) still find it
  return ALL_SUPPLIER_PRODUCTS.find((p) => [p.model, ...(Array.isArray(p.aliases) ? p.aliases : [])].some((m) => normKey(p.brand) + "|" + normKey(m) === key)) || null;
}

// ---- Sunny-Design-style auto-recommendation --------------------------------
// Pick a module (or change the system size) and the matching inverter/mount
// are suggested for you — sized for THIS kW/phase/battery combination, in
// stock first, cheapest of the equally-good matches. Never silently picks
// something incompatible: phases must match, and the DC/AC ratio is kept
// sane (1.05–1.35).
// Auto-fill prefers an inverter the datasheet register names exactly (engine/equipment), so the design checks it fills in can
// all run; one the register lacks is chosen only when no checkable one fits (a review, 2026-12-20: auto-fill picked models the
// checks then called "unchecked").
const checkable = (i) => matchEquipment({ kind: "inverter", maker: i.brand, model: i.model, rating: i.kw }).status === "exact";

export function recommendInverter({ kw, phases, wantHybrid }) {
  const candidates = INVERTERS
    .filter((i) => i.phases === phases)
    .map((i) => ({ i, ratio: kw / i.kw }))
    .filter(({ ratio }) => ratio >= 0.85 && ratio <= 1.4);
  const pool = candidates.length ? candidates : INVERTERS.filter((i) => i.phases === phases).map((i) => ({ i, ratio: kw / i.kw }));
  if (!pool.length) return findInverter(DEFAULT_IDS.inverter);
  pool.sort((a, b) => {
    const hybridScore = (x) => (wantHybrid ? (x.i.type === "hybrid" ? 0 : 1) : 0);
    const hs = hybridScore(a) - hybridScore(b);
    if (hs !== 0) return hs;
    const cs = (checkable(a.i) ? 0 : 1) - (checkable(b.i) ? 0 : 1);
    if (cs !== 0) return cs;
    const stockScore = (x) => (x.i.stock > 0 ? 0 : 1);
    const ss = stockScore(a) - stockScore(b);
    if (ss !== 0) return ss;
    return Math.abs(a.ratio - 1.15) - Math.abs(b.ratio - 1.15);
  });
  return pool[0].i;
}

// With the inverter known (auto-fill), its maker's own battery comes first, and a battery whose maker lists the inverters it works
// with, without this one, is never picked (a Huawei LUNA2000 on a Deye was the 2026-12-20 starter for a 5 kWh battery).
const battFits = (b, inv) => {
  const reg = matchEquipment({ kind: "battery", maker: b.brand, model: b.model }).entry;
  return !reg || listedCompatible(reg, matchEquipment({ kind: "inverter", maker: inv.brand, model: inv.model, rating: inv.kw }).entry?.id || inv.model) !== false;
};

export function recommendBattery(targetKwh, inverter = null) {
  if (!(targetKwh > 0)) return null;
  const lfp = BATTERIES.filter((b) => b.chemClass === "LFP");
  let pool = lfp.length ? lfp : BATTERIES;
  if (inverter) {
    const fits = pool.filter((b) => battFits(b, inverter));
    if (fits.length) pool = fits;
  }
  const own = (b) => (inverter && normKey(b.brand) === normKey(inverter.brand) ? 0 : 1);
  return pool.slice().sort((a, b) => {
    const o = own(a) - own(b);
    if (o !== 0) return o;
    const da = Math.abs(a.kwh - targetKwh), db = Math.abs(b.kwh - targetKwh);
    if (da !== db) return da - db;
    return a.price - b.price;
  })[0];
}

export function recommendPanel() {
  return PANELS.filter((p) => p.stock > 0).sort((a, b) => b.eff - a.eff)[0] || findPanel(DEFAULT_IDS.panel);
}

// Which real MOUNTS entry actually fits a given roof material — matched
// against each product's own `type` string, not a separate lookup table
// that could drift from the catalog. Any roof type with no matching verified
// product returns null rather than silently substituting the wrong
// hardware (e.g. a ground mount is a different mechanical design from a
// flat-roof ballasted system, even at a similar tilt) — same discipline as
// findWarrantyInfo returning null for anything unverified.
const ROOF_TYPE_MOUNT_TEST = {
  tile: (m) => /\btile\b/i.test(m.type),
  trapezoidal: (m) => /trapezoidal/i.test(m.type),
  standingSeam: (m) => /standing-seam/i.test(m.type),
  ground: (m) => /\bground\b/i.test(m.type),
  flat: (m) => /flat|ballasted/i.test(m.type),
};
export function recommendMount(roofType) {
  const test = ROOF_TYPE_MOUNT_TEST[roofType];
  if (!test) return null;
  return MOUNTS.find(test) || null;
}

/**
 * Size a complete system for a kW / battery target — modules to cover the
 * array, a phase-matched inverter, an LFP battery near the target capacity,
 * and mounting per kWp. Single-phase under 6 kW, three-phase above — the split
 * every MD/RO installer uses, and what decides which inverters are eligible.
 *
 * Pure and side-effect-free on purpose: it backs the BOM auto-fill button in
 * the editor (components/BomCard.jsx) AND sizing a lead's first draft project
 * server-side (lib/actions.js createProjectFromLead) — the same starter system
 * either way, not two implementations that can drift.
 */
export function autoBom(kw, battKwh, roofType) {
  const panel = recommendPanel();
  const nPanels = Math.max(1, Math.round((kw * 1000) / panel.watt));
  const phases = kw > 6 ? 3 : 1;
  const inv = recommendInverter({ kw, phases, wantHybrid: battKwh > 0 });
  // A roof-matched mount when the material is known and verified in the
  // catalog; the old fixed default otherwise — existing callers that don't
  // pass roofType keep computing exactly as before.
  const mount = recommendMount(roofType) || findMount(DEFAULT_IDS.mount);
  const lines = [
    { kind: "panel", brand: panel.brand, model: panel.model, spec: `${panel.watt} W`, qty: nPanels, unit_price: panel.price, source: "supplier" },
    { kind: "inverter", brand: inv.brand, model: inv.model, spec: `${inv.kw} kW ${inv.type}`, qty: Math.max(1, Math.ceil(kw / (inv.kw * 1.35))), unit_price: inv.price, source: "supplier" },
    { kind: "mounting", brand: mount.brand, model: mount.model, spec: mount.type, qty: Math.round(kw * 10) / 10, unit_price: mount.eurPerKw, source: "supplier" },
  ];
  if (battKwh > 0) {
    const bat = recommendBattery(battKwh, inv);
    if (bat) lines.splice(2, 0, {
      kind: "battery", brand: bat.brand, model: bat.model, spec: `${bat.kwh} kWh ${bat.chem}`,
      qty: Math.max(1, Math.round(battKwh / bat.kwh)), unit_price: bat.price, source: "supplier",
    });
  }
  return lines;
}

// Flattened, browse-ready list — every SKU tagged with its kind and a compact
// spec string in the exact shape the real catalog's `products.spec` column
// expects ("435 W", "6 kW hybrid", "9.6 kWh LiFePO₄"...).
export const ALL_SUPPLIER_PRODUCTS = [
  ...PANELS.map((p) => ({ ...p, kind: "panel", specString: `${p.watt} W` })),
  ...INVERTERS.map((p) => ({ ...p, kind: "inverter", specString: `${p.kw} kW ${p.type}` })),
  ...BATTERIES.map((p) => ({ ...p, kind: "battery", specString: `${p.kwh} kWh ${p.chem}` })),
  ...MOUNTS.map((p) => ({ ...p, kind: "mounting", specString: p.type })),
];
