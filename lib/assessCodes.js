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
  "scope_ok", "scope_gaps", "equipment_named", "equipment_unnamed", "equipment_no_lines", "terms_ok", "terms_gaps", "price_no_reference",
  "prod_in_range", "prod_above", "prod_far_above", "prod_below", "prod_no_claim", "prod_incomplete", "size_ok", "size_small", "size_over", "size_incomplete",
  "dcac_ok", "dcac_low", "dcac_high", "clip_small", "clip_notable",
  "reg_verified", "reg_unverified", "reg_market_unsupported", "reg_operator_unknown",
  "flows_ok", "flows_incomplete", "value_ok", "value_incomplete",
  "payback_range", "payback_in_range", "payback_faster", "payback_far_faster", "payback_slower", "payback_incomplete",
  "claim_within", "claim_below_scenarios", "claim_below_value", "claim_above_scenarios", "claim_impossible", "claim_exceeds_retail", "claim_undefined", "claim_incomplete",
  "tariff_ok", "tariff_high", "selfshare_within", "selfshare_below_scenarios", "selfshare_above_scenarios", "selfshare_impossible",
  "battery_added", "battery_within_warranty", "battery_beyond_warranty", "battery_depends_on_tariff", "battery_no_gain", "battery_incomplete", "battery_link_unknown",
  "string_not_checked", "layout_count_ok", "layout_count_off",
];
/** The six string-sizing checks, and the four things each can answer. */
export const STRING_CHECKS = ["voc_cold", "vmp_hot", "vmp_cold", "isc", "imp", "dc_power"];
export const STRING_RESULTS = ["ok", "attention", "problem", "incomplete"];
export const STRING_CODES = STRING_CHECKS.flatMap((c) => STRING_RESULTS.map((r) => `string_${c}_${r}`));

/** Assumptions and limitations that travel with a finding. */
export const NOTE_CODES = [
  "as_planning_band", "as_orientation_default", "as_flat_use", "as_use_from_bill", "as_direct_share", "as_round_trip", "as_battery_usable", "as_battery_night_rate",
  "as_mechanism_net_billing", "as_fx_static", "as_upkeep", "as_no_subsidy", "as_simple_battery_payback", "as_register_reference", "as_own_price_reference",
  "as_one_weather_year", "as_typed_values", "as_typed_layout", "as_unchecked_values", "no_design_temp",
  "no_shading_model", "pvgis_typical_year", "no_hourly_data", "mechanism_unverified", "vat_unrecorded", "moldova_only", "battery_life_unverified", "clipping_first_year",
  "screening_only", "design_temp_governs", "no_irradiance_factor", "no_cable_protection", "no_sourced_prices", "some_lines_unpriced",
  "capped_typed_input", "capped_incompatible_typed",
];

/** Questions for the installer. */
export const QUESTION_CODES = [
  "q_arith_lines", "q_arith_total", "q_arith_dc", "q_arith_ac", "q_itemised", "q_battery_usable", "q_battery_warranty",
  "q_protections", "q_earthing", "q_grid_application", "q_commissioning", "q_documents", "q_monitoring", "q_meter", "q_permits", "q_maintenance", "q_mounting", "q_cabling",
  "q_equipment", "q_datasheets", "q_warranty", "q_payment", "q_validity", "q_price_basis",
  "q_prod_missing", "q_prod_basis", "q_size_over", "q_dcac", "q_payback_basis", "q_fin_basis", "q_fin_tariff", "q_selfshare_basis",
  "q_tech_params", "q_string_layout", "q_design_temps", "q_current_factors", "q_dc_oversize", "q_compat_statement", "q_alt_sizes",
];

/** What a missing input is. Parameter names are the form's own (engine/electrical.js PARAM). */
export const MISSING_ITEMS = [
  "site_address", "dc_capacity", "annual_use", "market_rules", "operator", "currency", "prices", "price", "line_prices", "line_totals", "stated_total",
  "equipment_lines", "price_reference", "battery_price", "battery_lines_capacity", "battery_inverter_compat", "battery_voltage_current",
  "panel_lines", "panel_ratings", "inverter_lines", "inverter_ratings",
  "module.voc", "module.vmp", "module.isc", "module.imp", "module.pmax", "module.tcVocPct", "module.tcVmpPct", "module.maxSystemV",
  "inverter.maxDcV", "inverter.mpptMinV", "inverter.mpptMaxV", "inverter.maxInputA", "inverter.maxIscA", "inverter.maxDcKw",
  "layout.modulesPerString", "layout.stringsPerMppt", "layout.mpptsUsed",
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
  ];
}
/** The key a record's finding is worded under: a string check by its title and result, any other by its code. */
export const findingKey = (code) => (/^string_(voc_cold|vmp_hot|vmp_cold|isc|imp|dc_power)_(ok|attention|problem|incomplete)$/.test(code) ? null : `rc_${code}`);
export const missingKey = (item) => `mi_${key(item)}`;
