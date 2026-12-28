"use client";
// components/EditorGroup.jsx: a named group of the quote page's optional panels (the equipment list and checks; the battery and the surplus;
// the offer's variants and financing), folded behind one line that says what is inside. The essentials (client, system, price, payback)
// are never in a group. A group starts open when the quote already uses something in it (`used`), so nothing in use is ever hidden; after
// that the person's own choice is kept on this device. A link to something inside (#workflow, say) opens it. Works the same on a phone
// and a computer. `lazy`: what is inside is read from the server, so it is only drawn once opened. Marked data-keep so the phone's own folding (components/FoldColumn.jsx) leaves it alone.
import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

const KEY = (id) => "vm_qgroup_" + id;

export default function EditorGroup({ id, title, summary, used = false, lazy = false, children }) {
  const ref = useRef(null);
  const [open, setOpen] = useState(used);
  // the choice made on this device wins over the default (read after the first paint, so the server and the browser agree)
  useEffect(() => {
    try { const v = localStorage.getItem(KEY(id)); if (v === "1" || v === "0") setOpen(v === "1"); } catch { /* storage blocked */ }
  }, [id]);
  useEffect(() => {
    const check = () => {
      try {
        const target = location.hash && document.querySelector(location.hash);
        if (target && ref.current?.contains(target)) setOpen(true);
      } catch { /* not a selector */ }
    };
    const t = setTimeout(check, 0);
    window.addEventListener("hashchange", check);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", check); };
  }, []);
  const toggle = () => setOpen((o) => {
    try { localStorage.setItem(KEY(id), o ? "0" : "1"); } catch { /* not remembered, still switches */ }
    return !o;
  });
  return (
    <section ref={ref} className={"qgroup" + (open ? " open" : "")} aria-labelledby={"qg-" + id}>
      <button type="button" className="qgroup-h" id={"qg-" + id} aria-expanded={open} aria-controls={"qgb-" + id} onClick={toggle}>
        <span className="qgroup-t">{title}</span>
        <span className="qgroup-s">{summary}</span>
        <ChevronDown className="qgroup-c" size={18} strokeWidth={2} aria-hidden="true" />
      </button>
      <div className="qgroup-b stack" id={"qgb-" + id} hidden={!open}>{(open || !lazy) && children}</div>
    </section>
  );
}
