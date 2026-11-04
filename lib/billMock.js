// lib/billMock.js: two invented bills for trying the upload on a development machine without a model key (BILL_READ=mock).
//
// Nothing here is read from the file that was uploaded: the preview hands out these two, one after the other, in the exact shape
// lib/billReader.js returns, so the review screen, the warnings and the recalculation can all be tried. They are plainly marked as
// synthetic, and lib/billRoute.js refuses to use them when NODE_ENV is "production".
const v = (value, quote, check = "verified", extra = {}) => ({ value, page: 1, quote, check, ...extra });

export const MOCK_BILLS = [
  // a text PDF whose every value was found in its text
  {
    source: "text",
    supplier: v("Synthetic bill (development preview)", "Synthetic bill (development preview)"),
    period: { start: v("2026-09-01", "Billing period: 01.09.2026 - 30.09.2026"), end: v("2026-09-30", "Billing period: 01.09.2026 - 30.09.2026"), days: 30 },
    consumption: v(412, "Energy consumed: 412 kWh"), day: null, night: null,
    tariff: v(2.64, "Tariff: 2.64 MDL/kWh", "verified", { currency: "MDL" }),
    amountDue: v(1087.68, "Total to pay: 1087.68 MDL", "verified", { currency: "MDL" }),
    meter: null, suggestedKwh: null, flags: [],
  },
  // a photo: nothing to compare the words with, and the meter readings do not agree with the printed figure
  {
    source: "image",
    supplier: null,
    period: { start: v("2026-10-01", "01.10.2026", "image"), end: v("2026-10-31", "31.10.2026", "image"), days: 31 },
    consumption: v(430, "430 kWh", "image"), day: null, night: null, tariff: null, amountDue: null,
    meter: { previous: 1000, current: 1441, multiplier: 1, expectedKwh: 441 }, suggestedKwh: null,
    flags: [{ code: "meter_mismatch", field: "consumption", expectedKwh: 441 }],
  },
];
