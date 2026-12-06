// components/ActivityText.jsx: one activity row's words (lib/activity.js activityParts) as React text. The bold part is a <b>; every word,
// a client's name included, is text that React escapes, so the feed has no HTML of its own (it used to be inserted as an HTML string).
import { activityParts } from "../lib/activity.js";

export default function ActivityText({ a, lang, className, as: Tag = "span" }) {
  return (
    <Tag className={className}>
      {activityParts(a, lang).map((p, i) => (p.b ? <b key={i}>{p.text}</b> : <span key={i}>{p.text}</span>))}
    </Tag>
  );
}
