// app/my/_components/Icon.jsx: the few line icons of the workspace, one family: 24 px grid, 1.8 stroke, round caps. Decorative: always hidden from
// assistive technology (the words next to them carry the meaning).
const PATHS = {
  home: "M4 4h6.5v8H4zM13.5 4H20v4.5h-6.5zM13.5 11.5H20V20h-6.5zM4 15h6.5v5H4z",
  person: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20.5c.9-3.6 3.9-5.6 7.5-5.6s6.6 2 7.5 5.6",
  properties: "M3 11.2 12 4l9 7.2M5.2 9.8V20h13.6V9.8M10 20v-5.2h4V20",
  analyses: "M3 20.5h18M6.5 20.5v-6.8M12 20.5V5.5M17.5 20.5v-10.6",
  reports: "M7 3.5h7l5 5v12H7zM14 3.5v5h5M10 13h6M10 16.8h6",
  latest: "M3 12.5h4l3-7.5 4 15 3-7.5h4",
  plus: "M12 5v14M5 12h14",
  arrow: "M5 12h14M13 6l6 6-6 6",
  sun: "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M5 11h14v9.5H5z",
  chevron: "m6 9 6 6 6-6",
  frozen: "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9 4.2 12 7l3-2.8M9 19.8 12 17l3 2.8",
};

export default function Icon({ name, className = "ico" }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
