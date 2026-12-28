// lib/offersText.js — the words of the Oferte page (app/(app)/projects), Romanian, English, Russian. The section is "Oferte",
// "Quotes" and "Оферты"; the installer is spoken to as "tu", the client in the messages formally. Sentences never guess
// whether a client is a man or a woman. **bold** marks are written only here. What the page shares with Contacte ("Te
// așteaptă", "Sună", "Anulează") comes from lib/contactText.js. oft("count", "ro", { n: 24 }) → "24 de oferte".
import { fillWords } from "./plural.js";
import { tied } from "./contactText.js";
import { ME } from "./offers.js";
import { LOCALE } from "./relTime.js";
import { fmtDate } from "./tz.js";

const T = {
  // ---- the line under the title: who read their offer, by name, because that is who to call
  sum_live: ["{who} îți citește oferta chiar acum.", "{who} is reading your offer right now.", "{who}: ваша оферта открыта прямо сейчас."],
  sum_1: ["{a} ți-a citit oferta {when}.", "{a} read your offer {when}.", "{a}: вашу оферту открывали {when}."],
  sum_2: ["{a} și {b} ți-au citit oferta în ultimele două zile.", "{a} and {b} read your offers in the last two days.", "{a}, {b}: ваши оферты открывали за последние два дня."],
  sum_n: ["{n#Un client ți-a citit|# clienți ți-au citit|# de clienți ți-au citit} oferta în ultimele două zile.", "{n#One client|# clients} read your offers in the last two days.", "За последние два дня ваши оферты открывали {n## клиент|# клиента|# клиентов}."],
  sum_wait: ["{n#O ofertă te așteaptă|# oferte te așteaptă|# de oferte te așteaptă}.", "{n#One offer is|# offers are} waiting for you.", "{n#Вас ждёт # оферта|Вас ждут # оферты|Вас ждут # оферт}."],
  sum_clear: ["Nicio ofertă nu te așteaptă acum.", "No offer is waiting for you now.", "Сейчас ни одна оферта вас не ждёт."],
  // ---- the stages
  stages: ["Etapele ofertelor", "The stages of your offers", "Этапы оферт"],
  st_draft: ["Ciorne", "Drafts", "Черновики"],
  st_sent: ["La clienți", "With clients", "У клиентов"],
  st_won: ["Semnate", "Signed", "Подписанные"],
  st_lost: ["Pierdute", "Lost", "Проигранные"],
  count: ["{n#o ofertă|# oferte|# de oferte}", "{n#one offer|# offers}", "{n## оферта|# оферты|# оферт}"],
  count_0: ["nicio ofertă", "no offers", "нет оферт"],
  // ---- the list
  find: ["Caută o ofertă", "Find an offer", "Найти оферту"],
  map: ["Hartă", "Map", "Карта"],
  g_rest: ["Pot aștepta", "Can wait", "Могут подождать"],
  order: ["Ordinea ofertelor", "The order of the offers", "Порядок оферт"],
  o_now: ["Cele mai urgente întâi", "Most urgent first", "Сначала срочные"],
  o_new: ["Cele mai noi întâi", "Newest first", "Сначала новые"],
  o_sum: ["Cele mai mari întâi", "Largest first", "Сначала крупные"],
  all: ["Arată toate ofertele", "Show all offers", "Показать все оферты"],
  several: ["Selectează mai multe", "Select several", "Выбрать несколько"],
  csv: ["Descarcă lista", "Download the list", "Скачать список"],
  zero: ["Nicio ofertă cu „{q}”.", "No offer matches \u201C{q}\u201D.", "Нет оферт по запросу «{q}»."],
  zero_here: ["Nicio ofertă cu „{q}” aici.", "No offer here matches \u201C{q}\u201D.", "Здесь нет оферт по запросу «{q}»."],
  zero_view: ["Nicio ofertă aici acum.", "No offers here now.", "Сейчас здесь нет оферт."],
  tick: ["Selectează {name}", "Select {name}", "Выбрать: {name}"],
  s_done: ["Gata", "Done", "Готово"],
  by: ["Se ocupă {who}", "Handled by {who}", "Ведёт {who}"],
  // ---- one offer: its line on the card
  li_live: ["**O citește acum**, {n#deschisă o dată|deschisă de # ori|deschisă de # de ori}", "**Reading it now**, opened {n#once|# times}", "**Открыта прямо сейчас**, {n#всего # раз|всего # раза|всего # раз}"],
  li_read_1: ["**Deschisă o dată**, {when}", "**Opened once**, {when}", "**Открыта один раз**, {when}"],
  li_read: ["**{n#Deschisă o dată|Deschisă de # ori|Deschisă de # de ori}**, ultima oară {when}", "**{n#Opened once|Opened # times}**, last {when}", "**{n#Открыта # раз|Открыта # раза|Открыта # раз}**, последний раз {when}"],
  li_asked: ["**A cerut un apel** {when}", "**Asked for a call** {when}", "**Просьба позвонить**, {when}"],
  li_no: ["**Refuzată** {when}: {why}", "**Declined** {when}: {why}", "**Отказ** {when}: {why}"],
  li_quiet: ["**{n#Deschisă o dată|Deschisă de # ori|Deschisă de # de ori}**, apoi liniște de {dur}", "**{n#Opened once|Opened # times}**, then silence for {dur}", "**{n#Открыта # раз|Открыта # раза|Открыта # раз}**, потом тишина {dur}"],
  li_unread: ["**Nedeschisă** de {dur}", "**Not opened** for {dur}", "**Не открывали** {dur}"],
  li_unread_over: ["**Nedeschisă** de {dur}, a expirat", "**Not opened** for {dur}, expired", "**Не открывали** {dur}, срок истёк"],
  li_left: ["**Ciornă**, neatinsă de {dur}", "**Draft**, untouched for {dur}", "**Черновик**, без изменений {dur}"],
  li_started: ["**Ciornă**, începută {when}", "**Draft**, started {when}", "**Черновик**, начат {when}"],
  li_changed: ["**Ciornă**, modificată {when}", "**Draft**, changed {when}", "**Черновик**, изменён {when}"],
  li_fresh: ["**Trimisă {when}**, încă nedeschisă", "**Sent {when}**, not opened yet", "**Отправлена {when}**, ещё не открыта"],
  li_out: ["**La client**, încă nedeschisă", "**With the client**, not opened yet", "**У клиента**, ещё не открыта"],
  li_call: ["**De sunat** {when}", "**To call** {when}", "**Позвонить** {when}"],
  li_back: ["**De revenit** {when}", "**Come back to it** {when}", "**Вернуться** {when}"],
  li_call_late: ["**De sunat** încă din {date}", "**To call** since {date}", "**Позвонить**, ждёт с {date}"],
  li_back_late: ["**De revenit** încă din {date}", "**Come back to it**, due since {date}", "**Вернуться**, ждёт с {date}"],
  li_won: ["**Semnată** pe {date}, {step}", "**Signed** on {date}, {step}", "**Подписана** {date}, {step}"],
  li_won_today: ["**Semnată azi**, {step}", "**Signed today**, {step}", "**Подписана сегодня**, {step}"],
  li_won_0: ["**Semnată**, {step}", "**Signed**, {step}", "**Подписана**, {step}"],
  li_lost: ["**Pierdută**, {n#deschisă o dată|deschisă de # ori|deschisă de # de ori}", "**Lost**, opened {n#once|# times}", "**Проиграна**, {n#открыта # раз|открыта # раза|открыта # раз}"],
  li_lost_0: ["**Pierdută**, nedeschisă", "**Lost**, never opened", "**Проиграна**, не открывали"],
  // where a signed job is, after "Semnată pe …," and in "Lucrarea e …"
  at_contract: ["la contract", "contract", "договор"],
  at_deposit: ["la avans", "advance", "аванс"],
  at_permit: ["la dosarul de racordare", "grid file", "документы на подключение"],
  at_order: ["la echipament", "equipment", "оборудование"],
  at_install: ["la montaj", "installation", "монтаж"],
  at_grid: ["la contor și contract", "meter and contract", "счётчик и договор"],
  at_commission: ["la predare", "handover", "сдача"],
  at_done: ["finalizată", "finished", "завершена"],
  // ---- one offer: the sentences of its page
  the_client: ["Clientul", "The client", "Клиент"],
  say_live: ["{who} îți citește oferta **chiar acum**.", "{who} is reading your offer **right now**.", "{who}: оферта открыта **прямо сейчас**."],
  say_read_1: ["{who} a deschis oferta **o dată, {when}**.", "{who} opened the offer **once, {when}**.", "{who}: оферту открыли **один раз, {when}**."],
  say_read: ["{who} a deschis oferta **{n#o dată|de # ori|de # de ori}**, ultima oară **{when}**.", "{who} opened the offer **{n#once|# times}**, last **{when}**.", "{who}: оферту открывали **{n## раз|# раза|# раз}**, в последний раз **{when}**."],
  say_asked: ["{who} a cerut un apel **{when}**.", "{who} asked for a call **{when}**.", "{who}: просьба позвонить, **{when}**."],
  say_no: ["{who} a refuzat oferta **{when}**: {why}.", "{who} declined the offer **{when}**: {why}.", "{who}: отказ от оферты **{when}**, причина: {why}."],
  says: ["Mesajul clientului: „{t}”", "The client wrote: \u201C{t}\u201D", "Сообщение клиента: «{t}»"],
  // why the client said no, from the short list on the offer's page
  r_price: ["prețul", "the price", "цена"],
  r_time: ["nu e momentul", "not the right time", "не время"],
  r_other_offer: ["a ales altă ofertă", "chose another offer", "выбрана другая оферта"],
  r_other: ["alt motiv", "another reason", "другая причина"],
  say_batt: ["A comparat varianta cu baterie cu cea fără.", "Compared it with and without the battery.", "Вариант с батареей сравнили с вариантом без неё."],
  say_idle: ["Azi nu ai nimic de făcut.", "Nothing to do today.", "Сегодня делать ничего не нужно."],
  say_quiet: ["{who} a deschis oferta {n#o dată|de # ori|de # de ori}, apoi **liniște de {dur}**.", "{who} opened the offer {n#once|# times}, then **silence for {dur}**.", "{who}: оферту открывали {n## раз|# раза|# раз}, потом **тишина {dur}**."],
  say_unread: ["Trimisă {when} și **niciodată deschisă**.", "Sent {when} and **never opened**.", "Отправлена {when}, но её **ни разу не открывали**."],
  say_over: ["A expirat pe {date}.", "It expired on {date}.", "Срок истёк {date}."],
  say_left: ["Neatinsă de **{dur}**. Termin-o și trimite-o.", "Untouched for **{dur}**. Finish it and send it.", "Без изменений **{dur}**. Закончите её и отправьте."],
  say_started: ["Începută **{when}**. Clientul nu a primit-o încă.", "Started **{when}**. The client does not have it yet.", "Начата **{when}**. Клиенту её ещё не отправляли."],
  say_changed: ["Modificată **{when}**. Clientul nu a primit-o încă.", "Changed **{when}**. The client does not have it yet.", "Изменена **{when}**. Клиенту её ещё не отправляли."],
  say_fresh: ["Trimisă **{when}**. Clientul nu a deschis-o încă.", "Sent **{when}**. The client has not opened it yet.", "Отправлена **{when}**. Её ещё не открывали."],
  say_out: ["Oferta e **la client**. Nu a fost deschisă încă.", "The offer is **with the client**. It has not been opened yet.", "Оферта **у клиента**. Её ещё не открывали."],
  say_call: ["Ți-ai propus să revii la ea **{when}**.", "You planned to come back to it **{when}**.", "Вы отметили день, чтобы к ней вернуться: **{when}**."],
  say_won: ["{who} a semnat pe **{date}**.", "{who} signed on **{date}**.", "{who}: оферта подписана **{date}**."],
  say_won_today: ["{who} a semnat **azi**.", "{who} signed **today**.", "{who}: оферта подписана **сегодня**."],
  say_won_0: ["{who} a **semnat** oferta.", "{who} **signed** the offer.", "{who}: оферта **подписана**."],
  say_job: ["Lucrarea e {step}.", "The job is at: {step}.", "Этап работы: {step}."],
  say_system: ["Sistemul e montat și produce.", "The system is installed and running.", "Система смонтирована и работает."],
  say_lost_1: ["{who} a deschis oferta o dată, {when}. Oferta e închisă.", "{who} opened the offer once, {when}. The offer is closed.", "{who}: оферту открыли один раз, {when}. Она закрыта."],
  say_lost: ["{who} a deschis oferta {n#o dată|de # ori|de # de ori}, ultima oară {when}. Oferta e închisă.", "{who} opened the offer {n#once|# times}, last {when}. The offer is closed.", "{who}: оферту открывали {n## раз|# раза|# раз}, в последний раз {when}. Она закрыта."],
  say_lost_0: ["{who} nu a deschis oferta. Oferta e închisă.", "{who} never opened the offer. The offer is closed.", "{who}: оферту не открывали. Она закрыта."],
  out_since: ["La client din {date}", "With the client since {date}", "У клиента с {date}"],
  out_0: ["La client", "With the client", "У клиента"],
  // ---- the buttons
  b_send: ["Trimite", "Send", "Отправить"],
  b_send_to: ["Trimite clientului", "Send to the client", "Отправить клиенту"],
  b_resend: ["Retrimite linkul", "Send it again", "Отправить ещё раз"],
  b_renew: ["Retrimite cu termen nou", "Send with a new date", "Продлить срок"],
  b_finish: ["Termină oferta", "Finish offer", "Закончить"],
  b_reopen: ["Redeschide oferta", "Reopen the offer", "Вернуть оферту в работу"],
  b_next: ["Următoarea: {name}", "Next: {name}", "Следующая: {name}"],
  // ---- what comes next
  n_signed: ["A semnat", "They signed", "Подписали"],
  n_back: ["Revino la ea", "Come back to it", "Вернуться к ней"],
  n_edit: ["Modifică oferta", "Change the offer", "Изменить оферту"],
  q_send: ["Cum o trimiți?", "How do you send it?", "Как отправить?"],
  q_resend: ["Cum o retrimiți?", "How do you send it again?", "Как отправить ещё раз?"],
  q_back: ["Când revii la ea?", "When do you come back to it?", "Когда к ней вернётесь?"],
  p_send: ["Trece la clienți, iar aici vezi când o deschide.", "It moves to your clients, and here you see when it is opened.", "Она перейдёт к клиентам, и здесь будет видно, когда её откроют."],
  p_same: ["Clientul primește același link.", "The client gets the same link.", "Клиент получит ту же ссылку."],
  p_renew: ["Clientul primește același link, cu oferta de acum, valabilă încă {dur}.", "The client gets the same link, with the offer as it is now, valid for {dur} more.", "Клиент получит ту же ссылку с текущей офертой. Она будет действовать ещё {dur}."],
  go_back: ["Înapoi", "Back", "Назад"],
  not_now: ["Nu acum", "Not now", "Не сейчас"],
  // ---- the offer in figures
  f_title: ["Oferta", "The offer", "Оферта"],
  f_price: ["Preț", "Price", "Цена"],
  f_batt_0: ["fără baterie", "no battery", "без батареи"],
  batt: ["cu baterie", "with battery", "с батареей"],
  f_until: ["Valabilă până pe", "Valid until", "Действует до"],
  f_over: ["A expirat pe", "Expired on", "Срок истёк"],
  f_valid: ["Valabilă", "Valid for", "Срок действия"],
  f_from: ["de la trimitere", "from the day it is sent", "со дня отправки"],
  l_view: ["Vezi ca clientul", "Client's view", "Как видит клиент"],
  // ---- what happened
  h_title: ["Ce s-a întâmplat", "What happened", "Что произошло"],
  h_read_1: ["A citit-o {dur}.", "Read for {dur}.", "Время чтения: {dur}."],
  h_read: ["A citit-o {dur} în total.", "Read for {dur} in total.", "Общее время чтения: {dur}."],
  under_min: ["sub un minut", "less than a minute", "меньше минуты"],
  h_open: ["{n#A deschis oferta|A deschis oferta de # ori|A deschis oferta de # de ori}", "{n#Opened the offer|Opened the offer # times}", "{n#Оферту открыли|Оферту открыли # раза|Оферту открыли # раз}"],
  h_pdf: ["A descărcat PDF-ul", "Downloaded the PDF", "PDF скачали"],
  h_request: ["A cerut un apel", "Asked for a call", "Попросили позвонить"],
  h_decline: ["A refuzat oferta: {v}", "Declined the offer: {v}", "От оферты отказались: {v}"],
  h_accept: ["A semnat oferta", "Signed the offer", "Оферту подписали"],
  h_won: ["Oferta a fost marcată semnată", "The offer was marked signed", "Оферта отмечена подписанной"],
  h_won_by: ["{who} a marcat oferta semnată", "{who} marked the offer signed", "{who}: оферта отмечена подписанной"],
  h_won_me: ["Ai marcat oferta semnată", "You marked the offer signed", "Вы отметили оферту подписанной"],
  h_sent: ["Oferta a fost trimisă{v}", "The offer was sent{v}", "Оферта отправлена{v}"],
  h_sent_by: ["{who} a trimis oferta{v}", "{who} sent the offer{v}", "{who}: оферта отправлена{v}"],
  h_sent_me: ["Ai trimis oferta{v}", "You sent the offer{v}", "Вы отправили оферту{v}"],
  h_renew: ["Oferta a fost actualizată", "The offer was updated", "Оферта обновлена"],
  h_renew_by: ["{who} a actualizat oferta", "{who} updated the offer", "{who}: оферта обновлена"],
  h_renew_me: ["Ai actualizat oferta", "You updated the offer", "Вы обновили оферту"],
  h_follow: ["A plecat un e-mail de urmărire", "A follow-up e-mail went out", "Отправлено письмо с напоминанием"],
  h_made: ["Oferta a fost începută", "The offer was started", "Оферта начата"],
  via: [" pe {v}", " by {v}", " через {v}"],
  // ---- the client
  c_title: ["Clientul", "The client", "Клиент"],
  c_by: ["Se ocupă", "Handled by", "Кто ведёт"],
  // ---- what was recorded
  ok_again: ["{name} revine în capul listei {when}.", "{name} comes back to the top of the list {when}.", "{name}: вернётся в начало списка {when}."],
  ok_day_x: ["{name}: ziua e scoasă.", "{name}: the day is removed.", "{name}: день убран."],
  ok_won: ["{name} e la Semnate.", "{name} is under Signed.", "{name}: в списке подписанных."],
  ok_lost: ["{name} e la Pierdute.", "{name} is under Lost.", "{name}: в списке проигранных."],
  ok_sent: ["{name} e la client. Aici vezi când o deschide.", "{name} is with the client. Here you see when it is opened.", "{name}: у клиента. Здесь будет видно, когда оферту откроют."],
  ok_open: ["{name} e din nou la clienți.", "{name} is with the client again.", "{name}: снова у клиента."],
  ok_draft: ["{name} e din nou la Ciorne.", "{name} is a draft again.", "{name}: снова в черновиках."],
  ok_link: ["Linkul e copiat.", "The link is copied.", "Ссылка скопирована."],
  ok_renewed: ["Oferta e valabilă din nou.", "The offer is valid again.", "Оферта снова действует."],
  ok_gone: ["{name}: ștearsă.", "{name}: deleted.", "{name}: удалена."],
  ok_many_gone: ["{n#O ofertă ștearsă|# oferte șterse|# de oferte șterse}.", "{n#One offer|# offers} deleted.", "Удалено оферт: {n}."],
  ok_many: ["{n#O ofertă schimbată|# oferte schimbate|# de oferte schimbate}.", "{n#One offer|# offers} changed.", "Изменено оферт: {n}."],
  // ---- the message to the client, as it opens in WhatsApp, Viber or the e-mail; the link last, so it opens on a press
  hello: ["Bună ziua, {client}!", "Hello {client},", "Здравствуйте, {client}!"],
  hello_0: ["Bună ziua!", "Hello,", "Здравствуйте!"],
  msg_send: ["{hello} Vă trimit oferta pentru sistemul solar de la {company}. Toate calculele din ea pot fi verificate: {url}", "{hello} here is your solar offer from {company}. Every number in it can be checked: {url}", "{hello} Отправляю вам предложение по солнечной системе от {company}. Все расчёты в нём можно проверить: {url}"],
  msg_back: ["{hello} Vă scriu în legătură cu oferta pentru sistemul solar de la {company}. Dacă aveți întrebări, vă răspund cu plăcere. Oferta e aici: {url}", "{hello} I am writing about the solar offer from {company}. If you have any questions, I will gladly answer. The offer is here: {url}", "{hello} Пишу по поводу предложения по солнечной системе от {company}. Если есть вопросы, с удовольствием отвечу. Предложение здесь: {url}"],
  msg_subject: ["Oferta pentru sistemul solar, {company}", "Your solar offer, {company}", "Предложение по солнечной системе, {company}"],
  // ---- a firm with no offer yet
  none_h: ["Aici vezi cine ți-a citit oferta", "Here you see who read your offer", "Здесь видно, кто читал вашу оферту"],
  none_p: ["Clientul o primește ca link și o citește pe telefon.", "The client gets it as a link and reads it on the phone.", "Клиент получает её ссылкой и читает на телефоне."],
  none_b: ["Prima ofertă", "First offer", "Первая оферта"],
  none_1: ["Faci oferta", "Make the offer", "Сделайте оферту"],
  none_1p: ["Din nume, adresă și factura la curent.", "From a name, an address and the electricity bill.", "Нужны имя, адрес и счёт за свет."],
  none_2: ["O trimiți", "Send it", "Отправьте её"],
  none_2p: ["Pe WhatsApp, Viber sau e-mail.", "By WhatsApp, Viber or e-mail.", "Через WhatsApp, Viber или e-mail."],
  none_3: ["Suni la timp", "Call at the right time", "Позвоните вовремя"],
  none_3p: ["Aici apare când a deschis-o, de câte ori și cât a citit.", "Here you see when it was opened, how often and for how long.", "Здесь видно, когда её открыли, сколько раз и как долго читали."],
  none_pic: ["În imagine e o ofertă de exemplu.", "The picture shows an example offer.", "На картинке пример оферты."],
  none_alt: ["O ofertă de exemplu, așa cum o vede clientul pe telefon", "An example offer, as the client sees it on the phone", "Пример оферты, как её видит клиент на телефоне"],
};

