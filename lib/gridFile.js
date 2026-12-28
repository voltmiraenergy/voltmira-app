// lib/gridFile.js — the grid-connection file of a quote, whichever country it
// is in: Moldova's two operators and five stages (lib/mdGrid.js), or Ukraine's
// oblenergos and the green-tariff stages (lib/uaGrid.js). Pure; no I/O.
import { OPERATORS, GRID_STAGES, suggestOperator } from "./mdGrid.js";
import { UA_OPERATORS, UA_GRID_STAGES, suggestUaOperator } from "./uaGrid.js";

/** The market's operators, stages and address-based suggestion, or null for a market with no file. */
export function gridFor(market) {
  if (market === "UA") return { market: "UA", operators: UA_OPERATORS, stages: UA_GRID_STAGES, suggest: suggestUaOperator };
  if (market === "MD") return { market: "MD", operators: OPERATORS, stages: GRID_STAGES, suggest: suggestOperator };
  return null;
}

/**
 * The grid file's stages that record the same thing as an install step, per market; a step with two needs both, the
 * last one being the day it counts as done. One event, one record: whichever screen records it, the other follows.
 */
export const GRID_TWIN = {
  MD: { permit: ["approval"], install: ["installed"], grid: ["meter", "contract"] },
  UA: { permit: ["ua_notice"], install: ["ua_installed"], grid: ["ua_meter", "ua_contract"] },
};
/** The install step a grid stage completes, or null. */
export function stepOfStage(market, stage) {
  for (const [step, list] of Object.entries(GRID_TWIN[market] || {})) if (list[list.length - 1] === stage) return step;
  return null;
}
