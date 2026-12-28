// lib/workspaceFiles.js — the files a workspace keeps in storage, removed with it. Server only (service role).
//
// Deleting a workspace deletes its rows (every table hangs off companies), but storage is not a table: the photos of clients' roofs and
// houses, signed-handover photos, proofs of payment and the documents of a bank file all stayed behind after "delete my workspace"
// (2026-12-28), and so did the photos of a deleted quote and of every demo workspace the nightly clean-up removes.

/** bucket -> the folders of one workspace in it (the paths each upload uses) */
const FOLDERS = (companyId) => [
  ["public-media", `logos/${companyId}`],
  ["public-media", `roofs/${companyId}`],
  ["job-photos", companyId],
  ["pay-proofs", companyId],
  ["service-photos", companyId],
  ["deal-docs", companyId],
];
const PAGE = 100;

/** Every file under a folder, at any depth (a storage listing answers one level at a time; a folder is an entry with no id). */
async function filesUnder(bucket, folder, depth = 0) {
  const out = [];
  for (let offset = 0; offset < 100 * PAGE; offset += PAGE) {
    const { data, error } = await bucket.list(folder, { limit: PAGE, offset });
    if (error) throw new Error(error.message || "list_failed");
    for (const f of data || []) {
      const path = `${folder}/${f.name}`;
      if (f.id) out.push(path);
      else if (depth < 6) out.push(...await filesUnder(bucket, path, depth + 1));
    }
    if ((data || []).length < PAGE) break;
  }
  return out;
}

async function removeFolder(storage, name, folder, keep = () => true) {
  const bucket = storage.from(name);
  const files = (await filesUnder(bucket, folder)).filter(keep);
  for (let i = 0; i < files.length; i += PAGE) {
    const { error } = await bucket.remove(files.slice(i, i + PAGE));
    if (error) throw new Error(error.message || "remove_failed");
  }
  return files.length;
}

const ID = /^[0-9a-f-]{36}$/i;   // never an empty folder name, which would be the whole bucket

/** @returns {Promise<{ removed: number, failed: string[] }>} never throws; a bucket that does not exist yet simply fails its line */
export async function removeWorkspaceFiles(storage, companyId, userIds = []) {
  const res = { removed: 0, failed: [] };
  if (!ID.test(String(companyId || ""))) return res;
  const jobs = [...FOLDERS(companyId), ...userIds.filter((u) => ID.test(String(u))).map((u) => ["public-media", `avatars/${u}`])];
  for (const [bucket, folder] of jobs) {
    try { res.removed += await removeFolder(storage, bucket, folder); }
    catch (e) { res.failed.push(`${bucket}: ${e?.message || e}`); }
  }
  return res;
}

/** The photos of one deleted quote: the site photos and the roof picture. Never throws. */
export async function removeProjectFiles(storage, companyId, projectId) {
  if (!ID.test(String(companyId || "")) || !ID.test(String(projectId || ""))) return;
  try { await removeFolder(storage, "job-photos", `${companyId}/${projectId}`); } catch (e) { console.error("[files] job photos not removed:", e?.message); }
  try { await removeFolder(storage, "public-media", `roofs/${companyId}`, (p) => p.startsWith(`roofs/${companyId}/${projectId}-`)); } catch (e) { console.error("[files] roof picture not removed:", e?.message); }
}
