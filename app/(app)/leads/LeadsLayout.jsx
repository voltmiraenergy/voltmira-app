"use client";
// app/(app)/leads/LeadsLayout.jsx — the Leads page's two columns: the list, and "Where your leads come from" beside it.
// The side panel can be hidden with one tap; the list then takes the whole width and a small "show" button waits
// beside the status tabs. The choice is remembered in this browser (localStorage), nowhere else.
import { useEffect, useState } from "react";
import { t } from "../../../lib/i18n.js";

const KEY = "vm-leads-sources";
const Chart = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 3v16a2 2 0 0 0 2 2h16" /><path d="M7 16h3M7 11h8M7 6h12" />
  </svg>
);

export default function LeadsLayout({ lang, tabs, side, hasSide = true, children }) {
  // shown until the browser says otherwise, so the server and the first paint agree
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    try { if (localStorage.getItem(KEY) === "hidden") setHidden(true); } catch { /* no storage: stays shown */ }
  }, []);
  const set = (v) => {
    setHidden(v);
    try { if (v) localStorage.setItem(KEY, "hidden"); else localStorage.removeItem(KEY); } catch { /* not remembered, still applied */ }
  };
  const solo = hidden || !hasSide;
  return (
    <div className={"ld-layout" + (solo ? " is-solo" : "")}>
      <div className="ld-main-col">
        <div className="ld-tabs-row">
          {tabs}
          {hidden && hasSide && (
            <button type="button" className="btn ghost sm ld-show" onClick={() => set(false)} aria-controls="ld-side">
              <Chart />{t("lead_attr_show", lang)}
            </button>
          )}
        </div>
        {children}
      </div>
      {!solo && (
        <aside className="ld-side-col" id="ld-side">
          <div className="ld-side-wrap">
            {side}
            <button type="button" className="btn ghost sm ld-hide" onClick={() => set(true)}>{t("lead_attr_hide", lang)}</button>
          </div>
        </aside>
      )}
    </div>
  );
}
