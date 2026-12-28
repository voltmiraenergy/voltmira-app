// lib/tabRow.js: a row of tabs that scrolls sideways (a phone) shows the tab that is open. Only the row moves, never the page.
// The names widen once the site's font is in, so on a first load the place is worked out again then. Returns a stop function for an
// effect's clean-up.

/** Where the row has to be scrolled so the tab sits in its middle (the browser keeps it between the two ends). */
export const tabPlace = (row, tab) => {
  const x = tab.offsetParent === row ? tab.offsetLeft : tab.offsetLeft - row.offsetLeft;
  return x - (row.clientWidth - tab.offsetWidth) / 2;
};

export function showTab(row, tab, { smooth = false, fonts = globalThis.document?.fonts } = {}) {
  if (!row || !tab) return () => {};
  let live = true;
  const go = (behavior) => { if (live && row.scrollWidth > row.clientWidth) row.scrollTo({ left: tabPlace(row, tab), behavior }); };
  go(smooth ? "smooth" : "auto");
  if (fonts && fonts.status !== "loaded") fonts.ready.then(() => go("auto"));
  return () => { live = false; };
}
