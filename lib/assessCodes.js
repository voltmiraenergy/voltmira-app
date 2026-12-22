// lib/assessCodes.js — every code an assessment can answer with, pinned in one place.
//
// The checks return CODES and numbers, never prose (engine/evidence.js), so each language words one finding the same way. This list is
// what the page (app/_landing/verify.html, #jsStrings) must be able to word: lib/verifyPage.test.js fails when a code here has no
// sentence in any language, and lib/assessOffer.test.js fails when the checks emit a code that is not here, so a new finding cannot
// reach the page unworded.

/** Findings, by the check that makes them. The technical ones are <check>_<result> and are worded as a title plus a result. */
export const RECORD_CODES = [
  "arith_lines_ok", "arith_lines_off", "arith_lines_incomplete", "arith_total_ok", "arith_total_ok_vat", "arith_total_off", "arith_total_incomplete",
  "arith_dc_ok", "arith_dc_off", "arith_dc_incomplete", "arith_ac_ok", "arith_ac_off", "arith_ac_incomplete", "arith_battery_ok", "arith_battery_off", "arith_battery_incomplete",
  "scope_ok", "scope_gaps", "scope_unasked", "equipment_named", "equipment_unnamed", "equipment_no_lines", "docs_all", "docs_some", "docs_none", "terms_ok", "terms_gaps", "price_no_reference",
  "prod_in_range", "prod_above", "prod_far_above", "prod_below", "prod_no_claim", "prod_incomplete", "size_ok", "size_small", "size_over", "size_incomplete",
  "dcac_ok", "dcac_low", "dcac_high", "clip_none", "clip_small", "clip_notable",
  "reg_verified", "reg_unverified", "reg_market_unsupported", "reg_operator_unknown",
  "flows_ok", "flows_measured", "flows_incomplete", "value_ok", "value_incomplete",
  "payback_range", "payback_in_range", "payback_faster", "payback_slower", "payback_incomplete",
  "claim_within", "claim_below_scenarios", "claim_above_scenarios", "claim_incomplete", "ceiling_exceeded",
  "tariff_ok", "tariff_high", "selfshare_within", "selfshare_below_scenarios", "selfshare_above_scenarios", "selfshare_above_use",
  "battery_added", "battery_added_unpriced", "battery_within_warranty", "battery_beyond_warranty", "battery_depends_on_tariff", "battery_no_gain", "battery_incomplete", "battery_link_unknown",
  "string_not_checked", "layout_count_ok", "layout_count_off",
  "layout_search_found", "layout_search_none", "mppt_count_ok", "mppt_count_over", "ac_current", "protection_gaps", "battery_link_listed", "battery_link_not_listed",
  "outage_on_grid", "outage_hybrid_ask", "outage_off_grid", "outage_unknown", "advance_ok", "advance_high", "validity_ok", "validity_short", "installer_register",
];
/** The six string-sizing checks, and the four things each can answer. */
export const STRING_CHECKS = ["voc_cold", "vmp_hot", "vmp_cold", "isc", "imp", "dc_power"];
export const STRING_RESULTS = ["ok", "attention", "problem", "incomplete"];
export const STRING_CODES = STRING_CHECKS.flatMap((c) => STRING_RESULTS.map((r) => `string_${c}_${r}`));

/** Assumptions and limitations that travel with a finding. */
export const NOTE_CODES = [
  "as_planning_band", "as_orientation_default", "as_flat_use", "as_use_from_bill", "as_direct_share", "as_hourly_measured", "as_round_trip", "as_battery_usable", "as_battery_night_rate",
  "as_mechanism_net_billing", "as_fx_static", "as_upkeep", "as_no_subsidy", "as_simple_battery_payback", "as_register_reference", "as_own_price_reference",
  "as_one_weather_year", "as_typed_values", "as_typed_layout", "as_unchecked_values", "no_design_temp",
  "no_shading_model", "pvgis_typical_year", "no_hourly_data", "mechanism_unverified", "conditions_unverified", "export_dependent", "vat_unrecorded", "moldova_only", "battery_life_unverified", "clipping_first_year",
  "screening_only", "design_temp_governs", "no_irradiance_factor", "no_cable_protection", "no_sourced_prices", "some_lines_unpriced",
  "capped_typed_input", "capped_incompatible_typed", "capped_incompatible_unconfirmed",
  "outage_general_rule", "caution_rule", "register_currency_unknown",
  "as_register_values", "as_confirmed_model", "as_sheet_values", "as_vmp_from_pmax", "design_temp_recorded", "hot_cell_modelled", "as_layout_from_offer", "as_grid_voltage", "protection_not_sized",
  "cav_max_system_v_two_versions", "cav_max_dc_v_from_range", "cav_current_hardware_version", "cav_full_load_mppt_range", "cav_compatibility_ask_engineer",
  "as_mounting_unknown", "as_mounting_roof", "as_mounting_integrated", "as_orientation_range", "as_orientation_money", "as_hourly_no_sun", "as_not_discounted",
  "yearly_claim_only", "battery_power_not_stated", "battery_power_monthly", "battery_price_basis", "battery_line_off",
];

