// app/my/_components/PwStrength.jsx: what a new password is worth, under its field (sign-up and /my/password). While the field is empty: the
// rule. Once something is typed: a three-step line across the field, as Studio's sign-in draws it, and a word for it (lib/my/
// passwordStrength.js; advice only, the server decides). Both take the same place (public/vm/my.css), so the button below never moves.
export default function PwStrength({ id, password, score, c }) {
  return (
    <p className={`pw-str s${score}${password ? " on" : ""}`} id={id} aria-live="polite">
      <span className="pw-str-rule">{c.login_pw_rule}</span>
      <span className="pw-str-now">
        <span className="pw-str-bar" aria-hidden="true"><i /><i /><i /></span>
        <span className="pw-str-t">{password ? c["login_pw_s" + score] : ""}</span>
      </span>
    </p>
  );
}
