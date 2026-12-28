"use client";
// components/MoreMenu.jsx — a "more" button (three dots) that opens a small menu of secondary actions,
// so a row keeps one clear main button. Keyboard: Enter or Space opens it, the arrows move, Escape
// closes and gives focus back; a click outside closes it. Near the bottom of the screen it opens upward, and always towards the side with more room.
//   items    [{ label, onClick | href, blank?, danger?, disabled? }]  (falsy entries are skipped; href: a link, blank: in a new tab)
//   label    the button's accessible name ("More actions")
//   text     optional: the button shows this word beside the dots ("Mai mult"), for a header where an icon alone is too quiet
//   trigger  optional: { className, children }, a button of the caller's own instead of the dots (a choice behind one action)
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Ellipsis } from "lucide-react";
import "./moreMenu.css";

const ENTRIES = '[role="menuitem"]:not([disabled])';

export default function MoreMenu({ items, label, disabled = false, text = null, trigger = null }) {
  const list = (items || []).filter(Boolean);
  const [open, setOpen] = useState(false);
  const [up, setUp] = useState(false);
  const [left, setLeft] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    wrap.current?.querySelector(ENTRIES)?.focus();
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);

  function toggle() {
    if (!open) {
      const r = btn.current?.getBoundingClientRect();
      setUp(!!r && r.bottom + 46 * list.length + 24 > window.innerHeight);
      setLeft(!!r && r.right < window.innerWidth - r.left);
    }
    setOpen((v) => !v);
  }

  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); setOpen(false); btn.current?.focus(); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const els = [...(wrap.current?.querySelectorAll(ENTRIES) || [])];
    const at = els.indexOf(document.activeElement);
    els[(at + (e.key === "ArrowDown" ? 1 : -1) + els.length) % els.length]?.focus();
  }

  if (!list.length) return null;
  const words = text || trigger;
  const entry = (it) => {
    const p = { role: "menuitem", className: "mm-item" + (it.danger ? " danger" : "") };
    const close = () => setOpen(false);
    if (it.href && /^\/(?!\/)/.test(it.href) && !it.blank) return <Link key={it.label} {...p} href={it.href} onClick={close}>{it.label}</Link>;
    if (it.href) return <a key={it.label} {...p} href={it.href} onClick={close} {...(it.blank ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{it.label}</a>;
    return <button key={it.label} type="button" {...p} disabled={it.disabled} onClick={() => { close(); it.onClick?.(); }}>{it.label}</button>;
  };
  return (
    <div className="mm" ref={wrap} onKeyDown={onKey}>
      <button ref={btn} type="button" className={trigger ? trigger.className : text ? "btn ghost mm-btn mm-text" : "dx-btn icon mm-btn"} disabled={disabled} onClick={toggle}
        aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={words ? undefined : label} title={words ? undefined : label}>
        {trigger ? trigger.children : <><Ellipsis size={16} aria-hidden="true" />{text}</>}
      </button>
      {open && (
        <div id={id} className={"mm-list" + (up ? " up" : "") + (left ? " left" : "")} role="menu" aria-label={label}>
          {list.map(entry)}
        </div>
      )}
    </div>
  );
}
