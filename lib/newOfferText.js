// lib/newOfferText.js: the words of the "New offer" window (components/NewOfferHost.jsx) and of the new account's four
// first steps (dashboard/OnboardingChecklist.jsx). [ro, en, ru]; Ukrainian reads the English, like the editor's steps.
const T = {
  h: ["Ofertă nouă", "New offer", "Новое предложение"],
  p: ["Scrie ce îți spune clientul la telefon. Contactul se salvează, iar oferta se deschide calculată.",
    "Type what the client tells you on the phone. The contact is saved and the offer opens worked out.",
    "Запишите, что клиент говорит по телефону. Контакт сохранится, а предложение откроется уже рассчитанным."],
  name: ["Numele clientului", "Client's name", "Имя клиента"],
  phone: ["Telefon", "Phone", "Телефон"],
  address: ["Adresa casei", "Address of the home", "Адрес дома"],
  bill: ["Factura la curent, pe lună ({u})", "Electricity bill a month ({u})", "Счёт за электричество в месяц ({u})"],
  bill_hint: ["Din ea se calculează consumul și puterea. Fără ea, consumul rămâne „de verificat”.",
    "The consumption and the power come from it. Without it, the consumption stays \u201Cto check\u201D.",
    "По нему считаются потребление и мощность. Без него потребление останется «проверить»."],
  create: ["Creează oferta", "Create the offer", "Создать предложение"],
  busy: ["Se calculează...", "Working it out...", "Считаем..."],
  blank: ["Începe goală", "Start empty", "Начать с пустого"],
  close: ["Închide", "Close", "Закрыть"],
  tpl_p: ["Ce ai scris mai sus rămâne.", "What you typed above is kept.", "Всё, что введено выше, сохранится."],
  tpl_q: ["Ștergi șablonul „{name}”?", "Delete the template \u201C{name}\u201D?", "Удалить шаблон «{name}»?"],
  e_name: ["Scrie numele clientului.", "Type the client's name.", "Введите имя клиента."],
  e_contact: ["Nu s-a putut salva. Încearcă din nou.", "It could not be saved. Try again.", "Не удалось сохранить. Попробуйте снова."],
  e_offer: ["Contactul e salvat, dar oferta nu s-a creat. O poți crea din Contacte.", "The contact is saved, but the offer was not created. You can create it from Contacts.", "Контакт сохранён, но предложение не создано. Его можно создать в разделе контактов."],
  to_leads: ["Deschide Contacte", "Open Leads", "Открыть заявки"],

  ob_h: ["Primii pași", "First steps", "Первые шаги"],
  ob_p: ["Patru lucruri până la prima ofertă trimisă.", "Four things until your first offer is sent.", "Четыре шага до первого отправленного предложения."],
  ob_company: ["Firma ta", "Your company", "Ваша компания"],
  ob_company_s: ["Sigla și datele care apar pe ofertă și pe factură.", "The logo and details that show on the offer and the invoice.", "Логотип и реквизиты для предложения и счёта."],
  ob_price: ["Prețul tău pe kW", "Your price per kW", "Ваша цена за кВт"],
  ob_price_s: ["Din el se calculează fiecare ofertă.", "Every offer is worked out from it.", "По ней считается каждое предложение."],
  ob_offer: ["Prima ofertă", "The first offer", "Первое предложение"],
  ob_offer_s: ["Un nume, o adresă și factura la curent ajung.", "A name, an address and the electricity bill are enough.", "Достаточно имени, адреса и счёта за электричество."],
  ob_send: ["Trimite-o clientului", "Send it to the client", "Отправьте его клиенту"],
  ob_send_s: ["Pe Viber, WhatsApp, Telegram sau e-mail. Vezi aici când o deschide.", "On Viber, WhatsApp, Telegram or by e-mail. You see here when they open it.", "В Viber, WhatsApp, Telegram или по e-mail. Здесь видно, когда его откроют."],
  ob_done: ["gata", "done", "готово"],
  ob_go: ["Completează", "Fill in", "Заполнить"],
  ob_set: ["Setează prețul", "Set the price", "Указать цену"],
  ob_new: ["Ofertă nouă", "New offer", "Новое предложение"],
  ob_open: ["Deschide oferta", "Open the offer", "Открыть предложение"],
  ob_hide: ["Ascunde", "Hide", "Скрыть"],
};
const IDX = { ro: 0, en: 1, ru: 2 };
export function nt(key, lang, vars) {
  const row = T[key];
  if (!row) return key;
  let s = row[IDX[lang] ?? 1];
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  return s;
}
export const NEW_OFFER_TEXT = T;
/** The currency a bill comes in, as people write it. */
export const billUnit = (market, lang) => (market === "UA" ? (lang === "ru" ? "грн" : "UAH") : lang === "ru" ? "лей" : "lei");
