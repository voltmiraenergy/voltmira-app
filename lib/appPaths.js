// lib/appPaths.js: the signed-in installer pages, the ones proxy.js asks a session for and renews it on.
// Every folder of app/(app), and the offer preview. lib/appPaths.test.js fails when a new folder is missing here.
export const APP_PATHS = ["/activity", "/admin", "/catalog", "/dashboard", "/documents", "/energy", "/fees", "/grid", "/guide", "/jobs", "/leads", "/portfolios",
  "/profile", "/projects", "/service", "/settings", "/studio", "/team", "/traction", "/offer-preview"];

/** Is this one of them, or a page under it? ("/grid" and "/grid/x", not "/gridlock") */
export const isAppPath = (path) => APP_PATHS.some((p) => path === p || path.startsWith(p + "/"));
