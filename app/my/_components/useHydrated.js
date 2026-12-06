"use client";
// app/my/_components/useHydrated.js: false on the server and while the page is being taken over by the browser's script, true after that.
// A form that carries an address, an e-mail or figures stays inert until then: a submit before that would be the browser posting the form
// itself, with everything typed in the address bar. (useSyncExternalStore gives the server's answer during hydration and the client's after,
// with no state set from an effect.)
import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

export default function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
