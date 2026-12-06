// lib/brand.js — the names, in one place (Batch 6, 2026-12-05; the first name, Montaj, was replaced in Batch 7 the same day).
// VoltMira is the company; My VoltMira is the free side for homeowners (estimate, offer check, their account). Its free
// software for solar installers and engineers is VoltMira Studio. The app's own tools hub, once also called "Studio", is
// now "Atelier" (lib/i18n.js nav_studio), so the two never share a name. The logo stays the one VoltMira logo
// (lib/Logo.jsx); "Studio" is set beside it as plain text, never drawn into it.
// What the company itself says or does ("the VoltMira team", "a VoltMira check") keeps the plain name.
export const BRAND = "VoltMira";
export const PRO_NAME = "Studio";
export const PRO_BRAND = `${BRAND} ${PRO_NAME}`;

/** A browser-tab title in the installer app: "Quotes | VoltMira Studio". */
export const proTitle = (text) => `${text} | ${PRO_BRAND}`;
