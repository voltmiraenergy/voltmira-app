// lib/contactText.js — the words of the Contacte page (app/(app)/leads), Romanian, English, Russian. The section is "Contacte",
// "Leads" and "Заявки"; the installer is spoken to as "tu". Sentences never guess whether a client is a man or a woman.
// **bold** marks are written only here. lct("wait_day", "ro", { n: 2 }) → "2 zile"; counts take the forms of lib/plural.js.
import { fillWords } from "./plural.js";
import { addDays } from "./leadCallback.js";
import { fmtDate, fmtTime, mdDayKey } from "./tz.js";
import { LOCALE } from "./relTime.js";

const T = {
  // ---- the line under the title
  sum_one: ["Un contact nou așteaptă răspuns de {dur}.", "One new lead has waited {dur} for a reply.", "Одна новая заявка ждёт ответа {dur}."],
  sum_many: ["{n#Un contact nou așteaptă|# contacte noi așteaptă|# de contacte noi așteaptă} răspuns, cel mai vechi de {dur}.", "{n} new leads are waiting for a reply, the oldest for {dur}.", "Новые заявки ждут ответа: {n}. Самая старая ждёт {dur}."],
  sum_ok: ["Toți cei noi au primit răspuns.", "Every new lead has had a reply.", "На все новые заявки ответили."],
  sum_clear: ["Nu te așteaptă nimeni acum.", "No one is waiting for you now.", "Сейчас вас никто не ждёт."],
  sum_arch: ["Contactele puse deoparte. Le poți aduce înapoi oricând.", "Leads you put away. You can bring them back at any time.", "Отложенные заявки. Их можно вернуть в любой момент."],
  dur_minute: ["{n#un minut|# minute|# de minute}", "{n#a minute|# minutes}", "{n#минуту|# минуты|# минут}"],
  dur_hour: ["{n#o oră|# ore|# de ore}", "{n#an hour|# hours}", "{n#час|# часа|# часов}"],
  dur_day: ["{n#o zi|# zile|# de zile}", "{n#a day|# days}", "{n#день|# дня|# дней}"],
  wait_minute: ["{n} min", "{n} min", "{n} мин"],
  wait_hour: ["{n#1 oră|# ore|# de ore}", "{n#1 hour|# hours}", "{n## час|# часа|# часов}"],
  wait_day: ["{n#1 zi|# zile|# de zile}", "{n#1 day|# days}", "{n## день|# дня|# дней}"],
  wait_today: ["azi", "today", "сегодня"],
  // ---- the groups
  g_now: ["Te așteaptă", "Waiting for you", "Ждут вас"],
  g_rest: ["Ceilalți", "Everyone else", "Остальные"],
  g_all: ["Toți", "Everyone", "Все"],
  g_arch: ["Arhiva", "Archive", "Архив"],
  g_more: ["Arată încă {n}", "Show {n} more", "Показать ещё {n}"],
  g_back: ["Înapoi la contacte", "Back to leads", "Назад к заявкам"],
  arch_none: ["Arhiva e goală.", "The archive is empty.", "В архиве пусто."],
  find_none: ["Nimeni cu „{q}”.", "No one matches \u201C{q}\u201D.", "Никого по запросу «{q}»."],
  find_clear: ["Șterge căutarea", "Clear the search", "Сбросить поиск"],
  more_about: ["Mai mult despre {name}", "More about {name}", "Подробнее: {name}"],
  more: ["Mai mult", "More", "Подробнее"],
  // ---- one word for where they stand
  tag_today: ["Vizită azi", "Visit today", "Выезд сегодня"],
  tag_tomorrow: ["Vizită mâine", "Visit tomorrow", "Выезд завтра"],
  tag_visit: ["Vizită", "Visit", "Выезд"],
  tag_new: ["Contact nou", "New lead", "Новая заявка"],
  tag_asked: ["Cerere din ofertă", "Request from the offer", "Запрос из оферты"],
  tag_visited: ["De făcut oferta", "Offer to make", "Нужна оферта"],
  tag_call: ["De sunat", "To call", "Позвонить"],
  tag_write: ["De scris", "To write", "Написать"],
  tag_done: ["Contactat", "Answered", "Ответили"],
  tag_offer: ["Are ofertă", "Has an offer", "Есть оферта"],
  tag_archived: ["În arhivă", "In the archive", "В архиве"],
  st_visit: ["Vizită stabilită", "Visit booked", "Выезд назначен"],
  st_visited: ["După vizită", "After the visit", "После выезда"],
  // ---- when
  at_today: ["azi, la {t}", "today at {t}", "сегодня в {t}"],
  at_tomorrow: ["mâine, la {t}", "tomorrow at {t}", "завтра в {t}"],
  at_yesterday: ["ieri, la {t}", "yesterday at {t}", "вчера в {t}"],
  at_day: ["{d}, la {t}", "{d} at {t}", "{d}, {t}"],
  at_hour: ["la {t}", "at {t}", "в {t}"],
  day_today: ["azi", "today", "сегодня"],
  day_tomorrow: ["mâine", "tomorrow", "завтра"],
  // ---- the sentence under the name
  say_form: ["A completat formularul **{when}**. Nu i-a răspuns încă nimeni.", "Filled in the form **{when}**. No one has replied yet.", "Форма заполнена **{when}**. Ещё никто не ответил."],
  say_wrote: ["A scris **{when}**. Nu i-a răspuns încă nimeni.", "Wrote **{when}**. No one has replied yet.", "Сообщение пришло **{when}**. Ещё никто не ответил."],
  say_came: ["A venit **{when}**. Nu i-a răspuns încă nimeni.", "Came in **{when}**. No one has replied yet.", "Заявка пришла **{when}**. Ещё никто не ответил."],
  say_asked: ["A trimis o cerere din pagina ofertei **{when}**. Nu i-a răspuns încă nimeni.", "Sent a request from the offer page **{when}**. No one has replied yet.", "Запрос со страницы оферты пришёл **{when}**. Ещё никто не ответил."],
  say_visit: ["Vizita e **{when}**.", "The visit is **{when}**.", "Выезд: **{when}**."],
  say_visit_at: ["Vizita e **{when}**, la adresa {addr}.", "The visit is **{when}**, at {addr}.", "Выезд: **{when}**, адрес: {addr}."],
  say_visited: ["Vizita a fost **{when}**. Trimite oferta cât discuția e proaspătă.", "The visit was **{when}**. Send the offer while the talk is fresh.", "Выезд состоялся: **{when}**. Отправьте оферту, пока разговор свежий."],
  say_call: ["Ai spus că suni **{when}**.", "You said you would call **{when}**.", "Вы обещали позвонить **{when}**."],
  say_write: ["Ai spus că îi scrii **{when}**.", "You said you would write **{when}**.", "Вы обещали написать **{when}**."],
  say_again: ["Apare din nou în capul listei **{when}**.", "Comes back to the top of the list **{when}**.", "Снова появится вверху списка **{when}**."],
  say_done: ["I-ai răspuns. Acum nu e nimic de făcut.", "You replied. Nothing to do now.", "Вы ответили. Сейчас делать ничего не нужно."],
  say_archived: ["E în arhivă și nu apare în listă.", "In the archive, so not in the list.", "В архиве, в списке не показывается."],
  say_draft: ["Oferta e **ciornă**, încă netrimisă.", "The offer is **a draft**, not sent yet.", "Оферта пока **черновик**, ещё не отправлена."],
  say_unread: ["Oferta de **{sum}** e trimisă. Nu a fost deschisă încă.", "The offer of **{sum}** is sent. It has not been opened yet.", "Оферта на **{sum}** отправлена. Её ещё не открывали."],
  say_read: ["Oferta de **{sum}** a fost {n#deschisă o dată|deschisă de # ori|deschisă de # de ori}, ultima oară {when}.", "The offer of **{sum}** was opened {n#once|# times}, last {when}.", "Оферту на **{sum}** открывали {n## раз|# раза|# раз}, в последний раз {when}."],
  say_won: ["Oferta de **{sum}** e semnată.", "The offer of **{sum}** is signed.", "Оферта на **{sum}** подписана."],
  say_lost: ["Oferta de **{sum}** nu a fost acceptată.", "The offer of **{sum}** was not accepted.", "Оферту на **{sum}** не приняли."],
  // the same, for an offer without a system yet and so without a price
  say_unread_0: ["Oferta e trimisă. Nu a fost deschisă încă.", "The offer is sent. It has not been opened yet.", "Оферта отправлена. Её ещё не открывали."],
  say_read_0: ["Oferta a fost {n#deschisă o dată|deschisă de # ori|deschisă de # de ori}, ultima oară {when}.", "The offer was opened {n#once|# times}, last {when}.", "Оферту открывали {n## раз|# раза|# раз}, в последний раз {when}."],
  say_won_0: ["Oferta e **semnată**.", "The offer is **signed**.", "Оферта **подписана**."],
  say_lost_0: ["Oferta nu a fost acceptată.", "The offer was not accepted.", "Оферту не приняли."],
  say_else: ["De ofertă se ocupă un coleg.", "A colleague has the offer.", "Оферту ведёт коллега."],
  // ---- the rest of the card's line
  li_want: ["vrea {kw}", "wants {kw}", "нужно {kw}"],
  li_want_t: ["vrea {kw} {t}", "wants {kw} {t}", "нужно {kw} {t}"],
  li_t: ["vrea {t}", "wants it {t}", "нужно {t}"],
  t_now: ["acum", "now", "сейчас"],
  t_soon: ["în 3 luni", "within 3 months", "в течение 3 месяцев"],
  t_later: ["mai târziu", "later", "позже"],
  li_visited: ["vizita a fost {when}", "the visit was {when}", "выезд: {when}"],
  li_bill: ["factura {sum} pe lună", "bill {sum} a month", "счёт {sum} в месяц"],
  li_idle: ["nimic de făcut acum", "nothing to do now", "сейчас делать нечего"],
  li_draft: ["ciornă", "draft", "черновик"],
  li_unread: ["nedeschisă încă", "not opened yet", "ещё не открыта"],
  li_read: ["{n#deschisă o dată|deschisă de # ori|deschisă de # de ori}", "{n#opened once|opened # times}", "{n#открыта # раз|открыта # раза|открыта # раз}"],
  li_won: ["semnată", "signed", "подписана"],
  li_lost: ["neacceptată", "not accepted", "не принята"],
  li_else: ["la un coleg", "with a colleague", "у коллеги"],
  // ---- the buttons
  b_call: ["Sună", "Call", "Позвонить"],
  b_write: ["Scrie-i", "Write", "Написать"],
  b_mail: ["Scrie-i pe e-mail", "Write an e-mail", "Написать на e-mail"],
  b_phone: ["Adaugă telefonul", "Add the phone", "Добавить телефон"],
  b_open: ["Deschide oferta", "Open the offer", "Открыть оферту"],
  b_confirm: ["Trimite confirmarea", "Send the confirmation", "Отправить подтверждение"],
  b_copy: ["Copiază mesajul", "Copy the message", "Скопировать сообщение"],
  b_mailto: ["E-mail", "E-mail", "E-mail"],
  b_back: ["Adu înapoi în listă", "Bring back to the list", "Вернуть в список"],
  b_next: ["Următorul: {name}", "Next: {name}", "Следующая: {name}"],
  b_close: ["Închide", "Close", "Закрыть"],
  // ---- what comes next
  n_title: ["Ce urmează", "What comes next", "Что дальше"],
  n_called: ["Cum a mers?", "How did it go?", "Как прошло?"],
  n_wrote: ["I-ai scris. Ce urmează?", "You wrote. What comes next?", "Вы написали. Что дальше?"],
  n_visit: ["Stabilește vizita", "Book a visit", "Назначить выезд"],
  n_move: ["Mută vizita", "Move the visit", "Перенести выезд"],
  n_more: ["Încă o vizită", "Another visit", "Ещё один выезд"],
  n_call: ["Sună din nou", "Call again", "Перезвонить"],
  n_write: ["Scrie-i din nou", "Write again", "Написать снова"],
  n_no: ["Nu mai vrea", "Not interested", "Не интересно"],
  n_done: ["I-am răspuns, nu e nimic de făcut acum", "I replied, nothing to do now", "Ответ дан, сейчас делать нечего"],
  n_done_call: ["Am vorbit, nu e nimic de făcut acum", "We talked, nothing to do now", "Поговорили, сейчас делать нечего"],
  p_visit: ["Când mergi?", "When do you go?", "Когда едете?"],
  p_call: ["Când suni din nou?", "When do you call again?", "Когда перезвоните?"],
  p_write: ["Când îi scrii din nou?", "When do you write again?", "Когда напишете снова?"],
  p_other: ["Altă zi", "Another day", "Другой день"],
  p_other_at: ["Altă zi și oră", "Another day and time", "Другой день и время"],
  p_save: ["Stabilește", "Book it", "Назначить"],
  p_clash: ["{when}, ești deja la {name}.", "{when}: you are already at {name}.", "{when}: у вас уже выезд, {name}."],
  p_visit_x: ["Anulează vizita", "Cancel the visit", "Отменить выезд"],
  p_call_x: ["Scoate ziua", "Remove the day", "Убрать день"],
  // ---- what they want
  w_title: ["Ce vrea", "What they want", "Что нужно"],
  w_known: ["Ce știm", "What we know", "Что известно"],
  w_system: ["Sistem", "System", "Система"],
  w_seen: ["Estimarea văzută", "Estimate they saw", "Показанный расчёт"],
  w_back: ["Se recuperează în", "Pays back in", "Окупится за"],
  w_bill: ["Factura la curent", "Electricity bill", "Счёт за свет"],
  w_month: ["{sum} pe lună", "{sum} a month", "{sum} в месяц"],
  w_now: ["Vrea sistemul acum", "Wants the system now", "Система нужна сейчас"],
  w_soon: ["Vrea sistemul în 3 luni", "Wants the system within 3 months", "Система нужна в течение 3 месяцев"],
  w_later: ["Vrea sistemul mai târziu", "Wants the system later", "Система нужна позже"],
  w_rates: ["Întreabă de rate", "Asks about instalments", "Интересует рассрочка"],
  w_and: ["{a} și {b}.", "{a} and {b}.", "{a}, {b}."],
  w_note: ["Notă", "Note", "Заметка"],
  // ---- their details
  d_title: ["Date de contact", "Contact details", "Контактные данные"],
  d_edit: ["Modifică", "Edit", "Изменить"],
  d_addr: ["Adresa", "Address", "Адрес"],
  d_mail: ["E-mail", "E-mail", "E-mail"],
  d_from: ["A venit de pe", "Came from", "Откуда"],
  d_cancel: ["Renunță", "Cancel", "Отмена"],
  d_sure: ["Ștergi definitiv? Nu se poate anula.", "Delete for good? This cannot be undone.", "Удалить навсегда? Отменить будет нельзя."],
  d_keep: ["Păstrează", "Keep", "Оставить"],
  d_delete: ["Șterge", "Delete", "Удалить"],
  // ---- the picture
  pic_street: ["Zona adresei", "The area of the address", "Район адреса"],
  pic_est: ["Zona din estimare", "The area from the estimate", "Район из расчёта"],
  pic_none: ["Nu știm încă unde e casa", "We don't know yet where the house is", "Пока неизвестно, где дом"],
  // ---- what was recorded
  ok_visit: ["Vizita la {name}: {when}.", "Visit to {name}: {when}.", "Выезд, {name}: {when}."],
  ok_visit_x: ["Vizita la {name} e anulată.", "The visit to {name} is cancelled.", "Выезд отменён: {name}."],
  ok_again: ["{name} revine în listă {when}.", "{name} comes back to the list {when}.", "{name} снова в списке {when}."],
  ok_call_x: ["{name}: ziua e scoasă.", "{name}: the day is removed.", "{name}: день убран."],
  ok_done: ["{name}: contactat.", "{name}: answered.", "{name}: ответ дан."],
  ok_archived: ["{name} e în arhivă.", "{name} is in the archive.", "{name} в архиве."],
  ok_restored: ["{name} e din nou în listă.", "{name} is back in the list.", "{name} снова в списке."],
  ok_saved: ["Salvat.", "Saved.", "Сохранено."],
  ok_deleted: ["{name}: șters.", "{name}: deleted.", "{name}: удалено."],
  ok_copied: ["Mesajul e copiat.", "The message is copied.", "Сообщение скопировано."],
  undo: ["Anulează", "Undo", "Отменить"],
  undone: ["Anulat.", "Undone.", "Отменено."],
  bad: ["Nu s-a salvat. Verifică internetul și încearcă din nou.", "Not saved. Check the internet and try again.", "Не сохранилось. Проверьте интернет и попробуйте снова."],
  bad_db: ["Data nu poate fi salvată încă: baza de date trebuie actualizată.", "The date cannot be saved yet: the database needs an update.", "Дату пока нельзя сохранить: нужно обновить базу данных."],
  bad_part: ["Salvat, fără factură: baza de date trebuie actualizată.", "Saved without the bill: the database needs an update.", "Сохранено без счёта: нужно обновить базу данных."],
  // ---- a firm with no contact yet
  none_h: ["Aici vin oamenii care vor panouri", "People who want solar land here", "Здесь появятся те, кому нужны панели"],
  none_p: ["Fiecare apare cu ce vrea, de când așteaptă și cu un buton de apel.", "Each one shows what they want, how long they have waited and a call button.", "Для каждой заявки видно, что нужно, сколько она ждёт, и есть кнопка звонка."],
  none_page: ["Pagina ta de estimare", "Your estimate page", "Ваша страница расчёта"],
  none_page_p: ["Trimiți linkul sau o pui pe site, iar cererile ajung aici.", "Send the link or put it on your site, and the requests land here.", "Отправьте ссылку или поставьте её на сайт, и запросы придут сюда."],
  none_page_b: ["Ia linkul", "Get the link", "Взять ссылку"],
  none_site: ["Formularul de pe site", "The form on your site", "Форма на сайте"],
  none_site_p: ["Îl pui pe site-ul tău și răspunsurile ajung aici.", "Put it on your site and the answers land here.", "Поставьте её на свой сайт, и ответы придут сюда."],
  none_site_b: ["Ia formularul", "Get the form", "Взять форму"],
  none_meta: ["Facebook și Instagram", "Facebook and Instagram", "Facebook и Instagram"],
  none_meta_p: ["Formularele din reclamele tale ajung aici singure.", "The forms in your ads land here by themselves.", "Формы из вашей рекламы приходят сюда сами."],
  none_meta_b: ["Leagă pagina", "Connect the page", "Подключить страницу"],
  none_hand: ["Cine te sună", "People who call you", "Кто вам звонит"],
  none_hand_p: ["Adaugi numele și telefonul în câteva secunde.", "Add the name and the phone in a few seconds.", "Имя и телефон добавляются за несколько секунд."],
};

