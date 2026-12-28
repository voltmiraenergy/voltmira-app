"use client";
// app/my/_components/LangSwitch.jsx: the language of the workspace. The choice is kept on the person's profile and in the shared language
// cookie (so the public pages open in it too), then the page is rendered again in it. Drawn as the flag menu of the sign-in page and the
// rest of the site (2026-12-22, on the user's wish), no longer as three letters.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "./api.js";
import { FlagLangMenu } from "./LoginLang.jsx";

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
  return <FlagLangMenu lang={lang} label={label} onPick={choose} busy={busy} />;
}
