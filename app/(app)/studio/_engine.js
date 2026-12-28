// app/(app)/studio/_engine.js — Studio's engine is the product's engine.
//
// This used to be a vendored copy of engine/engine.js from when Studio was a
// standalone package, and it had fallen behind (no Ukraine market, no newer
// cost rules). It now re-exports @voltmira/engine, so a Studio job and a quote
// can never compute the same system differently. What a job
// costs and makes is worked out in lib/studioJob.js.
export * from "@voltmira/engine";

export { OPTIMAL_YIELD } from "../../../lib/studioJob.js";
