// app/my/_components/Logo.jsx: the VoltMira logo, exactly as on the homepage (three leaning strokes for the three scenarios, "Volt" in ink, "Mira"
// in green). Never recoloured, never redrawn.
export default function Logo({ href, label = "VoltMira", size = 32 }) {
  return (
    <a className="logo" href={href} aria-label={label}>
      <svg width={size} height={size} viewBox="0 0 34 34" fill="none" aria-hidden="true">
        <rect width="34" height="34" rx="8" fill="#142A21" />
        <path d="M8 25 L14 12" stroke="#C4543B" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M14.5 25 L20.5 9" stroke="#E89B2D" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M21 25 L27 6.5" stroke="#3FAE6A" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="20.5" cy="9" r="2.1" fill="#E89B2D" />
      </svg>
      <span className="wm"><b>Volt</b><span className="wm-2">Mira</span></span>
    </a>
  );
}
