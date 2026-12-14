// lib/regression/cases.js: the regression offers. Fixed, invented offers and homes, run through the whole check (/api/offer-assess's handler, with
// the outside data recorded here instead of fetched), and reduced to a digest: the headline, the label of each of the seven areas, every
// finding's status and code, the key figures, the completeness table, the questions and the versions. lib/regression.test.js compares each
// digest with lib/regression/expected.json on every `npm test`, so a change to any formula, rule, register or wording code shows up as a
// failing case naming what moved. When the change is intended: `npm run regression:update`, look at the diff of expected.json, and say why
// in the commit.
//
// Every offer, address, bill and meter year here is invented. The sun is recorded, not fetched: one PVGIS-shaped answer for Chisinau (the
// same one the other tests use), and invented yields for the other roofs and an invented hour-by-hour year. Nothing here calls a model,
// PVGIS, NASA POWER or a database.
import fs from "node:fs";
import { handleOfferAssess } from "../assessRoute.js";
import { EstimateError } from "../estimateCore.js";
import { mergeReadings } from "../docMerge.js";
import { verdictsOf, completenessOf, AREAS } from "../offerVerdicts.js";
import { headlineOf, splitQuestions } from "../offerHeadline.js";
import { clarifyPlan } from "../clarify.js";
import { normalizeOffer } from "../offerModel.js";
import { rawGoodOffer, SUN, F } from "../assessFixtures.testutil.js";

export const REGRESSION_TODAY = "2026-12-14";
const ROOT = new URL("../../", import.meta.url);
const DEMOS = JSON.parse(fs.readFileSync(new URL("app/_verify/demoData.json", ROOT), "utf8"));
const demo = (id) => DEMOS.find((d) => d.id === id);
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---- the recorded outside world
const PLACE = { lat: 47.0245, lon: 28.8323, display: "Chisinau (invented address)", kind: "house" };
/** The recorded PVGIS answer for the invented Chisinau address, for the roof asked about. */
export const sunAnswerFor = (angle, aspect) => ({
  g: PLACE, ori: { angle: angle ?? 35, aspect: aspect ?? 0, given: angle != null && aspect != null }, precision: "house",
  yieldPerKwp: SUN.yieldPerKwp, monthlyShape: SUN.monthlyShape, variability: null, losses: { system: 14 },
});
// invented yields for the other roofs (kWh per kWp a year): east and west a little under south, nearly flat in between
const ROOF_YIELD = { "35:0": SUN.yieldPerKwp, "35:-90": 1105, "35:90": 1098, "10:0": 1176 };
const yieldFor = async (lat, lon, { angle, aspect }) => ({ yieldPerKwp: ROOF_YIELD[`${angle}:${aspect}`] ?? 1150, monthlyShape: SUN.monthlyShape });
const climateFor = async () => ({ tMinC: -24, tMaxC: 38, period: "2001-2020", db: "NASA POWER (MERRA-2)" });
const clippingFor = async () => ({ ratios: [0.6, 0.8, 1], lostPct: [8, 2, 0] });
// an invented hour-by-hour year for 1 kWp (UTC): daylight 04:00 to 18:00, stronger in summer; and an invented home's year of use
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const PV_HOURS = DAYS.flatMap((d, m) => {
  const season = 0.45 + 0.55 * Math.sin((Math.PI * (m + 0.5)) / 12);
  return Array.from({ length: d * 24 }, (_, i) => { const h = i % 24; return h >= 4 && h <= 18 ? Math.round(season * Math.sin((Math.PI * (h - 4)) / 14) * 0.62 * 1000) / 1000 : 0; });
});
const USE_HOURS = Array.from({ length: 8760 }, (_, i) => { const h = i % 24, winter = i < 1416 || i >= 7296; return Math.round(((h >= 17 && h <= 21) ? 1.5 : h >= 7 && h <= 16 ? 0.55 : 0.35) * (winter ? 1.3 : 1) * 1000) / 1000; });
const seriesFor = async () => ({ perKwp: PV_HOURS, year: 2019, db: "PVGIS-SARAH3 (invented for the tests)" });

// ---- what the page sends (app/_verify/check.js collect)
const siteOf = (check, over = {}) => ({ market: "MD", operator: check.operator, kind: check.kind, profile: check.kind === "residential" ? check.profile || null : null, address: check.address, aspect: Number(check.dir), angle: Number(check.tilt), ...over });
const yearUse = (kwhYear) => ({ kwhYear, billMonth: null, retailPerKwh: null });

// two readings of the same offer that disagree on the total price: the merged offer leaves it empty and keeps both (lib/docMerge.js)
function twoDocsDisagree() {
  const home = demo("home").offer;
  const other = clone(home);
  other.stated.priceTotal = { ...other.stated.priceTotal, value: 69500 };
  const documents = [{ id: "d1", role: "offer", name: "offer.pdf", kind: "pdf" }, { id: "d2", role: "offer", name: "offer-revised.pdf", kind: "pdf" }];
  const merged = mergeReadings({ documents, offers: [{ doc: "d1", offer: clone(home), flags: [] }, { doc: "d2", offer: other, flags: [] }] });
  return { ...merged.offer, documents };
}