/** Questions for the installer. */
export const QUESTION_CODES = [
  "q_arith_lines", "q_arith_total", "q_arith_dc", "q_arith_ac", "q_itemised", "q_battery_usable", "q_battery_warranty",
  "q_protections", "q_earthing", "q_grid_application", "q_commissioning", "q_documents", "q_monitoring", "q_meter", "q_permits", "q_maintenance", "q_mounting", "q_cabling",
  "q_equipment", "q_datasheets", "q_warranty", "q_payment", "q_validity", "q_price_basis",
  "q_prod_missing", "q_prod_basis", "q_size_over", "q_dcac", "q_payback_basis", "q_fin_basis", "q_fin_surplus", "q_fin_tariff", "q_selfshare_basis",
  "q_tech_params", "q_string_layout", "q_design_temps", "q_current_factors", "q_dc_oversize", "q_compat_statement", "q_alt_sizes",
  "q_outage_backup", "q_outage_circuits", "q_outage_offgrid", "q_advance", "q_validity_short", "q_installer_register",
];

/** What a missing input is. Parameter names are the form's own (engine/electrical.js PARAM). */
export const MISSING_ITEMS = [
  "site_address", "dc_capacity", "annual_use", "market_rules", "operator", "currency", "prices", "price", "line_prices", "line_totals", "stated_total",
  "equipment_lines", "datasheet_panel", "datasheet_inverter", "datasheet_battery", "price_reference", "battery_price", "battery_lines_capacity", "battery_inverter_compat", "battery_voltage_current",
  "panel_lines", "panel_ratings", "inverter_lines", "inverter_ratings", "system_type", "installer_register",
  "module.voc", "module.vmp", "module.isc", "module.imp", "module.pmax", "module.tcVocPct", "module.tcVmpPct", "module.maxSystemV",
  "inverter.maxDcV", "inverter.mpptMinV", "inverter.mpptMaxV", "inverter.maxInputA", "inverter.maxIscA", "inverter.maxDcKw",
  "layout.modulesPerString", "layout.stringsPerMppt", "layout.mpptsUsed",
  "layout.strings", "module.tcPmaxPct", "inverter.mpptCount", "inverter.phases", "inverter.maxAcA",
];
/** Who can supply it. */
export const WHERE_CODES = ["you", "proposal", "datasheet", "installer", "voltmira", "market_data", "maker_statement"];
/** What no assessment here covers. */
export const NOT_ASSESSED = ["certification", "design_verification", "price_market", "compatibility"];

/** Wording keys the page needs: rc_ finding, rt_ and rr_ for string checks, nt_ note, qs_ question, mi_ missing item, mw_ where, na_ not assessed. */
const key = (s) => String(s).replace(/\./g, "_");
export function wordingKeys() {
  return [
    ...RECORD_CODES.map((c) => `rc_${c}`),
    ...STRING_CHECKS.map((c) => `rt_${c}`), ...STRING_RESULTS.map((r) => `rr_${r}`),
    ...NOTE_CODES.map((c) => `nt_${c}`), ...QUESTION_CODES.map((c) => `qs_${c}`),
    ...MISSING_ITEMS.map((c) => `mi_${key(c)}`), ...WHERE_CODES.map((c) => `mw_${c}`), ...NOT_ASSESSED.map((c) => `na_${c}`),
    ...Object.values(INPUT_KEYS), ...Object.values(LINE_INPUT_KEYS), ...Object.values(UNIT_KEYS), "in_payment_step", ...RULE_IDS.map((id) => ruleKey(id)),
  ];
}
/** The key a record's finding is worded under: a string check by its title and result, any other by its code. */
export const findingKey = (code) => (/^string_(voc_cold|vmp_hot|vmp_cold|isc|imp|dc_power)_(ok|attention|problem|incomplete)$/.test(code) ? null : `rc_${code}`);
export const missingKey = (item) => `mi_${key(item)}`;

// ---- the names of the inputs a finding rests on (engine/evidence.js input()): stable identifiers the page words, like the codes above

