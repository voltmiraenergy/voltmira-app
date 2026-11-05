// lib/economicsPrices.js — the prices the shared financial model (engine/economics.js) values energy with, and the bound around them.
//
// One place, so Discover, the quick check and the independent check on /verify all read the same register entry the same way:
//   base            what the register says: the retail day and night rates, and the operator's monthly price for the surplus. A person's own
//                   price per kWh (from a bill) replaces the retail rates.
//   ceilingPerKwh   the highest retail price in play: the most one kWh can be worth to this property under any rule that pays at most the
//                   retail price. While the register does not record whether its rates include VAT, a home's bound adds it (a reading);
//                   once it records "included" nothing is added, and "excluded" makes the home's own price dearer by it. A business recovers
//                   VAT, so it is never added for one. With no supplier given the dearest operator's rate is taken.
//   rulesVerified   true only when the register entry, its retail rates (and their VAT) and the crediting mechanism have all been verified
//                   (lib/tariffRegister.js VERIFICATION). Today none is, so no finding about money may be a red verdict
//                   (engine/economics.js moneyOutcome).
//
// No database: the consumer routes read the in-code register only.
import { registerFor, OPERATORS, convertFromMdl } from "./tariffRegister.js";

/** Moldova's standard VAT rate, %. Used as a reading for a bound while the register does not record the VAT of its rates, and when it does, as that. */
export const VAT_STANDARD_PCT = { MD: 20 };
/** The supplier assumed for the base prices when the person does not say (Premier Energy serves the centre and the south). */
export const DEFAULT_OPERATOR = "premier";

/**
 * @param {object} a
 * @param {object|null} [a.register]   a register entry already chosen (the independent check passes the supplier's); else it is looked up
 * @param {string} [a.market]
 * @param {string|null} [a.operator]   the supplier, when known
 * @param {string} [a.currency]
 * @param {string} [a.date]
 * @param {number|null} [a.ownRetail]  the person's own price per kWh, in `currency`
 * @param {string} [a.kind]            kind of property (engine/economics.js SITE_KINDS): VAT is only added to a home's bound
 * @param {number|null} [a.vatRatePct] the offer's own VAT rate when it states one
 * @param {object[]} [a.rules]         tariff rules, for tests
 * @returns {null | { register:object, operatorKnown:boolean, currency:string, fx:number, base:object, ceilingPerKwh:number, ceiling:object, rulesVerified:boolean }}
 */
export function moneyPrices({ register = null, market = "MD", operator = null, currency = "MDL", date, ownRetail = null, kind = "residential", vatRatePct = null, rules, verification } = {}) {
  const operatorKnown = !!register || (operator != null && OPERATORS.includes(operator));
  const reg = register || registerFor({ market, operator: operatorKnown ? operator : DEFAULT_OPERATOR, date, rules, ...(verification ? { checked: verification } : {}) });
  const fx = currency === "MDL" ? 1 : convertFromMdl(1, currency);
  if (!reg || !fx) return null;
  const known = reg.export.monthlyPerKwh.filter((v) => v != null);
  if (!known.length) return null;
  const fill = known.reduce((a, b) => a + b, 0) / known.length;
  const own = ownRetail != null && ownRetail > 0 ? ownRetail : null;
  // the VAT on the retail rates, once the register records it: a home pays it, a business recovers it
  const vatPct = vatRatePct ?? VAT_STANDARD_PCT[market] ?? 0, vf = 1 + vatPct / 100, home = kind === "residential";
  const vat = reg.retail.vat;
  const toPaid = (rate) => (vat === "excluded" && home ? rate * vf : vat === "included" && !home ? rate / vf : rate);
  const base = {
    retailDirect: own ?? toPaid(reg.retail.dayPerKwh) * fx,
    retailBattery: own ?? toPaid(reg.retail.nightPerKwh ?? reg.retail.dayPerKwh) * fx,
    exportMonthly: reg.export.monthlyPerKwh.map((v) => (v == null ? fill : v) * fx),
    retailIsOwn: own != null,
  };
  // the highest retail price in play: the dearest supplier's rate when none was given, and, while the VAT of the rates is not recorded, a home's VAT as a reading
  const regs = operatorKnown ? [reg] : [reg, ...OPERATORS.map((o) => registerFor({ market, operator: o, date, rules, ...(verification ? { checked: verification } : {}) })).filter(Boolean)];
  const maxRetail = Math.max(...regs.map((r) => toPaid(r.retail.dayPerKwh))) * fx;
  const readVat = own == null && home && vat === "unrecorded" ? vatPct : 0;
  const ceilingPerKwh = own ?? maxRetail * (1 + readVat / 100);
  const rulesVerified = !!(reg.verified && reg.retail.verification === "verified" && reg.mechanism.verification === "verified");
  return { register: reg, operatorKnown, currency, fx, base, ceilingPerKwh, ceiling: { maxRetailPerKwh: maxRetail, vatPct: readVat, own: own != null }, rulesVerified };
}