export const OFFERS_TEXT = T;
const AT = { ro: 0, en: 1, ru: 2 };

export function oft(key, lang = "ro", vars = null) {
  const e = T[key];
  return e ? tied(fillWords(e[AT[lang] ?? 1], vars, lang)) : key;
}

const dayNo = (key) => Date.parse(key + "T00:00:00Z") / 864e5;
/** A day of the past, short: "azi", "ieri", "alaltăieri", "16 dec.", and with its year when that is another one. */
function dayBack(day, todayKey, lang) {
  const back = dayNo(todayKey) - dayNo(day), loc = LOCALE[lang] || LOCALE.ro;
  if (back >= 0 && back <= 2) return new Intl.RelativeTimeFormat(loc, { numeric: "auto" }).format(-back, "day");
  return fmtDate(day + "T12:00:00Z", loc, { day: "numeric", month: "short", ...(day.slice(0, 4) === todayKey.slice(0, 4) ? {} : { year: "numeric" }) });
}

/**
 * What happened to an offer, in words.
 * @param {ReturnType<typeof import("./offers.js").storyOf>} rows
 * @returns {{ when: string, text: string }[]}
 */
export function storyWords(rows, { todayKey, lang }) {
  return rows.map((r) => {
    const v = r.key === "decline" ? oft(T["r_" + r.v] ? "r_" + r.v : "r_other", lang) : r.v ? oft("via", lang, { v: r.v }) : "";
    const who = r.by === ME ? "_me" : r.by ? "_by" : "", key = "h_" + r.key;
    return { when: dayBack(r.day, todayKey, lang), text: oft(T[key + who] ? key + who : key, lang, { n: r.n, v, who: r.by || "" }) };
  });
}
