// components/ui/State.jsx: a state said as a coloured word with a thin rule on its left (styles: .vm-state in
// app/(app)/AppTheme.jsx), the way the consumer site shows a verdict. For the one state that matters on a card
// ("Accepted", "Refused", "Not sent"); a short label among others is a Tag (components/ui/Tag.jsx).
import { stateClass } from "./tagClass.js";

export default function State({ tone, className = "", children, ...rest }) {
  return <span className={stateClass(tone, className)} {...rest}>{children}</span>;
}
