"use client";
// components/useSafeAction.js: run a server action from a button and say when it failed.
//
// A server action that throws inside a transition takes the whole page down to the error screen, and one whose failure nobody reads looks
// like a button that does nothing. `run` catches both: the person keeps the page and reads one plain sentence. In production the text of a
// server error never reaches the browser, so an action that has something to say answers { error: "code" } and `words` turns it into text.
import { useCallback, useState, useTransition } from "react";
import { t } from "../lib/i18n.js";

const isRedirect = (e) => typeof e?.digest === "string" && e.digest.startsWith("NEXT_REDIRECT");

/** @returns {{ run: (fn: () => Promise<any>, words?: (code: string) => string|undefined) => void, pending: boolean, error: string, clear: () => void }} */
export function useSafeAction(lang) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = useCallback((fn, words = null) => {
    setError("");
    start(async () => {
      try {
        const r = await fn();
        if (r && typeof r === "object" && r.error) setError(words?.(r.error) || t("act_failed", lang));
      } catch (e) {
        // a sign-in that has ended sends the person to the login page: that is the framework's to finish
        if (isRedirect(e)) throw e;
        setError(words?.(e?.message) || t("act_failed", lang));
      }
    });
  }, [lang]);
  return { run, pending, error, clear: () => setError("") };
}
