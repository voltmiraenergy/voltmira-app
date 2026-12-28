"use client";
// app/my/_components/useHydrated.js: false on the server and while the page is being taken over by the browser's script, true after that.
// A form that carries an address, an e-mail or figures stays inert until then: a submit before that would be the browser posting the form
// itself, with everything typed in the address bar. (useSyncExternalStore gives the server's answer during hydration and the client's after,
// with no state set from an effect.) useKeepEarlyTyping, below, makes sure nothing typed during that moment is lost.
import { useLayoutEffect, useSyncExternalStore } from "react";

const subscribe = () => () => {};

export default function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}

/**
 * Keeps what a field already holds when the page is taken over: letters typed while a slow phone was still loading the page, or the
 * browser's own autofill. React leaves them in place when it takes the page over, but its next redraw of a controlled field (useHydrated
 * above causes one straight away) puts back the value drawn on the server, so they would vanish. Read here, as soon as the page is taken
 * over and before any redraw, and handed to the field's state. Found 2026-12-23: the first letters of an address typed right after signing
 * out were lost, and the code went to another address.
 * `ref` is the field's ref, `set` its state setter. A field the person has not touched (its value is still the one the server drew) is
 * left alone.
 */
export function useKeepEarlyTyping(ref, set) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.value !== el.defaultValue) set(el.value);
  }, [ref, set]);
}
