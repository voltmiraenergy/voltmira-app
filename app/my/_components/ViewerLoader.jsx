"use client";
// app/my/_components/ViewerLoader.jsx: loads the browser code that shows a SAVED Verify analysis (app/_verify/viewer.js) once the page is interactive.
//
// Why not a <script src> in the page: that code fills #vm-viewer with the result. A script that ran before React hydrated the page would change
// the container React is about to match against the server's HTML; React then throws the whole page away and builds it again, and the result is
// gone. Loaded from an effect, it runs after hydration and React leaves the container's contents alone. The viewer clears and redraws its
// container each time it runs, so a second run (development mode runs an effect twice) draws the same thing once.
import { useEffect } from "react";

export default function ViewerLoader({ src }) {
  useEffect(() => {
    const s = document.createElement("script");
    s.src = src;
    s.defer = true;
    document.body.appendChild(s);
    return () => { s.remove(); };
  }, [src]);
  return null;
}
