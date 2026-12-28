"use client";
// components/DemoChip.jsx: the demo workspace's notice, one slim line at the top of the page, so it never stands over a card or a
// button (until 2026-12-25 it was a chip fixed in the corner, and it covered whatever scrolled under it). It always stays, since the
// demo is for looking only (docs/features/fee-lockdown.md). The sentence ("example data, nothing is real") is in the line itself; a
// phone has room for the tag and the link only, and a tap on the tag opens the sentence under them.
import { useState } from "react";
import Link from "next/link";

export default function DemoChip({ badge, note, cta }) {
  const [open, setOpen] = useState(false);
  return (
    <aside className={"demo-chip" + (open ? " is-open" : "")} aria-label={badge}>
      <span className="demo-badge">{badge}</span>
      <button type="button" className="demo-badge" aria-expanded={open} aria-controls="demo-note" onClick={() => setOpen(!open)}>{badge}</button>
      <p className="demo-note" id="demo-note">{note}</p>
      <Link className="demo-cta" href="/login?mode=signup">{cta}</Link>
    </aside>
  );
}
