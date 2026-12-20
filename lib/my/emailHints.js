// lib/my/emailHints.js: two small helps on the My VoltMira sign-in, both about the address a person types, both offline (nothing is looked up).
//   suggestEmail("ana@gmial.com") -> "ana@gmail.com": one slip of the finger away from a common mail provider. The page shows it as a question
//     ("Did you mean ...?") and sends the address as typed if the person carries on; it never changes the address by itself.
//   mailAppFor("ana@gmail.com") -> { name: "Gmail", url }: the web mail of a known provider, so the code step can offer "Open Gmail".
// Unknown and Moldovan or Romanian domains get nothing: no guess is better than a wrong one.

// the providers people in Moldova and Romania most often use, plus the big ones elsewhere; a domain listed here is never "corrected"
const KNOWN = [
  "gmail.com", "googlemail.com", "yahoo.com", "ymail.com", "outlook.com", "hotmail.com", "live.com", "msn.com",
  "icloud.com", "me.com", "mac.com", "mail.com", "gmx.com", "aol.com", "proton.me", "protonmail.com",
  "mail.ru", "inbox.ru", "list.ru", "bk.ru", "yandex.ru", "yandex.com", "ya.ru", "rambler.ru",
];

const APPS = [
  [["gmail.com", "googlemail.com"], "Gmail", "https://mail.google.com/mail/"],
  [["outlook.com", "hotmail.com", "live.com", "msn.com"], "Outlook", "https://outlook.live.com/mail/"],
  [["yahoo.com", "ymail.com"], "Yahoo Mail", "https://mail.yahoo.com/"],
  [["icloud.com", "me.com", "mac.com"], "iCloud Mail", "https://www.icloud.com/mail/"],
  [["mail.ru", "inbox.ru", "list.ru", "bk.ru"], "Mail.ru", "https://e.mail.ru/inbox/"],
  [["yandex.ru", "yandex.com", "ya.ru"], "Yandex Mail", "https://mail.yandex.ru/"],
  [["proton.me", "protonmail.com"], "Proton Mail", "https://mail.proton.me/"],
  [["rambler.ru"], "Rambler", "https://mail.rambler.ru/"],
];

// edit distance where swapping two neighbouring letters counts as one slip (gmial -> gmail)
function slips(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

function split(addr) {
  const s = String(addr || "").trim();
  const at = s.lastIndexOf("@");
  if (at < 1 || at === s.length - 1) return null;
  return { local: s.slice(0, at), domain: s.slice(at + 1).toLowerCase() };
}

/** The same address with a common provider's domain, when the typed one is exactly one slip away from it; otherwise null. */
export function suggestEmail(addr) {
  const p = split(addr);
  // short domains are left alone: "mail.ro" or "bk.ru" are one slip from too many real ones
  if (!p || p.domain.length < 8 || KNOWN.includes(p.domain)) return null;
  const hits = KNOWN.filter((k) => slips(p.domain, k) === 1);
  return hits.length === 1 ? `${p.local}@${hits[0]}` : null;
}

/** The web mail of the address's provider, or null when it is not one we know. */
export function mailAppFor(addr) {
  const p = split(addr);
  if (!p) return null;
  const hit = APPS.find(([domains]) => domains.includes(p.domain));
  return hit ? { name: hit[1], url: hit[2] } : null;
}
