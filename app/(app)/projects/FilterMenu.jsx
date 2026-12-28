"use client";
// app/(app)/projects/FilterMenu.jsx — the one "Filters" menu of the offers list (Studio rework, 2026-12-26): the questions
// the list can answer (who read it again and again, what expired, what is stuck) with how many offers each holds, and the
// order of the rows. The page builds every address on the server, keeping the other filters, so this only opens and closes.
//   groups [{ title, items: [{ key, label, n?, on, href }] }]   an item that is on links to the list without it
import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";

export default function FilterMenu({ label, groups, count = 0 }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const btn = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { setOpen(false); btn.current?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  return (
    <div className="q-fm" ref={wrap}>
      <button ref={btn} type="button" className="dx-btn" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls={open ? id : undefined}>
        <SlidersHorizontal size={15} aria-hidden="true" />{label}{count > 0 && <span className="dx-count">{count}</span>}
      </button>
      {open && (
        <div id={id} className="q-fm-pop">
          {groups.map((g) => (
            <section key={g.title} aria-label={g.title}>
              <h2>{g.title}</h2>
              <ul>
                {g.items.map((it) => (
                  <li key={it.key}>
                    <Link href={it.href} className={it.on ? "on" : ""} aria-current={it.on ? "true" : undefined} onClick={() => setOpen(false)}>
                      {it.label}{it.n != null && <span>{it.n}</span>}
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
