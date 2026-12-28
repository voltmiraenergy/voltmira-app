// app/(app)/catalog/page.jsx — the installer's equipment library. Panels,
// inverters, batteries, mounting and extras with real prices, reused on quotes
// to build a bill of materials that drives the real cost.
import "../dx.css";
import "./catalog.css";
import { supabaseServer } from "../../../lib/supabase.js";
import { currentCompany } from "../../../lib/session.js";
import { normLang } from "../../../lib/i18n.js";
import CatalogManager from "./CatalogManager.jsx";
import { appTitle } from "../../../lib/pageTitle.js";
import { notFound } from "next/navigation";
import { holdsStock, catalogOn } from "../../../lib/stockFollow.js";

export const dynamic = "force-dynamic";
export const generateMetadata = appTitle("nav_catalog");

// Back in the menu by default since 2026-12-23 (the user: "bring back the catalog page"). CATALOG_PAGE=off hides it
// again: out of the menu, and the address answers 404 (lib/stockFollow.js catalogOn).
export default async function CatalogPage() {
  if (!catalogOn()) notFound();
  const sb = await supabaseServer();
  const co = await currentCompany();
  const lang = normLang(co?.lang);
  const { data: products } = await sb.from("products").select("*").order("created_at", { ascending: true });

  // Live inventory usage: count how many units of each product are tied up in
  // quotes' bills of materials. `committed` = signed jobs not installed yet (units
  // that will leave the warehouse, deducted from availability; at the installation
  // the server takes them from the count itself, lib/stockServer.js, so an
  // installed job holds nothing); `reserved` = open quotes (draft/sent, a soft
  // signal). Derived on read, so it self-corrects when a quote is deleted or marked
  // lost: there's nothing to reverse. Degrades to empty if the bom column isn't
  // there yet (pre add-quote-bom.sql).
  const committed = {}, reserved = {};
  // How many quotes each product appears on, won or not. Stock tells you what
  // is in the warehouse; this tells you what you actually sell — the two answer
  // different questions, and only the second says what to reorder.
  const usedIn = {};
  const { data: quotes, error: qErr } = await sb.from("projects").select("bom,status,install_progress,market");
  if (!qErr) {
    for (const pr of quotes || []) {
      if (!Array.isArray(pr.bom)) continue;
      const bucket = pr.status === "won" ? (holdsStock(pr) ? committed : null) : (pr.status === "lost" ? null : reserved);
      const seen = new Set();
      for (const l of pr.bom) {
        const id = l?.productId;
        if (!id) continue;
        // one quote counts once, however many lines reference the product
        if (!seen.has(id)) { usedIn[id] = (usedIn[id] || 0) + 1; seen.add(id); }
        if (bucket) bucket[id] = (bucket[id] || 0) + (Number(l.qty) || 0);
      }
    }
  }

  return <CatalogManager initial={products || []} lang={lang} market={co?.default_market || "MD"}
    committed={committed} reserved={reserved} usedIn={usedIn} />;
}
