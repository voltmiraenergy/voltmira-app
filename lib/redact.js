// lib/redact.js — masking what a proposal says about a person before its text can leave the browser.
//
// WHAT IT CAN AND CANNOT DO. Emails, phone numbers, IBANs (checksum-validated) and long identifiers have a shape, so they are found by
// shape. Names and physical addresses do not: they are found only after the labels documents put in front of them ("Client:",
// "Adresa:", "Заказчик:", a street word with a number), and everything else is for the person to remove in the preview. Nothing here
// makes a document anonymous, and the page never says it does. The model does not need any of this to read a proposal.
//
// Each masked piece becomes a token such as [email 1] that names its kind, and is kept in `items` so the preview can put it back.
// Pure; runs in the browser and in Node.

export const TYPES = ["email", "iban", "phone", "id", "contract", "address", "name", "postal", "number"];

const L = "\\p{L}";
const BEFORE = "(?<![\\p{L}\\d])";
const CAP = /^[A-ZĂÂÎȘȚŞŢА-ЯЁ]/u;
const TOKEN = /^\[[a-z]+ \d+\]/;

/** IBAN checksum: the first four characters moved to the end, letters as 10 to 35, remainder mod 97 equal to 1. */
export function isValidIban(raw) {
  const s = String(raw).replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(s)) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = ch >= "A" && ch <= "Z" ? String(ch.charCodeAt(0) - 55) : ch;
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

/** The IBAN pattern can run on into the next word ("MD24 AG00 ... 4168 IDNP"), which fails the checksum. The IBAN is the longest start of
 *  the match that passes it and ends where a space follows (or the match ends); the rest of the match stays as it was. */
function ibanPrefix(m) {
  for (let end = m.length; end >= 15; end--) {
    if (end < m.length && m[end] !== " ") continue;
    const head = m.slice(0, end);
    if (isValidIban(head)) return { masked: head, rest: m.slice(end) };
  }
  return null;
}

const ID_LABELS = "IDNO|IDNP|IDNO\\/IDNP|CNP|CUI|CIF|cod\\s+fiscal|cod\\s+unic(?:\\s+de\\s+[îi]nregistrare)?|fiscal\\s+code|tax\\s+id|VAT\\s+(?:no|id|number)|ИНН|КПП|ОГРН|БИК|код\\s+плательщика";
const CONTRACT_LABELS = "contract(?:ul)?(?:\\s+(?:nr|no)\\.?)?|nr\\.?\\s*contract|cod\\s+client|id\\s+client|client\\s+id|cod\\s+loc\\s+de\\s+consum|loc\\s+de\\s+consum|cod\\s+POD|POD|nr\\.?\\s*dosar|договор(?:а)?(?:\\s+(?:№|no\\.?))?|номер\\s+договора|лицев(?:ой|ого)\\s+сч[её]т|account\\s+(?:no|number)|customer\\s+(?:no|number|id)|meter\\s+(?:no|number)|contor(?:ului)?\\s+(?:nr|seria)\\.?";
const ADDRESS_LABELS = "adresa(?:\\s+de\\s+(?:instalare|livrare|facturare|domiciliu|sediu))?|adres[ăa]|loc(?:ul)?\\s+(?:de\\s+)?(?:instalare|montaj|consum)|domiciliul|sediul|адрес(?:\\s+(?:установки|объекта|доставки|регистрации))?|место\\s+установки|юридический\\s+адрес|address(?:\\s+of\\s+installation)?|installation\\s+(?:address|site)|delivery\\s+address";
const NAME_LABELS = "client(?:ul)?|beneficiar(?:ul)?|cump[ăa]r[ăa]tor(?:ul)?|domnul|doamna|dl\\.?|d-na|d-nul|reprezentant(?:ul)?|persoana\\s+de\\s+contact|contact|semn[ăa]tura|заказчик|покупатель|клиент|ф\\.?\\s?и\\.?\\s?о\\.?|контактное\\s+лицо|представитель|подпись|customer|buyer|client\\s+name|contact\\s+person|signed\\s+by|signature";
const STREET_WORDS = "str\\.?|strada|bd\\.?|bulevardul|bul\\.?|[șs]os\\.?|[șs]oseaua|aleea|pia[țt]a|ул\\.?|улица|пр-т|проспект|пер\\.?|переулок|бул\\.?|street|avenue|road";

const rx = (src, flags = "giu") => new RegExp(src, flags);

