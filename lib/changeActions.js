"use server";
// lib/changeActions.js — the one action behind every button that signs, loses, reopens or deletes an offer, or records a
// step of a job (lib/changeServer.js has the rules). Called without `confirmed` it either does the change, when nothing
// needs asking, or answers with what would happen, for the question on screen (components/ChangeHost.jsx).
import { revalidatePath } from "next/cache";
import { changeCtx } from "./changeCtx.js";
import { runChange } from "./changeServer.js";

/**
 * @param {{ kind: "won"|"lost"|"reopen"|"delete"|"step"|"grid"|"column", ids: string[], step?: string, done?: boolean, date?: string, patch?: object, column?: string }} change
 * @param {{ confirmed?: boolean, dry?: boolean }} [o]
 */
export async function changeJob(change, { confirmed = false, dry = false } = {}) {
  const ctx = await changeCtx();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const r = await runChange(ctx, change, { confirmed: confirmed === true, dry: dry === true });
  if (r.done) {
    for (const p of ["/projects", "/dashboard", "/jobs", "/grid", "/documents"]) revalidatePath(p);
    if (change.ids.length === 1 && change.kind !== "delete") revalidatePath(`/projects/${change.ids[0]}`);
  }
  return r;
}
