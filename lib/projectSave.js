// lib/projectSave.js: the quote editor's autosave as ONE write that tells the truth.
//
// It used to write the main columns, call that "Saved", and then send nine more updates (BOM, options, roof design, coordinates, client
// e-mail, tariff mode, battery kWh, currency, Ukraine plan) that nobody waited for: if one failed for any reason but a missing column, the
// screen still said "Saved" while that part of the quote was lost. Now every column goes in one request. A workspace whose database has
// not had a migration yet (the column does not exist) gets the same write without exactly that column, and only that: any other failure is
// a failure, and the caller says so.
//
// Pure apart from the `update` it is handed, so it is tested without a database (lib/projectSave.test.js).

/** The error message of a save that reached the database and changed nothing. */
export const NO_ROW = "no_row";

/** Columns added by later migrations: a database without one of them still saves everything else. Any other column is required. */
export const OPTIONAL_COLUMNS = ["batt_kwh", "options", "bom", "lat", "lon", "site_design", "client_email", "tariff_mode", "ua_plan", "offer_currency", "offer_price"];

/** The column a "does not exist" error names (PostgREST's schema-cache wording or Postgres's own), or null for any other error. */
export function missingColumn(error) {
  const m = String((error && (error.message || error.details)) || "");
  const a = /Could not find the '([a-z_0-9]+)' column/i.exec(m);
  if (a) return a[1];
  const b = /column "([a-z_0-9]+)"(?: of relation "[^"]+")? does not exist/i.exec(m);
  return b ? b[1] : null;
}

/**
 * Write `row` with `update(row) -> { error }`, dropping only optional columns the database does not have.
 * @param {(row: object) => Promise<{ error: any, data?: object[] }>} update   data: the rows written, when asked back
 * @param {object} row
 * @param {{ skip?: Set<string>, optional?: string[] }} [o]   skip: columns already known to be missing (not sent at all)
 * @returns {Promise<{ error: any, dropped: string[], rows?: object[] }>}   dropped: the optional columns left out (known missing ones included)
 */
export async function saveProjectRow(update, row, { skip = new Set(), optional = OPTIONAL_COLUMNS } = {}) {
  const body = { ...row };
  const dropped = [];
  for (const c of skip) if (c in body && optional.includes(c)) { delete body[c]; dropped.push(c); }
  // at most one retry per optional column: a database cannot be missing more than all of them
  for (let i = 0; i <= optional.length; i++) {
    const { error, data } = await update(body);
    // The database answers an update that matched no row without an error: the sign-in has ended (the row rules then hide the quote), or the
    // quote was deleted. `update` asks for the row back, so an empty answer is a failure and never "Saved".
    if (!error && Array.isArray(data) && data.length === 0) return { error: new Error(NO_ROW), dropped };
    if (!error) return { error: null, dropped, ...(Array.isArray(data) ? { rows: data } : {}) };
    const col = missingColumn(error);
    if (!col || !(col in body) || !optional.includes(col)) return { error, dropped };
    delete body[col];
    dropped.push(col);
  }
  return { error: new Error("save_retries"), dropped };
}
