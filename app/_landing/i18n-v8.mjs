// i18n-v8.mjs — copy for the v8 homepage. The English is in app/_landing/landing-v8.html; `en` here only overrides the metadata
// that v6's English dictionary would otherwise put back. ro / ru / uk live in their own files (one language each, so each can be
// read and reviewed on its own). Merged over i18n-v6 and i18n-v7 by lib/landing.js.
import { RO } from "./i18n-v8-ro.mjs";
import { RU } from "./i18n-v8-ru.mjs";
import { UK } from "./i18n-v8-uk.mjs";

export const I18N_V8 = {
  en: {
    meta_title: "VoltMira: Independent Solar Estimates and Offer Checks",
    meta_desc: "Your independent energy advisor. Size a solar system for your roof from real PVGIS sun data, or check a solar offer you received. No commissions, no panels to sell.",
    og_title: "VoltMira: your independent energy advisor",
  },
  ro: RO, ru: RU, uk: UK,
};
