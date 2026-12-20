// lib/runManifest.js: what a Verify check ran on, so it can be told apart, explained and run again later.
//
// Every assessment the route returns carries a manifest (assessment.manifest). It travels inside the signed result (lib/my/attestRoutes.js), so
// a saved check keeps it in analyses.results, with no change to the database:
//
//   inputHash   sha-256 of the canonical inputs (the confirmed offer with any corrections, the answers about the home, the technical values,
//               the assumptions): two checks with the same hash were given exactly the same things
//   versions    every part of the method that can change a result: the assessment, the finding rules, the money model, the electrical
//               formulas, the offer model, the tariff rules in play (the supplier's, or every supplier's when none was given, each with what
//               of it is verified), the equipment register's version,
//               and the model and prompt version that read the offer (null when nothing was read by a model)
//   equipment   which models of the equipment register the check used, for which line, and how each was matched (exact, or confirmed
//               by the person): lib/equipmentLines.js
//   external    the outside data exactly as the engine used it (PVGIS for the roof with the geocoder's place name, which the result shows
//               too; NASA POWER temperatures; PVGIS's clipping curve), with
//               when this check used it. The sun is kept in this process's memory by rounded coordinates, so it may have been fetched
//               earlier than `usedAt`; the data is what counts, and it is all here.
//
// rerunFromManifest() runs the same engine on the saved inputs and the saved outside data, with no network: with unchanged versions it
// gives the same records (lib/runManifest.test.js). Server only (node:crypto).
import { createHash } from "node:crypto";
import { canonical } from "./my/attest.js";
import { assessOffer, ASSESSMENT_VERSION } from "./assessOffer.js";
import { ECON_VERSION } from "@voltmira/engine/economics";
import { ELEC_VERSION } from "@voltmira/engine/electrical";
import { EVIDENCE_VERSION } from "@voltmira/engine/evidence";
import { FINDINGS_VERSION } from "./findingFields.js";
import { OFFER_VERSION } from "./offerModel.js";
import { registerFor, OPERATORS } from "./tariffRegister.js";
import { EQUIPMENT_VERSION } from "@voltmira/engine/equipment";
import { equipmentManifest } from "./equipmentLines.js";

export const MANIFEST_VERSION = 1;

/** sha-256 of the canonical JSON of the inputs (the same bytes however the object was built). */
export const inputHash = (inputs) => "sha256:" + createHash("sha256").update(canonical(inputs)).digest("hex");

/**
 * The tariff rules a check can use: the supplier's own when it was given; when it was not, every supplier's, because the money model then
 * prices with the default supplier and bounds a claim by the dearest (lib/economicsPrices.js). Each with what of it is verified.
 */
function tariffRules(site, today) {
  const market = site.market || "MD";
  const ops = OPERATORS.includes(site.operator) ? [site.operator] : OPERATORS;
  const rules = ops.map((operator) => registerFor({ market, operator, date: today })).filter(Boolean)
    .map((r) => ({ operator: r.operator, ruleId: r.ruleId, version: r.version, retail: r.retail.verification, mechanism: r.mechanism.verification, export: r.export.verification }));
  return rules.length ? { operator: OPERATORS.includes(site.operator) ? site.operator : null, rules } : null;
}

/** The versions in force now, as a manifest records them. */
export function currentVersions({ site = {}, today, reader = null } = {}) {
  return {
    assess: ASSESSMENT_VERSION, findings: FINDINGS_VERSION, evidence: EVIDENCE_VERSION, econ: ECON_VERSION, elec: ELEC_VERSION, offerModel: OFFER_VERSION,
    tariff: tariffRules(site || {}, today),
    equipment: EQUIPMENT_VERSION,
    reader: reader && reader.model ? { model: reader.model, prompt: reader.prompt || null } : null,
  };
}

/**
 * @param {object} a
 * @param {{ offer: object, site: object, use: object, tech: object|null, assumptions: object }} a.inputs  what the engine was given (cleaned)
 * @param {object|null} a.sun, a.climate, a.clipping   the outside data exactly as passed to the engine
 * @param {object} a.notices   which of those could be had
 * @param {string} a.today     the date the check was made for (the tariff rule in force, the assessment's asOf)
 */
export function buildManifest({ inputs, sun = null, climate = null, clipping = null, notices = {}, today, now = new Date() }) {
  const at = now.toISOString();
  return {
    v: MANIFEST_VERSION, asOf: today, createdAt: at,
    inputHash: inputHash(inputs),
    versions: currentVersions({ site: inputs.site, today, reader: inputs.offer && inputs.offer.reader }),
    equipment: equipmentManifest(inputs.offer),
    external: {
      sun: sun ? { source: "PVGIS 5.2 PVcalc (European Commission JRC)", usedAt: at, data: sun } : null,
      climate: climate ? { source: "NASA POWER", usedAt: at, data: climate } : null,
      clipping: clipping ? { source: "PVGIS 5.2 hourly series", usedAt: at, data: clipping } : null,
    },
    notices: { ...notices },
  };
}

/** The same engine on the saved inputs and the saved outside data: no network, nothing fetched again. */
export function rerunFromManifest(manifest, inputs) {
  const ext = (manifest && manifest.external) || {};
  return assessOffer({
    offer: inputs.offer, site: inputs.site, use: inputs.use, tech: inputs.tech || null, assumptions: inputs.assumptions || {},
    sun: ext.sun ? ext.sun.data : null, climate: ext.climate ? ext.climate.data : null, clipping: ext.clipping ? ext.clipping.data : null,
    today: manifest.asOf,
  });
}

/**
 * Can this saved check be run again as it was? The inputs must be the ones the manifest names (same hash), and any part of the method that
 * moved since is listed: a rerun under a newer method is a NEW check, not a reproduction.
 * @returns {{ sameInputs: boolean, changed: string[] }}
 */
export function compareToNow(manifest, inputs) {
  const now = currentVersions({ site: inputs.site, today: manifest.asOf, reader: inputs.offer && inputs.offer.reader });
  const was = (manifest && manifest.versions) || {};
  const changed = Object.keys(now).filter((k) => canonical(now[k] ?? null) !== canonical(was[k] ?? null));
  return { sameInputs: inputHash(inputs) === manifest.inputHash, changed };
}

/** Two assessments say the same, the manifest aside (it records when it ran). */
export function sameAssessment(a, b) {
  const strip = (x) => { const { manifest: _m, ...rest } = x || {}; return canonical(rest); };
  return strip(a) === strip(b);
}
