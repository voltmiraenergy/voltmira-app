"use client";
// app/my/_components/LoginLang.jsx: the language choice for a visitor who is not signed in yet. It sets the same cookie the rest of the site
// remembers (voltmira_lang, a year, no identity in it) and shows the page again in that language. After sign-in the choice becomes the profile's.
import { useRouter } from "next/navigation";

const LANGS = [["ro", "RO", "Română"], ["en", "EN", "English"], ["ru", "RU", "Русский"]];

function rememberLang(code) {
  document.cookie = `voltmira_lang=${code}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}

export default function LoginLang({ lang, label }) {
  const router = useRouter();
  function choose(next) {
    if (next === lang) return;
    rememberLang(next);
    router.refresh();
  }
  return (
    <div className="langs" role="group" aria-label={label}>
      {LANGS.map(([code, short, name]) => (
        <button key={code} type="button" lang={code} aria-pressed={code === lang} aria-label={name} title={name} onClick={() => choose(code)}>{short}</button>
      ))}
    </div>
  );
}
