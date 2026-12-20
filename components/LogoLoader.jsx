// components/LogoLoader.jsx: the VoltMira loading mark for React pages. The exact logo tile writes its three strokes, the sun lights up,
// they wipe and write again (public/vm/loader.css holds the look, shared with the static pages, which write the same markup by hand).
//   <LogoLoader label="Se încarcă" />                 the page loader: mark, red-amber-green band, the words
//   <LogoLoader size="inline" label="Se citește" />   beside a sentence
//   <LogoLoader size="btn" label="Se trimite" />      inside a button, the words for screen readers only
// It is a status for assistive technology (role="status"), and still under reduced motion.
import { LOGO_INK } from "../lib/Logo.jsx";

export const LOADER_CSS_HREF = "/vm/loader.css?v=2";

export function LoaderMark() {
  return (
    <svg className="vm-ld-mark" viewBox="0 0 34 34" aria-hidden="true" focusable="false">
      <rect width="34" height="34" rx="8" fill={LOGO_INK} />
      <path d="M8 25 L14 12" pathLength="1" stroke="#C4543B" />
      <path d="M14.5 25 L20.5 9" pathLength="1" stroke="#E89B2D" />
      <path d="M21 25 L27 6.5" pathLength="1" stroke="#3FAE6A" />
      <circle cx="20.5" cy="9" r="2.1" fill="#E89B2D" />
    </svg>
  );
}

export default function LogoLoader({ size = "page", label = "", className = "" }) {
  const cls = ["vm-ld", size === "inline" ? "vm-ld-inline" : size === "btn" ? "vm-ld-btn" : "vm-ld-page", className].filter(Boolean).join(" ");
  return (
    <>
      {/* one small static stylesheet, hoisted to the head once however many loaders a page shows */}
      <link rel="stylesheet" href={LOADER_CSS_HREF} precedence="default" />
      <span className={cls} role="status" aria-live="polite">
        <LoaderMark />
        {size === "page" ? <span className="vm-ld-band" aria-hidden="true"><i /><i /><i /></span> : null}
        {label ? <span className="vm-ld-text">{label}</span> : null}
      </span>
    </>
  );
}
