// lib/my/passwordStrength.js: the two rules a My VoltMira password has (2026-12-24), shared by the server (lib/my/validate.js) and the sign-in
// card (app/my/_components/LoginForm.jsx), so both say the same thing. Plain JavaScript that runs in a browser and in Node.
//
//   at least 8 characters (the homeowners' Supabase project is set to the same minimum), at most 72 bytes (what Supabase Auth's hashing reads)
//   and a strength from 0 to 3, as the installers' sign-in draws it: long enough, longer (12), a capital letter with a digit. Advice only:
//   no password is refused for being "weak" here (Supabase may, if its project is set to).
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX_BYTES = 72;

export const passwordLength = (pw) => [...String(pw)].length;
export const passwordBytes = (pw) => new TextEncoder().encode(String(pw)).length;

/** 0 (under 8 characters) to 3. */
export function passwordScore(pw) {
  if (typeof pw !== "string" || passwordLength(pw) < PASSWORD_MIN) return 0;
  return 1 + (passwordLength(pw) >= 12 ? 1 : 0) + (/[A-ZĂÂÎȘȚА-ЯЁ]/.test(pw) && /\d/.test(pw) ? 1 : 0);
}
