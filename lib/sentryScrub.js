// lib/sentryScrub.js — what an error report may carry from a consumer route.
//
// Error monitoring is off until a DSN is set (sentry.server.config.js), but a server error is reported with its request, and on the
// consumer routes the request is a person's offer text, an address or a bill. Before an event leaves the server, everything that
// could hold that content is removed: the body, the query string, cookies, the address of the caller, the breadcrumbs' data.
// The installer app's own reports are left as they were.
// /my and /api/my are My VoltMira: a person's e-mail address, properties and saved analyses, and their session cookie
const CONSUMER_PATHS = [/^\/api\/(offer-|bill-read|estimate|quote-check)/, /^\/(en\/|ru\/|uk\/)?verify(\/|$)/, /^\/api\/my(\/|$)/, /^\/my(\/|$)/];

/** True for the pages and routes where a visitor's own documents and address travel. */
export const isConsumerPath = (path) => CONSUMER_PATHS.some((re) => re.test(String(path || "")));

const parse = (url) => { try { return new URL(String(url || ""), "https://voltmira.com"); } catch { return null; } };

const stripCrumb = (b) => (b && typeof b === "object" ? { ...b, data: undefined, message: undefined } : b);

/** For `beforeSend`: returns the event, scrubbed when it came from a consumer path. */
export function scrubEvent(event) {
  const req = event && event.request;
  if (!req) return event;
  const u = parse(req.url);
  if (!u || !isConsumerPath(u.pathname)) return event;
  delete req.data;
  delete req.query_string;
  delete req.cookies;
  req.url = u.origin + u.pathname;
  if (req.headers && typeof req.headers === "object") {
    for (const k of Object.keys(req.headers)) if (/^(cookie|authorization|x-forwarded-for|x-real-ip|x-vercel-forwarded-for)$/i.test(k)) delete req.headers[k];
  }
  delete event.user;
  delete event.extra;
  if (Array.isArray(event.breadcrumbs)) event.breadcrumbs = event.breadcrumbs.map(stripCrumb);
  else if (event.breadcrumbs && Array.isArray(event.breadcrumbs.values)) event.breadcrumbs = { ...event.breadcrumbs, values: event.breadcrumbs.values.map(stripCrumb) };
  return event;
}
