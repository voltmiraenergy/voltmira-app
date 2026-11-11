"use client";
// app/my/_components/LangSwitch.jsx: the language of the workspace. The choice is kept on the person's profile and in the shared language
// cookie (so the public pages open in it too), then the page is rendered again in it.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api.js";

const LANGS = [["ro", "RO", "Română"], ["en", "EN", "English"], ["ru", "RU", "Русский"]];

export default function LangSwitch({ lang, label }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function choose(next) {
    if (busy || next === lang) return;
    setBusy(true);
    const r = await api("PATCH", "/api/my/settings", { lang: next });
    setBusy(false);
    if (r.ok) router.refresh();
  }
  return (
    <div className="langs" role="group" aria-label={label}>
      {LANGS.map(([code, short, name]) => (
        <button key={code} type="button" lang={code} aria-pressed={code === lang} aria-label={name} title={name} disabled={busy} onClick={() => choose(code)}>{short}</button>
      ))}
    </div>
  );
}
