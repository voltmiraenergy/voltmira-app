// app/_verify/handoff.js: an offer dropped on the homepage, picked up here. The homepage keeps the File in this browser's own IndexedDB for one
// hop (public/landing/v16/drop.js writes it under the same names); nothing is uploaded. This page takes it once and deletes it; anything older
// than ten minutes is ignored and deleted. `#quick` in the address (the homepage's "type the numbers" link) asks for the typed form instead.
// When IndexedDB is unavailable (a private window, blocked storage) there is simply nothing to take.
export const HANDOFF_DB = "voltmira-handoff";
export const HANDOFF_STORE = "h";
export const HANDOFF_KEY = "offer";
export const HANDOFF_MAX_AGE_MS = 10 * 60 * 1000;

function openDb() {
  return new Promise((resolve) => {
    try {
      if (!window.indexedDB) return resolve(null);
      const req = window.indexedDB.open(HANDOFF_DB, 1);
      req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(HANDOFF_STORE)) req.result.createObjectStore(HANDOFF_STORE); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch { resolve(null); }
  });
}

/** @returns {Promise<{kind:"file", file: File} | {kind:"quick"} | null>} */
export async function takeHandoff() {
  if (location.hash === "#quick") return { kind: "quick" };
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(HANDOFF_STORE, "readwrite");
      const store = tx.objectStore(HANDOFF_STORE);
      const get = store.get(HANDOFF_KEY);
      get.onsuccess = () => {
        const v = get.result;
        store.delete(HANDOFF_KEY);
        const fresh = v && v.file && typeof v.at === "number" && Date.now() - v.at < HANDOFF_MAX_AGE_MS;
        resolve(fresh ? { kind: "file", file: v.file } : null);
      };
      get.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
