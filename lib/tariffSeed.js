// lib/tariffSeed.js — the tariff rules in code, with the table's shape.
//   version 1  exactly what the app used before rules were versioned; supabase/add-tariffs-subsidies.sql seeds the same
//              rows (lib/tariffSeed.test.js checks they agree), so its values are written out here and never edited
//   version 2  the regulated tariffs in force since 2026-11-27 and the buy-back months published since (read 2026-12-28)
// A database that already has version 1 does not have version 2 until an admin publishes it: lib/tariffStore.js adds the
// newer rows from here (withNewerSeed), so a tariff change shipped with the code applies without running any SQL.
import { latestSeasonalMdl, BUYBACK_URL } from "./prosumerPrice.js";
import { toMinorPerMwh } from "./tariffRules.js";

const EXPORT_V1 = [306000, 274000, 263000, 230000, 239000, 272000, 258000, 223000, 213000, 265000, 272000, 266000];
const EXPORT_V2 = latestSeasonalMdl().map((v) => (v == null ? null : toMinorPerMwh(v)));

export const TARIFF_SEED = [
  {
    id: "seed-md-premier-1", market: "MD", operator: "premier", version: 1,
    effective_from: "2024-01-01", effective_to: null, currency: "MDL",
    retail_flat_minor_per_mwh: null, retail_day_minor_per_mwh: 375000, retail_night_minor_per_mwh: 294000,
    export_monthly: EXPORT_V1, export_flat_minor_per_mwh: null, prosumer_max_kw: null,
    source_title: "Premier Energy Distribution: prețul mediu lunar de procurare a energiei livrate de prosumatori",
    source_url: "", note: "Latest published month for each calendar month (2026 Jan to Jul, 2025 Aug to Dec). Day/night retail: the defaults the app used.",
    created_by: "seed",
  },
  {
    id: "seed-md-rednord-1", market: "MD", operator: "rednord", version: 1,
    effective_from: "2024-01-01", effective_to: null, currency: "MDL",
    retail_flat_minor_per_mwh: null, retail_day_minor_per_mwh: 489000, retail_night_minor_per_mwh: 391000,
    export_monthly: EXPORT_V1, export_flat_minor_per_mwh: null, prosumer_max_kw: null,
    source_title: "Premier Energy Distribution buy-back table, applied to RED Nord until RED Nord's own is sourced",
    source_url: "", note: "RED Nord's buy-back table is not in VoltMira yet: the app priced its exports with Premier's, and this version records that. Day/night retail: FEE-Nord rates from Settings.",
    created_by: "seed",
  },
  {
    // ANRE decision 738 of 2026-11-25, low voltage, without VAT: 458 bani flat, 477 day (07:00-23:00), 396 night
    id: "seed-md-premier-2", market: "MD", operator: "premier", version: 2,
    effective_from: "2026-11-27", effective_to: null, currency: "MDL",
    retail_flat_minor_per_mwh: 458000, retail_day_minor_per_mwh: 477000, retail_night_minor_per_mwh: 396000,
    export_monthly: EXPORT_V2, export_flat_minor_per_mwh: null, prosumer_max_kw: null,
    source_title: "Premier Energy: tarife reglementate de la 27 noiembrie 2026 (hotărârea ANRE nr. 738 din 25.11.2026) și prețul mediu lunar al energiei livrate de prosumatori",
    source_url: BUYBACK_URL, note: "Low voltage, without VAT (household electricity is zero-rated in 2026). Buy-back: 2026 Jan to Nov, 2025 Dec. Retail: https://www.legis.md/cautare/getResults?doc_id=157480",
    created_by: "seed",
  },
  {
    // ANRE decision 737 of 2026-11-25, low voltage, without VAT: 499 bani flat, 515 day, 447 night
    id: "seed-md-rednord-2", market: "MD", operator: "rednord", version: 2,
    effective_from: "2026-11-27", effective_to: null, currency: "MDL",
    retail_flat_minor_per_mwh: 499000, retail_day_minor_per_mwh: 515000, retail_night_minor_per_mwh: 447000,
    export_monthly: EXPORT_V2, export_flat_minor_per_mwh: null, prosumer_max_kw: null,
    source_title: "FEE-Nord: tarife reglementate de la 27 noiembrie 2026 (hotărârea ANRE nr. 737 din 25.11.2026); prețul de cumpărare e al Premier Energy, până când avem tabelul RED Nord",
    source_url: BUYBACK_URL, note: "Low voltage, without VAT. RED Nord's own buy-back table is not in VoltMira yet, so Premier's is used. Retail: https://www.legis.md/cautare/getResults?doc_id=157479, https://anre.md/energie-electrica-3-290",
    created_by: "seed",
  },
];
