// components/ui/Tag.jsx: the installer app's one small tag (styles: .vm-tag in app/(app)/AppTheme.jsx).
// A page says what the tag MEANS and never how it looks: tone "ok" (done, paid, connected), "warn" (waiting, due),
// "bad" (late, refused), "info" (a neutral fact), or nothing (quiet). `outline` draws only its edge, for a mark that
// sits on a coloured row. `as` lets a tag be an <em> or <i> inside running text.
import { tagClass } from "./tagClass.js";

export { tagClass };

export default function Tag({ tone, outline = false, as: As = "span", className = "", children, ...rest }) {
  return <As className={tagClass(tone, { outline, className })} {...rest}>{children}</As>;
}