/** Rules in the order they are applied. `group` is the capture that is masked (always the end of the match); `refine` narrows it. */
const RULES = [
  { type: "email", re: /[A-Z0-9._%+-]+@[A-Z0-9-]+(?:\.[A-Z0-9-]+)*\.[A-Z]{2,}/gi },
  { type: "iban", re: /(?<![A-Za-z0-9])[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?(?![A-Za-z0-9])/g, trim: ibanPrefix },
  { type: "id", re: rx(`(${BEFORE}(?:${ID_LABELS})\\s*[:№#.]?\\s*)([A-Z]{0,2}[ \\t]?\\d[\\d \\t-]{5,}\\d)`), group: 2 },
  { type: "contract", re: rx(`(${BEFORE}(?:${CONTRACT_LABELS})\\s*[:№#.]?\\s*)([A-Z0-9][A-Z0-9/._-]{3,})`), group: 2, test: (v) => /\d/.test(v) },
  { type: "address", re: rx(`(${BEFORE}(?:${ADDRESS_LABELS})\\s*[:\\-]\\s*)([^\\n|]*[^\\n|\\s])`), group: 2 },
  // the label is matched in any case, the name must begin with a capital: only the leading capitalised words are masked
  {
    type: "name", group: 2,
    re: rx(`(${BEFORE}(?:${NAME_LABELS})\\s*[:\\-]?\\s*)([${L}][${L}'’.-]*(?:\\s+[${L}][${L}'’.-]*){0,3})`),
    refine: (value) => {
      const words = value.split(/\s+/), keep = [];
      for (const w of words) { if (CAP.test(w)) keep.push(w); else break; }
      return keep.length ? { masked: keep.join(" "), rest: words.slice(keep.length).join(" ") } : null;
    },
  },
  { type: "phone", re: /(?<![\w+])(?:\+|00)\s?(?:373|40|7|380)(?:[\s().-]*\d){8,11}(?!\d)/g },
  { type: "phone", re: /(?<![\w.,\d])0(?:[\s.-]?\d){8,9}(?![\d])/g },
  { type: "phone", re: /(?<![\w\d])8[\s(-]*9\d{2}[\s)-]*\d{3}[\s-]*\d{2}[\s-]*\d{2}(?![\d])/g },
  { type: "phone", re: rx(`(${BEFORE}(?:tel|telefon|mob|mobil|phone|тел|телефон)\\.?\\s*:?\\s*)([+\\d(][\\d\\s().-]{6,}\\d)`), group: 2 },
  { type: "address", re: rx(`${BEFORE}(?:${STREET_WORDS})\\s+[${L}][${L}\\s.'’-]{1,50}?\\s*(?:(?:nr\\.?|№|,)\\s*)?\\d+[A-Za-z]?(?:\\/\\d+)?(?:\\s*,?\\s*(?:ap\\.?|apt\\.?|bl\\.?|sc\\.?|кв\\.?|д\\.?)\\s*\\d+[A-Za-z]?)*`) },
  { type: "postal", re: /(?<![A-Za-z\d])MD[- ]?\d{4}(?!\d)/g },
  { type: "number", re: /(?<![\d.,])\d{13}(?![\d])/g },
  { type: "number", re: /(?<![\d.,])\d{9,12}(?![\d])/g },
];

/**
 * @param {string} text
 * @param {{ skip?: string[] }} [opts]  kinds to leave alone
 * @returns {{ text: string, items: Array<{id:string, type:string, original:string, token:string}> }}
 */
export function redact(text, { skip = [] } = {}) {
  let out = String(text ?? "");
  const items = [], count = {};
  const mask = (type, original) => {
    count[type] = (count[type] || 0) + 1;
    const token = `[${type} ${count[type]}]`;
    items.push({ id: `${type}${count[type]}`, type, original, token });
    return token;
  };
  for (const rule of RULES) {
    if (skip.includes(rule.type)) continue;
    out = out.replace(rule.re, (...args) => {
      const m = args[0];
      if (rule.trim) { const r = rule.trim(m); return r ? mask(rule.type, r.masked) + r.rest : m; }
      if (!rule.group) return rule.test && !rule.test(m) ? m : mask(rule.type, m);
      const value = args[rule.group];
      if (TOKEN.test(value.trim())) return m;   // already masked by an earlier rule
      if (rule.test && !rule.test(value)) return m;
      const head = m.slice(0, m.length - value.length);
      if (rule.refine) {
        const r = rule.refine(value);
        return r ? head + mask(rule.type, r.masked) + (r.rest ? " " + r.rest : "") : m;
      }
      return head + mask(rule.type, value);
    });
  }
  return { text: out, items };
}

/** Put one masked piece back, so the preview can offer "unmask". */
export function unmaskItem(text, item) {
  return String(text).split(item.token).join(item.original);
}

/** Counts of what was masked, by kind. */
export function summarize(items) {
  const s = {};
  for (const it of items || []) s[it.type] = (s[it.type] || 0) + 1;
  return s;
}