export const CONTACT_TEXT = T;
const AT = { ro: 0, en: 1, ru: 2 };
/** A number and its word never stand on two lines. */
export const tied = (s) => s.replace(/(\d) (?=\p{L})/gu, "$1\u00a0").replace(/: (?=\d)/g, ":\u00a0");

export function lct(key, lang = "ro", vars = null) {
  const e = T[key];
  return e ? tied(fillWords(e[AT[lang] ?? 1], vars, lang)) : key;
}

/** A visit in the middle of a sentence: "azi, la 09:00", "sâmbătă, la 11:00", "luni, 4 ianuarie, la 10:00". A day of the week is enough up to six days away. */
export function visitWhen(iso, todayKey, lang) {
  const key = mdDayKey(iso), loc = LOCALE[lang] || LOCALE.ro, v = { t: fmtTime(iso, loc) };
  if (key === todayKey) return lct("at_today", lang, v);
  if (key === addDays(todayKey, 1)) return lct("at_tomorrow", lang, v);
  if (key === addDays(todayKey, -1)) return lct("at_yesterday", lang, v);
  const near = key > addDays(todayKey, -7) && key < addDays(todayKey, 7);
  return lct("at_day", lang, { ...v, d: fmtDate(iso, loc, { weekday: "long", ...(near ? {} : { day: "numeric", month: "long" }) }) });
}

/** A day in the middle of a sentence: "mâine", "luni, 4 ianuarie". Russian leaves the weekday out, which would need another case. */
export function dayWhen(key, todayKey, lang) {
  if (key === todayKey) return lct("day_today", lang);
  if (key === addDays(todayKey, 1)) return lct("day_tomorrow", lang);
  return fmtDate(key + "T12:00:00Z", LOCALE[lang] || LOCALE.ro, { ...(lang === "ru" ? {} : { weekday: "long" }), day: "numeric", month: "long" });
}

export const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);
