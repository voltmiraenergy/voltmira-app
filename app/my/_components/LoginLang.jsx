"use client";
// app/my/_components/LoginLang.jsx: the language choice for a visitor who is not signed in yet, drawn like the homepage's (flag, code, a small
// chevron; the list shows each language by its flag and own name, the current one on a grey ground, never a tick). It sets the same cookie
// the rest of the site remembers (voltmira_lang, a year, no identity in it) and shows the page again in that language; the form keeps what
// was typed. After sign-in the choice becomes the profile's. Closes on Escape, a click outside, or a choice; arrow keys move in the list.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const LANGS = [["ro", "RO", "Română"], ["en", "EN", "English"], ["ru", "RU", "Русский"]];

function Flag({ code }) {
  if (code === "ro") {
    return <svg viewBox="0 0 21 15" className="lf" aria-hidden="true"><rect width="7" height="15" fill="#002B7F" /><rect x="7" width="7" height="15" fill="#FCD116" /><rect x="14" width="7" height="15" fill="#CE1126" /></svg>;
  }
  if (code === "ru") {
    return <svg viewBox="0 0 21 15" className="lf" aria-hidden="true"><rect width="21" height="5" fill="#fff" /><rect y="5" width="21" height="5" fill="#0039A6" /><rect y="10" width="21" height="5" fill="#D52B1E" /></svg>;
  }
  return (
    <svg viewBox="0 0 21 15" className="lf" aria-hidden="true">
      <rect width="21" height="15" fill="#012169" />
      <path d="M0 0l21 15M21 0L0 15" stroke="#fff" strokeWidth="3" />
      <path d="M0 0l21 15M21 0L0 15" stroke="#C8102E" strokeWidth="1.6" />
      <path d="M10.5 0v15M0 7.5h21" stroke="#fff" strokeWidth="5" />
      <path d="M10.5 0v15M0 7.5h21" stroke="#C8102E" strokeWidth="3" />
    </svg>
  );
}

function rememberLang(code) {
  document.cookie = `voltmira_lang=${code}; path=/; max-age=31536000; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
}

// Arriving with ?lang= (the homepage's links carry the language being read) counts as the choice: it is remembered, so the account a first
// sign-in creates is in that language, and taken off the address, so a later choice from this menu is not overruled by it.
function dropLangParam() {
  try {
    const u = new URL(window.location.href);
    if (!u.searchParams.has("lang")) return;
    u.searchParams.delete("lang");
    window.history.replaceState(window.history.state, "", u.pathname + u.search + u.hash);
  } catch { /* an old browser: the address keeps it, harmlessly */ }
}

export default function LoginLang({ lang, label }) {
  const router = useRouter();
  useEffect(() => {
    try { if (new URLSearchParams(window.location.search).get("lang") === lang) { rememberLang(lang); dropLangParam(); } } catch { /* storage or URL blocked */ }
  }, [lang]);
  return <FlagLangMenu lang={lang} label={label} onPick={(code) => { rememberLang(code); dropLangParam(); router.refresh(); }} />;
}

// The menu itself (flag, code, chevron; the list of the three by flag and own name), shared with the signed-in pages' switch
// (LangSwitch.jsx, 2026-12-22: the flags there too, as on the rest of the site). onPick runs for a language other than the current one.
export function FlagLangMenu({ lang, label, onPick, busy = false }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);
  const cur = LANGS.find(([code]) => code === lang) || LANGS[0];

  useEffect(() => {
    if (!open) return undefined;
    const node = wrap.current;
    const outside = (e) => { if (node && !node.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { setOpen(false); if (btn.current) btn.current.focus(); } };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", esc);
    const sel = node && node.querySelector('[role="option"][aria-selected="true"]');
    if (sel) sel.focus();
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", esc); };
  }, [open]);

  function choose(code) {
    setOpen(false);
    if (btn.current) btn.current.focus();
    if (code === lang) return;
    onPick(code);
  }

  function move(e) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const opts = [...wrap.current.querySelectorAll('[role="option"]')];
    const i = opts.indexOf(document.activeElement);
    const to = opts[(i + (e.key === "ArrowDown" ? 1 : opts.length - 1)) % opts.length];
    if (to) to.focus();
  }

  return (
    <div className={"lm" + (open ? " open" : "")} ref={wrap}>
      <button ref={btn} type="button" className="lm-btn" aria-haspopup="listbox" aria-expanded={open} aria-label={`${label}: ${cur[2]}`} disabled={busy} onClick={() => setOpen((o) => !o)}>
        <Flag code={cur[0]} />
        <span className="lm-code">{cur[1]}</span>
        <svg className="lm-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <div className="lm-menu" role="listbox" aria-label={label} onKeyDown={move}>
        {LANGS.map(([code, , name]) => (
          <button key={code} type="button" role="option" className="lm-opt" lang={code} aria-selected={code === lang} tabIndex={open ? 0 : -1} onClick={() => choose(code)}>
            <Flag code={code} />
            <span>{name}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
