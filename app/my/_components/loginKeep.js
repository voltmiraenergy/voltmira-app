// app/my/_components/loginKeep.js: the one thing the sign-in page keeps between reloads of a tab: "a confirmation link went to this address,
// at this time", so a phone that reloads the tab on the way back from the mail app shows "check your email" again instead of an empty form.
// sessionStorage, so it ends with the tab; never the password. Any signed-in page forgets it (ForgetLoginWait), because signing in by any route
// (the link pressed in this tab, a password, Google) means the wait is over: a later visit to the sign-in page must not ask for the link again.
export const KEEP = "vm_my_login";
export const KEEP_MS = 10 * 60 * 1000;

export function remember(email) { try { sessionStorage.setItem(KEEP, JSON.stringify({ e: email, t: Date.now() })); } catch { /* private mode: no reload help */ } }
export function forget() { try { sessionStorage.removeItem(KEEP); } catch { /* nothing kept */ } }
export function recall() {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEEP) || "null");
    if (v && typeof v.e === "string" && typeof v.t === "number" && Date.now() - v.t < KEEP_MS) return v;
  } catch { /* unreadable: start over */ }
  return null;
}