// the confirmed offer with real equipment from VoltMira's register (engine/equipment), as lib/assessTechnicalRegister.test.js builds it:
// 12 or 19 Jinko JKM435N-54HL4R panels on a Deye SUN-6K-SG04LP3-EU, with or without the offer's own layout
function registerKit({ panels = 12, layout = null } = {}) {
  const r = rawGoodOffer();
  r.lines[0] = { ...r.lines[0], maker: "Jinko Solar", model: "JKM435N-54HL4R", description: "Jinko Solar JKM435N-54HL4R", quantity: F(panels), unitRating: F(435), ratingUnit: "Wp" };
  r.lines[1] = { ...r.lines[1], maker: "Deye", model: "SUN-6K-SG04LP3-EU", description: "Deye SUN-6K-SG04LP3-EU", unitRating: F(6), ratingUnit: "kW" };
  r.stated.dcKwp = F((panels * 435) / 1000);
  r.stated.acKw = F(6);
  if (layout) r.layout = Object.fromEntries(Object.entries(layout).map(([k, v]) => [k, F(v)]));
  return r;
}
const REGISTER_SITE = { market: "MD", operator: "premier", kind: "residential", profile: "mixed", address: "Strada Invented 7, Chisinau", aspect: 0, angle: 35 };

/**
 * The cases. `body` is what the page would send; `world` changes the recorded outside data for one case.
 * @type {{ id: string, about: string, body: object, world?: object }[]}
 */
export const CASES = [
  { id: "home-demo", about: "The home demo (hybrid with a battery, Romanian), with its own answers: south at 35 degrees, a year of use.", body: { offer: demo("home").offer, site: siteOf(demo("home").check), use: yearUse(demo("home").check.use), tech: null, lang: "ro" } },
  { id: "business-demo", about: "The workshop demo (business, Romanian), 38,000 kWh a year.", body: { offer: demo("business").offer, site: siteOf(demo("business").check), use: yearUse(demo("business").check.use), tech: null, lang: "ro" } },
  { id: "gaps-demo", about: "The house demo with gaps (Russian), away all day.", body: { offer: demo("gaps").offer, site: siteOf(demo("gaps").check), use: yearUse(demo("gaps").check.use), tech: null, lang: "ru" } },
  { id: "home-roof-unknown", about: "The home demo when the roof's tilt and direction are not known: every possible roof is read.", body: { offer: demo("home").offer, site: siteOf(demo("home").check, { aspect: null, angle: null }), use: yearUse(7000), tech: null, lang: "en" } },
  { id: "home-months", about: "The home demo with twelve months of use typed from the bills.", body: { offer: demo("home").offer, site: siteOf(demo("home").check), use: { kwhYear: null, billMonth: null, monthly: [820, 700, 610, 480, 420, 450, 560, 590, 450, 500, 640, 780], retailPerKwh: null }, tech: null, lang: "en" } },
  { id: "home-meter", about: "The home demo with a smart meter's year, hour by hour, against PVGIS's hourly year.", body: { offer: demo("home").offer, site: siteOf(demo("home").check), use: { kwhYear: null, billMonth: null, hourly: USE_HOURS, retailPerKwh: null }, tech: null, lang: "en" } },
  { id: "home-bill", about: "The home demo with one monthly bill instead of a year of use.", body: { offer: demo("home").offer, site: siteOf(demo("home").check), use: { kwhYear: null, billMonth: 1450, retailPerKwh: null }, tech: null, lang: "en" } },
  { id: "home-no-supplier", about: "The home demo when the supplier was skipped: the money waits, everything else is checked.", body: { offer: demo("home").offer, site: siteOf(demo("home").check, { operator: null }), use: yearUse(7000), tech: null, lang: "en" } },
  { id: "home-no-sun", about: "The home demo when the address cannot be found: what rests on the sun is incomplete, with a notice.", body: { offer: demo("home").offer, site: siteOf(demo("home").check), use: yearUse(7000), tech: null, lang: "en" }, world: { sunFor: async () => { throw new EstimateError("not_found", "not found", 404); } } },
  { id: "two-docs-disagree", about: "Two readings of the home offer that disagree on the total price: the price is left empty and both are kept.", body: { offer: twoDocsDisagree(), site: siteOf(demo("home").check), use: yearUse(7000), tech: null, lang: "en" } },
  { id: "confirmed-offer", about: "An offer a person confirmed line by line (not a demo), 6.6 kWp with a 10 kWh battery.", body: { offer: rawGoodOffer(), site: REGISTER_SITE, use: yearUse(7000), tech: null, lang: "en" } },
  { id: "register-layout-ok", about: "Panels and inverter found in the register, 12 panels in one string on input 1: the electrical screening runs on the makers' values.", body: { offer: registerKit({ layout: { modulesPerString: 12, strings: 1, mpptsUsed: 1 } }), site: REGISTER_SITE, use: yearUse(7000), tech: null, lang: "en" } },
  { id: "register-string-too-long", about: "The same parts with 19 panels in one string: over the inverter's 800 V at the coldest temperature recorded here, the one red the screening can give.", body: { offer: registerKit({ panels: 19, layout: { modulesPerString: 19, strings: 1, mpptsUsed: 1 } }), site: REGISTER_SITE, use: yearUse(9000), tech: null, lang: "en" } },
  { id: "register-no-layout", about: "Register parts and no layout in the offer: the check says which wirings could work, without guessing the installer's.", body: { offer: registerKit(), site: REGISTER_SITE, use: yearUse(7000), tech: null, lang: "en" } },
];

