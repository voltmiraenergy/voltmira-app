// app/my/_components/api.js: how the workspace's browser code calls its own routes. Same origin only, cookies only, JSON only.
// It never sees a token (the session cookie is HttpOnly) and never talks to the database.
export async function api(method, url, body) {
  try {
    const res = await fetch(url, { method, credentials: "same-origin", headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null;
    try { json = await res.json(); } catch { /* no body */ }
    return { ok: res.ok, status: res.status, body: json, network: false };
  } catch {
    return { ok: false, status: 0, body: null, network: true };
  }
}

/** The copy key for a failed call. */
export function errorKey(r) {
  if (r.network) return "err_network";
  if (r.status === 429) return "err_rate";
  if (r.status === 401) return "err_signed_out";
  if (r.status === 409 && r.body && r.body.error === "limit_reached") return "err_limit";
  if (r.status === 404) return "err_not_found";
  if (r.status === 503) return "err_unavailable";
  return "err_generic";
}
