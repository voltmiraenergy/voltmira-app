// lib/assessOutage.js — what the system in the offer does when the grid goes down.
//
// Many buyers expect panels to keep the lights on in a power cut. A system connected to the grid without a backup output normally stops
// when the grid fails, so that it cannot feed a line that repair crews take to be dead; a hybrid system may keep some circuits on, and an
// off-grid one does not depend on the grid. This check says which of these the offer describes and what to ask. It never says a system
// WILL power the house: that depends on the inverter's backup output and on which circuits are wired to it, which only the installer and
// the datasheet can confirm. The wording is a general rule, carried as a limitation on every record.
import { record, input, missing, note } from "@voltmira/engine/evidence";

/** The grade of what the offer says about its own set-up: the person confirmed it in the review; typed by hand it is theirs. */
const offerGrade = (offer) => (offer.origin === "manual" ? "user_entered" : "proposal");

export function assessOutage(ctx) {
  const { offer, sys } = ctx;
  const topo = offer.topology || "unknown";
  const battery = !!(sys && sys.battery && sys.battery.present);
  const g = offerGrade(offer);
  const inputs = [input("system type", topo, "", g), input("battery in the offer", battery ? "yes" : "no", "", g)];
  const rule = { id: "outage.behaviour", formula: "the system type and whether a battery is offered, against how such systems usually behave when the grid fails" };
  const limitations = [note("outage_general_rule")];

  if (topo === "off_grid") {
    return [record({ dimension: "outage", id: "outage.behaviour", code: "outage_off_grid", status: "stated", outcome: "ok", inputs, rule, result: { topology: topo, battery }, limitations, questions: [{ code: "q_outage_offgrid" }] })];
  }
  if (topo === "hybrid" || battery) {
    return [record({ dimension: "outage", id: "outage.behaviour", code: "outage_hybrid_ask", status: "stated", outcome: "attention", inputs, rule, result: { topology: topo, battery }, limitations, questions: [{ code: "q_outage_circuits" }] })];
  }
  if (topo === "on_grid") {
    return [record({ dimension: "outage", id: "outage.behaviour", code: "outage_on_grid", status: "stated", outcome: "attention", inputs, rule, result: { topology: topo, battery }, limitations, questions: [{ code: "q_outage_backup" }] })];
  }
  return [record({
    dimension: "outage", id: "outage.behaviour", code: "outage_unknown", status: "incomplete", outcome: "attention", inputs, rule, result: { topology: topo, battery }, limitations,
    missing: [missing("system_type", "proposal", "q_outage_backup")], questions: [{ code: "q_outage_backup" }],
  })];
}