/** The handler's answer for one case: { status, json }. */
export async function runCase(c) {
  const req = new Request("http://regression/api/offer-assess", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c.body) });
  const deps = {
    env: {}, ip: "regression", limited: async () => false, today: REGRESSION_TODAY, now: () => new Date(REGRESSION_TODAY + "T12:00:00Z"),
    sunFor: async ({ angle, aspect }) => sunAnswerFor(angle, aspect), yieldFor, climateFor, clippingFor, seriesFor,
    ...(c.world || {}),
  };
  const res = await handleOfferAssess(req, deps);
  return { status: res.status, json: JSON.parse(await res.text()) };
}

const round = (v) => (typeof v === "number" ? Math.round(v * 100) / 100 : Array.isArray(v) ? v.map(round) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v);
const pick = (o, keys) => (o ? Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]])) : null);

/** What a case is compared on. Everything a person reads as a conclusion is here; wording is not (the codes are). As JSON keeps it. */
export function digestOf(c, answer) {
  return JSON.parse(JSON.stringify(digest(c, answer)));
}

function digest(c, { status, json }) {
  if (!json || !json.ok) return { status, error: json && json.error };
  const a = json.assessment;
  const rec = (id) => a.records.find((r) => r.id === id) || null;
  const v = verdictsOf(a), h = headlineOf(a), q = splitQuestions(a);
  const prod = rec("energy.production"), pay = rec("fin.payback"), val = rec("fin.value"), flows = rec("fin.flows"), claim = rec("fin.claim"), bat = rec("fin.battery");
  const known = { place: c.body.site.address ? "given" : null, use: c.body.use && (c.body.use.kwhYear || c.body.use.billMonth || c.body.use.monthly || c.body.use.hourly) ? "given" : null, operator: c.body.site.operator || null, orientation: c.body.site.angle != null ? "given" : null, profile: c.body.site.profile || null, kind: c.body.site.kind || null };
  const firstVisit = clarifyPlan({ offer: normalizeOffer(c.body.offer), market: c.body.site.market, kind: c.body.site.kind });
  const answered = clarifyPlan({ offer: normalizeOffer(c.body.offer), known, market: c.body.site.market, kind: c.body.site.kind });
  return round({
    status,
    notices: json.notices,
    headline: { code: h.code, worst: v.worst, problems: h.problems, attention: h.attention },
    areas: Object.fromEntries(AREAS.map((id) => [id, v.byArea[id].label])),
    first: v.first.map((r) => r.id),
    findings: a.records.map((r) => `${r.id} ${r.status} ${r.outcome} ${r.code}`),
    production: prod && prod.result ? pick(prod.result, ["expectedKwh", "range", "claimedKwh", "differencePct", "specificYield", "kwp", "mounting"]) : null,
    money: {
      payback: pay && pay.result ? pick(pay.result, ["years", "range", "beyondHorizon", "claimedYears"]) : null,
      value: val && val.result ? val.result.range : null,
      directShares: flows && flows.result ? flows.result.directShares : null,
      claim: claim && claim.result ? pick(claim.result, ["class", "central"]) : null,
      battery: bat && bat.result ? pick(bat.result, ["addedValuePerYear", "simplePaybackYears", "batteryPriceBasis"]) : null,
    },
    completeness: completenessOf(a).rows.map((r) => `${r.item} ${r.state}`),
    questions: { raised: q.primary.length, all: (a.questions || []).length },
    asked: { firstVisit: firstVisit.ask, afterAnswers: answered.ask, waiting: answered.waiting },
    versions: a.manifest ? a.manifest.versions : null,
    inputHash: a.manifest ? a.manifest.inputHash : null,
  });
}

export const EXPECTED_URL = new URL("expected.json", import.meta.url);
export const readExpected = () => JSON.parse(fs.readFileSync(EXPECTED_URL, "utf8"));
