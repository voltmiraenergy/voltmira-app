// app/(app)/studio/stageTone.js: a Studio stage or health colour name (jobs-data.js, monitoring) to the shared tag
// (components/ui/Tag.jsx). The colour names stay in the data; what they look like is decided in one place.
import { tagClass } from "../../../components/ui/tagClass.js";

const STAGE_TONE = { blue: "info", amber: "warn", "green-soft": "ok", green: "ok", red: "bad" };

/** The class list for a stage chip: the shared tag in the stage's tone, plus .pv-stage as a layout hook. */
export const stageClass = (chip) => tagClass(STAGE_TONE[chip], { className: "pv-stage" });
