"use client";
// app/my/_components/ForgetLoginWait.jsx: drawn on every signed-in page (Shell) and on the link's landing page. It draws nothing; it only clears
// the sign-in page's "a link went to this address" note (loginKeep.js), so signing out later and opening the sign-in page shows the form.
import { useEffect } from "react";
import { forget } from "./loginKeep.js";

export default function ForgetLoginWait() {
  useEffect(() => { forget(); }, []);
  return null;
}