/** Exact input names and the wording key of each. A name that is a technical parameter (module.voc and the like) is worded as the missing item of the same name. */
export const INPUT_KEYS = {
  "PVGIS yield for this roof": "in_pvgis_yield", "PVGIS hourly clipping curve": "in_pvgis_clip", "VAT rate": "in_vat_rate", "annual use": "in_annual_use",
  "claimed annual production": "in_claim_kwh", "claimed annual saving": "in_claim_saving", "claimed payback": "in_claim_payback", "claimed self-consumption": "in_claim_selfshare", "claimed tariff": "in_claim_tariff",
  "delivery time": "in_delivery", "offer validity": "in_validity", "planning band": "in_planning_band",
  "direct share, pessimistic": "in_share_worst", "direct share, central": "in_share_central", "direct share, optimistic": "in_share_best",
  "price from the lines": "in_price_lines", "prosumer buy-back (register, by month)": "in_buyback_month", "prosumer buy-back, 12 months": "in_buyback_12",
  "retail price avoided (register, day rate)": "in_retail_day", "highest retail price considered": "in_ceiling_price", "retail rate, day": "in_retail_rate_day", "retail rate, night": "in_retail_rate_night", "your price per kWh": "in_own_price",
  "stated AC capacity": "in_stated_ac", "stated AC capacity from the lines": "in_stated_ac_lines", "stated DC capacity": "in_stated_dc", "stated DC capacity from the lines": "in_stated_dc_lines",
  "stated battery capacity": "in_stated_battery", "stated nominal battery capacity": "in_stated_battery_nominal", "stated usable battery capacity": "in_stated_battery_usable",
  "battery capacity from the lines": "in_battery_lines", "stated total price": "in_stated_total",
  "panel product warranty": "in_warranty_panel_product", "panel performance warranty": "in_warranty_panel_perf", "inverter warranty": "in_warranty_inverter", "battery warranty": "in_warranty_battery", "workmanship warranty": "in_warranty_work",
  "design.coldC": "in_design_cold", "design.hotCellC": "in_design_hot", "module.noct": "in_module_noct", "inverter.acKw": "in_inverter_ac",
  "system type": "in_system_type", "battery in the offer": "in_battery_present", "first instalment": "in_first_instalment", "installer named": "in_installer",
  "recorded coldest temperature": "in_rec_cold", "recorded hottest temperature": "in_rec_hot", "hot cell temperature, modelled": "in_hot_cell", "NOCT model at full sun": "in_noct_model",
  "battery model (register)": "in_battery_model_reg", "panel datasheet": "in_sheet_panel", "inverter datasheet": "in_sheet_inverter", "battery datasheet": "in_sheet_battery", "inverter model (register)": "in_inverter_model_reg",
  "PVGIS yield, south roof": "in_pvgis_yield_south", "PVGIS yield, east_west roof": "in_pvgis_yield_east_west", "PVGIS yield, flat roof": "in_pvgis_yield_flat", "PVGIS yield, given roof": "in_pvgis_yield_given",
};
/** Units as the checks write them, and the wording key of each; any other unit (a currency code, a currency per kWh, %) is shown as it is. */
export const UNIT_KEYS = { "kWh/kWp/year": "un_kwh_kwp_year", "kWh/year": "un_kwh_year", years: "un_years", days: "un_days", weeks: "un_weeks", "%/K": "un_pct_k", C: "un_c", kWp: "un_kwp", kW: "un_kw", kWh: "un_kwh", V: "un_v", A: "un_a", W: "un_w", "W/m2": "un_w_m2" };
/** The kinds of per-line input: <category> <kind> (L1). */
export const LINE_INPUT_KEYS = { quantity: "in_qty", "unit price": "in_unit_price", "line total": "in_line_total", rating: "in_rating", capacity: "in_capacity", "make and model": "in_makemodel" };

/**
 * How an input name is worded: { key, line, category, n, scope, param } with the wording key and what to put in it, or null when the page
 * has no wording for it (a test fails on that).
 */
export function inputKey(name) {
  const n = String(name);
  if (INPUT_KEYS[n]) return { key: INPUT_KEYS[n] };
  const pay = /^payment step (\d+)$/.exec(n);
  if (pay) return { key: "in_payment_step", n: pay[1] };
  const sc = /^scope: (\w+)$/.exec(n);
  if (sc) return { scope: sc[1] };
  const ln = /^(?:(panel|inverter|battery) )?(quantity|unit price|line total|rating|capacity|make and model) \((L\d+)\)$/.exec(n);
  if (ln) return { key: LINE_INPUT_KEYS[ln[2]], line: ln[3], category: ln[1] || null };
  if (MISSING_ITEMS.includes(n)) return { param: missingKey(n) };
  return null;
}

/** The rule behind each check (record.rule.id), worded as its formula under fm_<id>. */
export const RULE_IDS = [
  "arith.line", "arith.total", "arith.dc", "arith.ac", "arith.battery", "scope.checklist", "scope.equipment", "scope.terms", "price.facts",
  "energy.production", "energy.sizing", "energy.dcac", "energy.clipping", "fin.register", "fin.flows", "fin.value", "fin.payback", "fin.claim", "fin.ceiling",
  "fin.stated_tariff", "fin.stated_selfshare", "fin.battery", "string.voc_cold", "string.vmp_hot", "string.vmp_cold", "string.isc", "string.imp",
  "string.dc_power", "string.layout_count", "tech.string", "tech.battery_link", "string.search", "string.mppt_count", "tech.ac", "tech.protection",
  "outage.behaviour", "terms.advance", "terms.validity", "installer.register", "equipment.docs",
];
export const ruleKey = (id) => "fm_" + String(id).replace(/\./g, "_");
