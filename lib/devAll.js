// lib/devAll.js: the switches `npm run dev:all` sets for the app on your laptop (2026-12-23, the user: "turn everything on", "on my laptop now
// without the cned map please"). scripts/dev-my.mjs --all starts the local My VoltMira stand-in and the app with these on top of .env.local.
//
// Every value is written out. Next.js keeps a value that is already in the environment over the .env files, but treats an empty one as unset
// and fills it from .env.local, so "off" is spelled out: a line in .env.local can turn on nothing that must stay off here.
//
// Nothing here changes the live site. docs/deploy/launch-sheet.md lists what to set in Vercel at the next deploy (there the two readers are
// "on" with their key and limiter, never "mock", which works only outside production).

/** Turned on. Each is read by one function, checked in lib/devAll.test.js. */
export const DEV_ALL_ON = Object.freeze({
  CATALOG_PAGE: "on",            // the Catalog and stock that follows the jobs (on by default since 2026-12-23 anyway)
  ESTIMATE_PAGE: "on",           // the installer's public estimate page
  OFFER_NEARBY: "on",            // nearby systems' production on the client's offer
  OFFER_TRACKING: "on",          // reading time per section of the offer
  OFFER_FINANCING: "on",         // the bank loan section of the client's offer
  OFFER_SUPPORT: "on",           // the support programme section of the client's offer
  REPORT_PDF: "on",              // "Download the report" on a saved check
  NEXT_PUBLIC_VOLTMIRA_AI: "on", // the website lead form, the proposal and lead assistants, BOM generation, the study reader
  OFFER_READ: "mock",            // the offer reader in preview: a fixed sample, no AI call, nothing leaves the laptop
  BILL_READ: "mock",             // the bill reader the same way
  MY_GOOGLE: "on",               // "Continue with Google" on My VoltMira: the stand-in's own chooser page plays Google, nothing goes to Google
});

/** Kept off, written out. */
export const DEV_ALL_OFF = Object.freeze({
  CNED_DATA: "off",              // the user's word: everything but the CNED map (and CNED has not agreed in writing)
  JOB_FEES: "off",               // everything is free
  PACK_PAYWALL: "off",
  QSIGN_MOCK: "off",             // local Studio writes to the installers' live database: no simulated signature on a real client's offer
  EFACTURA_SIMULATION: "off",    // nor a made-up fiscal number
  FUNNEL_COUNT: "off",           // locked until the privacy page covers the counts
  MSIGN_ENABLED: "off",          // until the MSign contract exists
  SFS_ENABLED: "off",            // until SFS access exists
});

/** The environment for `npm run dev:all`: the base (with the stand-in's address) and both lists on top. */
export function devAllEnv(base = {}) {
  return { ...base, ...DEV_ALL_ON, ...DEV_ALL_OFF };
}
