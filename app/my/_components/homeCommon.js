"use client";
// app/my/_components/homeCommon.js: what the four home sections share in the browser: filling {placeholders}, one call at a time with its
// message, the page refreshed from the server after a change (the server's rows are the truth, never a copy kept here), and field errors.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorKey } from "./api.js";

/** "{name}" placeholders from a plain object (the same rule as lib/my/copy.js fill, without shipping the whole copy table to the browser). */
export const fill = (s, p) => String(s || "").replace(/\{(\w+)\}/g, (_, k) => (p && p[k] != null ? String(p[k]) : `{${k}}`));

export function useHomeCall(c) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: false });
  const [errors, setErrors] = useState({});
  /** Run one call; on success show `okText` (or the answer's own) and refresh the page's rows. Resolves to the answer. */
  async function run(method, url, body, okText) {
    if (busy) return null;
    setBusy(true); setMsg({ text: "", ok: false }); setErrors({});
    const r = await api(method, url, body);
    setBusy(false);
    if (r.ok) {
      setMsg({ text: typeof okText === "function" ? okText(r.body || {}) : okText || "", ok: true });
      router.refresh();
      return r;
    }
    if (r.status === 400 && r.body && r.body.fields) { setErrors(r.body.fields); setMsg({ text: c.fe_invalid, ok: false }); return r; }
    setMsg({ text: c[errorKey(r)] || c.err_generic, ok: false });
    return r;
  }
  const fieldError = (k) => (errors[k] ? c["fe_" + errors[k]] || c.fe_invalid : "");
  return { busy, msg, setMsg, errors, run, fieldError };
}
