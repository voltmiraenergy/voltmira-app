// lib/my/attestRoutes.js: what the two engine routes add to their answers so that a result can be saved exactly as it was computed.
//
// /api/estimate (Discover) and /api/offer-assess (Verify) already answer a visitor with no account. When My VoltMira can save in this environment
// (the consumer project is configured and safe, and a signing secret exists) each also returns `attest`: the inputs it computed from, the versions
// of the method, the time, and a signature over those and the result (lib/my/attest.js). The result itself is untouched, no formula changes, and
// where saving is not possible the answer is byte for byte what it was before.
import { attest, signingSecret } from "./attest.js";
import { myStatus } from "./env.js";

const clip = (v, n) => (v == null || v === "" ? undefined : String(v).slice(0, n));
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
const can = (env) => myStatus(env).available && !!signingSecret(env);

/** For Discover. `query`: the values the person sent (strings). `result`: the estimate exactly as it is returned. */
export function attestDiscover({ env = process.env, query, result, now }) {
  if (!can(env) || !result || typeof result !== "object") return null;
  const inputs = strip({
    address: clip(query.address, 300), bill: clip(query.bill, 24), kwh: clip(query.kwh, 24), periods: clip(query.periods, 1200),
    angle: clip(query.angle, 8), aspect: clip(query.aspect, 8), country: clip(query.country, 4), lat: clip(query.lat, 24), lon: clip(query.lon, 24),
  });
  const ev = result.evidence && typeof result.evidence === "object" ? result.evidence : {};
  const method = strip({ econ: ev.model && ev.model.calc ? String(ev.model.calc) : undefined, asOf: ev.asOf ? String(ev.asOf) : undefined });
  return attest({ kind: "discover", inputs, result, method }, { secret: signingSecret(env), ...(now ? { now } : {}) });
}

/**
 * For Verify. `offer`, `site`, `use`, `tech`, `assumptions`: what the engine was given (cleaned; the offer with the person's corrections beside
 * the readings). `result`: { assessment, notices } exactly as returned, its run manifest inside.
 */
export function attestVerify({ env = process.env, offer, site, use, tech, assumptions, result, now }) {
  if (!can(env) || !result || !result.assessment) return null;
  const a = result.assessment;
  const calc = a.calc || {};
  const method = strip({
    econ: calc.economics ? String(calc.economics) : undefined, elec: calc.electrical ? String(calc.electrical) : undefined,
    assess: a.version != null ? String(a.version) : undefined, asOf: a.asOf ? String(a.asOf) : undefined,
    inputs: a.manifest && a.manifest.inputHash ? String(a.manifest.inputHash).slice(0, 19) : undefined,
  });
  const inputs = { offer, site, use, tech: tech || null, ...(assumptions ? { assumptions } : {}) };
  return attest({ kind: "verify", inputs, result, method }, { secret: signingSecret(env), ...(now ? { now } : {}) });
}
