// lib/dashText.js — the words of the dashboard (app/(app)/dashboard) and of its map: the greeting's line, the to-do rows
// that count something, the jobs by phase, the pulse, the tabs, the figures and the contracts by month. [Romanian, English,
// Russian]; anything else reads English. dt(key, lang, { n: 3 }) fills {n}, and {n#form|form|form} takes the word the
// number asks for (lib/plural.js): "o factură", "2 facturi", "20 de facturi". A number never ends a line without its word.
// Romanian speaks to the installer as "tu".
import { fillWords } from "./plural.js";

const T = {
  // ---- the summary under the greeting: "Te așteaptă o factură de încasat, 3 clienți de contactat și ..."
  sum: ["Te așteaptă {list}.", "Waiting for you: {list}.", "Нужно: {list}."],
  sum_money: [
    "{n#o factură de încasat|# facturi de încasat|# de facturi de încasat}",
    "{n#one invoice to collect|# invoices to collect}",
    "{n#получить оплату по одному счёту|получить оплату по # счетам|получить оплату по # счетам}",
  ],
  sum_talk: [
    "{n#un client de contactat|# clienți de contactat|# de clienți de contactat}",
    "{n#one client to contact|# clients to contact}",
    "{n#связаться с одним клиентом|связаться с # клиентами|связаться с # клиентами}",
  ],
  sum_jobs: [
    "{n#o lucrare de dus mai departe|# lucrări de dus mai departe|# de lucrări de dus mai departe}",
    "{n#one job to move on|# jobs to move on}",
    "{n#продвинуть один объект|продвинуть # объекта|продвинуть # объектов}",
  ],
  sum_offers: [
    "{n#o ofertă de pregătit|# oferte de pregătit|# de oferte de pregătit}",
    "{n#one offer to prepare|# offers to prepare}",
    "{n#подготовить один расчёт|подготовить # расчёта|подготовить # расчётов}",
  ],
  sum_systems: [
    "{n#un sistem de verificat|# sisteme de verificat|# de sisteme de verificat}",
    "{n#one system to check|# systems to check}",
    "{n#проверить одну станцию|проверить # станции|проверить # станций}",
  ],
  sum_stock: [
    "{n#un produs pe terminate|# produse pe terminate|# de produse pe terminate}",
    "{n#one product running out|# products running out}",
    "{n#пополнить склад по одному товару|пополнить склад по # товарам|пополнить склад по # товарам}",
  ],
  sum_none: ["Nimic nu te așteaptă acum.", "Nothing is waiting for you right now.", "Сейчас вас ничего не ждёт."],
  sum_new: ["Pornește cu datele firmei și prima ofertă.", "Start with your company's details and a first offer.", "Начните с данных фирмы и первого расчёта."],
  next_today: ["Azi la {t}: {what}, {name}.", "Today at {t}: {what}, {name}.", "Сегодня в {t}: {what}, {name}."],

  // ---- the header: what waits, what is out with clients, the way to the map
  todo_n: ["De făcut: {n}.", "To do: {n}.", "Нужно сделать: {n}."],
  out_line: ["Oferte la clienți: {n}, în valoare de {v}.", "Quotes with clients: {n}, worth {v}.", "Оферт у клиентов: {n}, на сумму {v}."],
  search_short: ["Caută oferte", "Search quotes", "Поиск оферт"],
  map_btn: ["Harta clienților", "Client map", "Карта клиентов"],
  map_short: ["Hartă", "Map", "Карта"],

  // ---- the to-do card: its line, its three filters, a visit's row
  td_sub: [
    "Cele mai urgente primele. Fiecare rând are butonul lui: îl apeși și pasul e marcat.",
    "Most urgent first. Each row has its own button: press it and the step is recorded.",
    "Сначала самое срочное. У каждой строки своя кнопка: нажмите, и шаг отмечен.",
  ],
  td_all: ["Toate", "All", "Все"],
  td_today: ["Azi", "Today", "Сегодня"],
  td_urgent: ["Urgente", "Urgent", "Срочные"],
  td_none: ["Nimic aici acum.", "Nothing here right now.", "Сейчас здесь ничего нет."],
  stuck_n: ["{n#blocată|blocate|blocate}", "{n} stuck", "застряли: {n}"],
  stuck_q: ["{n#ofertă blocată|oferte blocate|de oferte blocate}", "{n#quote stuck|quotes stuck}", "{n#оферта застряла|оферты застряли|оферт застряло}"],
  kind_visit: ["Vizită tehnică", "Site visit", "Выезд на объект"],
  mv_visit: ["Programată **{when}**.", "Booked for **{when}**.", "Назначен на **{when}**."],
  vis_today: ["azi, {t}", "today, {t}", "сегодня, {t}"],
  vis_tomorrow: ["mâine, {t}", "tomorrow, {t}", "завтра, {t}"],
  cal_google: ["Google Calendar", "Google Calendar", "Google Календарь"],
  cal_file: ["Fișier pentru alt calendar", "File for another calendar", "Файл для другого календаря"],
  open_short: ["Deschide", "Open", "Открыть"],

  // ---- the jobs by phase
  ph_h: ["Lucrările pe etape", "Jobs by phase", "Объекты по этапам"],
  ph_p: [
    "Apasă pe o etapă ca să vezi lucrările și să faci pasul următor la fiecare.",
    "Tap a phase to see its jobs and do each one's next step.",
    "Нажмите на этап, чтобы увидеть объекты и сделать следующий шаг по каждому.",
  ],
  ph_n: ["{n#lucrare|lucrări|de lucrări}", "{n#job|jobs}", "{n#объект|объекта|объектов}"],
  ph_systems: ["Toate sistemele", "All systems", "Все станции"],
  pf_line: [
    "{n#lucrare semnată nu e|lucrări semnate nu sunt|de lucrări semnate nu sunt} încă într-un portofoliu. Valoare: {v}.",
    "{n#signed job is|signed jobs are} not in a portfolio yet. Worth: {v}.",
    "Подписанных объектов вне портфеля: {n}, на {v}.",
  ],

  // ---- the pulse: who reads the offers
  pu_h: ["Pulsul ofertelor", "Proposal pulse", "Пульс оферт"],
  pu_p: ["Se actualizează în fiecare minut", "Updates every minute", "Обновляется каждую минуту"],
  pu_24: [
    "{n#ofertă citită|oferte citite|de oferte citite} în ultimele 24 de ore",
    "{n#offer read|offers read} in the last 24 hours",
    "Прочитано за 24 часа: {n}",
  ],
  pu_views: ["Deschideri săptămâna asta", "Views this week", "Просмотры за неделю"],
  pu_offers: ["Oferte deschise", "Offers opened", "Открыто оферт"],
  pu_read: ["Citire în medie", "Average reading", "Чтение в среднем"],
  pu_min: ["{n} min", "{n} min", "{n} мин"],
  pu_now: ["citește acum", "reading now", "читает сейчас"],
  pe_open: ["a deschis oferta {when}", "opened the offer {when}", "оферта открыта {when}"],
  pe_toggle_batt: ["a încercat varianta cu baterie {when}", "tried the battery option {when}", "просмотрен вариант с батареей {when}"],
  pe_option: ["a comparat variantele {when}", "compared the options {when}", "варианты сравнили {when}"],
  pe_request: ["a cerut un telefon {when}", "asked for a call {when}", "просьба перезвонить {when}"],
  pe_accept: ["a semnat oferta {when}", "signed the offer {when}", "оферта подписана {when}"],
  pu_0: [
    "Nicio ofertă deschisă săptămâna aceasta. Trimite una și o vezi aici în clipa în care e citită.",
    "No proposal opened this week yet. Send one and you will see it here the moment it is read.",
    "На этой неделе оферты ещё не открывали. Отправьте одну, и вы увидите здесь, когда её прочитают.",
  ],

  // ---- the tabs under them: recent offers, contacts, installations, papers, figures, activity
  bk_h: ["Oferte, contacte și lucrări", "Quotes, leads and jobs", "Оферты, заявки и объекты"],
  bk_quotes: ["Toate ofertele", "All quotes", "Все оферты"],
  bk_leads: ["Toate contactele", "All leads", "Все заявки"],
  bk_jobs: ["Toate lucrările", "All jobs", "Все объекты"],
  bk_inst: ["Șapte pași, de la contract la predare. Pasul următor îl marchezi de aici.", "Seven steps, from the contract to the handover. Record the next one here.", "Семь шагов, от договора до сдачи. Следующий можно отметить здесь."],
  col_opens: ["Deschideri", "Opens", "Просмотры"],
  op_none: ["nedeschisă", "not opened", "не открыта"],
  op_unsent: ["netrimisă", "not sent", "не отправлена"],
  op_n: ["{n#o dată|de # ori|de # de ori}, {when}", "{n#once|# times}, {when}", "{n#раз|раза|раз}, {when}"],
  steps_n: ["{d} din {n}", "{d} of {n}", "{d} из {n}"],

  // ---- the first to-do, on its own at the top, and the list under it
  first_h: ["Începe cu", "Start with", "Начните с этого"],
  more_for: ["Mai multe pentru {name}", "More for {name}", "Ещё: {name}"],
  copied: ["Link copiat pentru {name}. Trimite-l clientului într-un mesaj.", "Link copied for {name}. Send it to the client in a message.", "Ссылка для «{name}» скопирована. Отправьте её клиенту в сообщении."],

  said_x: ["Închide mesajul", "Close the message", "Закрыть сообщение"],
  away: ["{n#lăsată|lăsate|lăsate} pentru mâine", "{n} left for tomorrow", "Отложено до завтра: {n}"],
  back: ["Adu înapoi", "Bring back", "Вернуть"],

  // ---- to-do rows
  open_offer: ["Deschide oferta", "Open the offer", "Открыть оферту"],
  open_job: ["Deschide lucrarea", "Open the job", "Открыть объект"],
  finish_offer: ["Termină oferta", "Finish the offer", "Закончить оферту"],
  mv_hot: [
    "{n#Deschisă o dată|Deschisă de **# ori**|Deschisă de **# de ori**}, ultima oară **{when}**. Se decide acum: sună azi.",
    "{n#Opened once|Opened **# times**}, most recently **{when}**. They are deciding: call today.",
    "{n#Открыто **# раз**|Открыто **# раза**|Открыто **# раз**}, последний раз **{when}**. Клиент решает: позвоните сегодня.",
  ],
  mv_hot_batt: [
    "{n#Deschisă o dată|Deschisă de **# ori**|Deschisă de **# de ori**}, ultima oară **{when}**, cu varianta cu baterie. Întreabă despre stocare.",
    "{n#Opened once|Opened **# times**}, most recently **{when}**, with the battery option on. Ask about storage.",
    "{n#Открыто **# раз**|Открыто **# раза**|Открыто **# раз**}, последний раз **{when}**, с вариантом с батареей. Спросите о накопителе.",
  ],
  mv_hot_recent: [
    "Deschisă de {n#**# ori**|**# ori**|**# de ori**} în ultimele 2 zile, ultima oară **{when}**. Sună acum.",
    "Opened **{n#once|# times}** in the last 2 days, most recently **{when}**. Call now.",
    "{n#Открыто **# раз**|Открыто **# раза**|Открыто **# раз**} за последние 2 дня, последний раз **{when}**. Позвоните сейчас.",
  ],
  mv_quiet: [
    "{n#Deschisă o dată|Deschisă de # ori|Deschisă de # de ori}, apoi **liniște de {dur}**.",
    "{n#Opened once|Opened # times}, then **silent for {dur}**.",
    "{n#Открыто # раз|Открыто # раза|Открыто # раз}, потом **тишина {dur}**.",
  ],
  mv_step: ["Pasul următor: **{step}**.", "Next step: **{step}**.", "Следующий шаг: **{step}**."],
  mv_step_wait: ["Pasul următor: **{step}**. Așteaptă de {dur}.", "Next step: **{step}**. Waiting for {dur}.", "Следующий шаг: **{step}**. Ждёт {dur}."],
  mv_start: ["Semnată {when}. Primul pas: **{step}**.", "Signed {when}. First step: **{step}**.", "Подписано {when}. Первый шаг: **{step}**."],
  mv_pay_late: ["Factura {no} a depășit termenul cu **{dur}**: **{sum}**.", "Invoice {no} is **{dur}** past its due day: **{sum}**.", "Срок оплаты счёта {no} прошёл, **{dur}**: **{sum}**."],
  mv_pay_proof: ["A trimis **dovada plății** pentru factura {no}, **{sum}**. Verifică și înregistrează banii.", "Sent **proof of payment** for invoice {no}, **{sum}**. Check it and record the money.", "Прислано **подтверждение оплаты** счёта {no}, **{sum}**. Проверьте и отметьте оплату."],
  mv_request: ["**{kind}**, scris de client {when}.", "**{kind}**, written by the client {when}.", "**{kind}**, клиент написал {when}."],
  mv_request_own: ["**{kind}**, notată {when}. Încă neprogramată.", "**{kind}**, noted {when}. Not planned yet.", "**{kind}**, записано {when}. Ещё не запланировано."],
  mv_low: ["Luna trecută a produs **{p}%** din cât estimează oferta. Merită o verificare.", "Last month it produced **{p}%** of what the offer estimates. Worth a look.", "За прошлый месяц выработка **{p}%** от расчёта в оферте. Стоит проверить."],
  kind_job: ["Lucrare", "Job", "Объект"],
  kind_pay_late: ["Factură întârziată", "Late invoice", "Просроченный счёт"],
  kind_pay_proof: ["Dovadă de plată", "Proof of payment", "Подтверждение оплаты"],
  kind_request: ["Cerere de service", "Service request", "Обращение в сервис"],
  act_request: ["Deschide cererea", "Open the request", "Открыть обращение"],
  act_received: ["Am primit banii", "The money came in", "Деньги получены"],

  // ---- the same rows in a few words, for the map's list
  b_live: ["Citește oferta acum", "Reading the offer now", "Читает оферту сейчас"],
  b_hot: ["{n#Ofertă deschisă o dată|Ofertă deschisă de # ori|Ofertă deschisă de # de ori}", "{n#Offer opened once|Offer opened # times}", "{n#Оферта открыта # раз|Оферта открыта # раза|Оферта открыта # раз}"],
  b_unopened: ["Oferta nu a fost deschisă", "Offer not opened yet", "Оферту ещё не открывали"],
  b_quiet: ["{n#Deschisă o dată|Deschisă de # ori|Deschisă de # de ori}, apoi liniște", "{n#Opened once|Opened # times}, then silence", "{n#Открыта # раз|Открыта # раза|Открыта # раз}, потом тишина"],
  b_followup: ["De revenit la client", "Follow up with the client", "Пора связаться с клиентом"],
  b_draft: ["Ofertă de terminat", "Offer to finish", "Оферту нужно закончить"],
  b_proof: ["Dovadă de plată, {sum}", "Proof of payment, {sum}", "Подтверждение оплаты, {sum}"],
  b_late: ["Factură întârziată, {sum}", "Late invoice, {sum}", "Счёт просрочен, {sum}"],
  b_request: ["Cerere: {kind}", "Request: {kind}", "Обращение: {kind}"],
  b_advance: ["De trimis factura de avans", "Send the deposit invoice", "Отправьте счёт на аванс"],
  b_start: ["Primul pas: {step}", "First step: {step}", "Первый шаг: {step}"],
  b_step: ["Urmează: {step}", "Next: {step}", "Далее: {step}"],
  b_grid: ["De sunat la {op}", "Call {op}", "Позвонить: {op}"],
  b_short: ["Lipsește din stoc: {item}", "Short in stock: {item}", "Не хватает: {item}"],
  b_bill: ["Montat, fără factură", "Installed, not invoiced", "Смонтировано, без счёта"],
  b_health: ["Produce {p}% din cât scrie în ofertă", "Producing {p}% of its offer", "Выработка {p}% от оферты"],
  b_low: ["Luna trecută: {p}% din ofertă", "Last month: {p}% of its offer", "За прошлый месяц: {p}% от оферты"],
  b_nodata: ["Ultima citire: {month}", "Last reading: {month}", "Последние показания: {month}"],
  b_unmonitored: ["Nicio citire de producție", "No production readings", "Показаний выработки нет"],
  b_gap: ["De înregistrat: {stage}", "To record: {stage}", "Отметить: {stage}"],
  b_visit: ["Vizită {when}", "Visit {when}", "Выезд {when}"],
  b_visited: ["Vizita a fost, urmează oferta", "Visited, the offer is next", "Выезд состоялся, нужна оферта"],
  b_call: ["De sunat azi", "Call back today", "Перезвонить сегодня"],
  b_call_late: ["De sunat din {date}", "Call back, since {date}", "Перезвонить, ждёт с {date}"],
  b_lead: ["Contact nou, {channel}", "New lead, {channel}", "Новая заявка, {channel}"],
  // "A venit pe Viber, ieri": an app by its name, anything else in its own words
  came_app: ["pe **{channel}**", "via **{channel}**", "через **{channel}**"],
  came_website: ["prin **formularul de pe site**", "through **the website form**", "через **форму на сайте**"],
  came_referral: ["prin **recomandare**", "by **referral**", "**по рекомендации**"],
  came_coldcall: ["dintr-un **apel la rece**", "from a **cold call**", "после **холодного звонка**"],
  came_other: ["din **altă parte**", "from **elsewhere**", "из **другого источника**"],

  // ---- the map of clients: the list over it
  mp_all: ["Toți", "All", "Все"],
  mp_wait: ["Te așteaptă", "Waiting", "Ждут вас"],
  mp_visits: ["Vizite", "Visits", "Выезды"],
  mp_n: ["{n#client|clienți|de clienți}", "{n#client|clients}", "{n#клиент|клиента|клиентов}"],
  mp_n_w: ["{n#unul te așteaptă|# te așteaptă|# te așteaptă}", "{n#one is waiting|# are waiting}", "ждут вас: {n}"],
  mp_n_v: ["{n#vizită|vizite|de vizite}", "{n#visit|visits}", "{n#выезд|выезда|выездов}"],
  mp_more: ["{name} și încă {n}", "{name} and {n} more", "{name} и ещё {n}"],
  mp_around: ["{town} și în jur", "{town} and around", "{town} и рядом"],
  mp_under: ["în curs", "under way", "идёт"],
  mp_none_h: ["Nu te așteaptă nimeni acum", "Nobody is waiting right now", "Сейчас вас никто не ждёт"],
  mp_none_p: ["Când cineva deschide o ofertă sau îți scrie, apare aici.", "When someone opens an offer or writes to you, they appear here.", "Когда кто-то откроет оферту или напишет вам, он появится здесь."],
  mp_visits_0: ["Nicio vizită programată", "No visits planned", "Выездов не запланировано"],
  mp_visits_p: ["Vizitele la contacte și cele ale echipelor de montaj apar aici, pe zile.", "Visits to leads and your crews' visits appear here, day by day.", "Здесь по дням появятся выезды к клиентам и выезды бригад."],
  mp_off_h: ["Fără adresă", "No address", "Без адреса"],
  mp_off_p: ["{n#client nu apare pe hartă|clienți nu apar pe hartă|de clienți nu apar pe hartă}", "{n#client is not on the map|clients are not on the map}", "Не видны на карте: {n}"],
  mp_off_more: ["Arată încă {n}", "Show {n} more", "Показать ещё {n}"],
  mp_empty_h: ["Harta se umple cu clienții tăi", "The map fills up with your clients", "Карта заполнится вашими клиентами"],
  mp_empty_p: ["Fiecare contact și fiecare ofertă cu adresă apare aici, la locul lor.", "Every lead and every offer with an address appears here, where it is.", "Каждая заявка и каждая оферта с адресом появится здесь, на своём месте."],
  mp_first: ["Fă prima ofertă", "Make your first offer", "Сделать первую оферту"],
  mp_add_lead: ["Adaugă contact", "Add a lead", "Добавить заявку"],
  // the map itself
  mp_aria: ["Harta clienților, văzută din satelit", "The client map, seen from above", "Карта клиентов, вид со спутника"],
  mp_whole: ["Toată harta", "Whole map", "Вся карта"],
  mp_fail: ["Harta nu s-a încărcat. Lista clienților merge și fără ea.", "The map did not load. The client list works without it.", "Карта не загрузилась. Список клиентов работает и без неё."],
  mp_again: ["Încearcă din nou", "Try again", "Попробовать снова"],
  mp_in: ["Mai aproape", "Zoom in", "Приблизить"],
  mp_out: ["Mai departe", "Zoom out", "Отдалить"],
  mp_key_w: ["te așteaptă", "waiting for you", "ждут вас"],
  mp_key_c: ["nimic de făcut", "nothing to do", "ничего не нужно"],
  // the open client
  mp_street: ["Zona adresei, fără punct exact", "The area of the address, not the exact house", "Район адреса, без точного дома"],
  mp_estimate: ["Zona din estimare, fără adresă", "The area from their estimate, no address", "Район из расчёта, без адреса"],
  mp_town: ["Știm doar localitatea", "Only the town is known", "Известен только населённый пункт"],
  mp_district: ["Știm doar raionul", "Only the district is known", "Известен только район"],
  mp_nowhere: ["Nu știm unde e casa", "We don't know where the house is", "Неизвестно, где дом"],
  mp_mark: ["Marchează casa", "Mark the house", "Отметить дом"],
  mp_add: ["Adaugă adresa", "Add the address", "Добавить адрес"],
  mp_close: ["Închide", "Close", "Закрыть"],
  mp_later: ["Lasă pe mâine", "Leave for tomorrow", "Отложить на завтра"],
  mp_next: ["Următorul client", "Next client", "Следующий клиент"],
  mp_left: ["{name}: pe mâine.", "{name}: left for tomorrow.", "{name}: до завтра."],
  mp_open_lead: ["Deschide contactul", "Open the lead", "Открыть заявку"],
  mp_calm: ["Nu trebuie să faci nimic acum.", "Nothing for you to do right now.", "Сейчас делать ничего не нужно."],
  mp_f_value: ["Valoare", "Value", "Сумма"],
  mp_f_contract: ["Contract", "Contract", "Договор"],
  mp_f_system: ["Sistem", "System", "Система"],
  mp_f_panels: ["{n#panou|panouri|de panouri}", "{n#panel|panels}", "{n#панель|панели|панелей}"],
  mp_f_batt: ["baterie de {kwh}", "{kwh} battery", "батарея {kwh}"],
  mp_f_back: ["Se recuperează în", "Pays back in", "Окупится за"],
  mp_f_opens: ["Oferta a fost deschisă", "The offer was opened", "Оферту открывали"],
  mp_f_opens_n: ["{n#o dată|de # ori|de # de ori}", "{n#once|# times}", "{n#раз|раза|раз}"],
  mp_f_paid: ["Încasat", "Collected", "Получено"],
  mp_f_of: ["din {sum}", "of {sum}", "из {sum}"],
  mp_f_step: ["Pasul", "Step", "Шаг"],
  mp_f_visit: ["Următoarea vizită", "Next visit", "Следующий выезд"],
  mp_f_visit_0: ["neprogramată", "not booked", "не назначен"],
  mp_f_year: ["Producție pe an", "Yearly production", "Выработка за год"],
  mp_f_year_s: ["estimată în ofertă", "estimated in the offer", "по расчёту в оферте"],
  mp_f_share: ["Față de ofertă", "Against the offer", "По сравнению с офертой"],
  mp_f_share_s: ["după {n#lună de citiri|luni de citiri|de luni de citiri}", "after {n#month|months} of readings", "за {n#месяц|месяца|месяцев} показаний"],
  mp_f_source: ["De unde a venit", "Where they came from", "Откуда заявка"],
  mp_f_wrote: ["A scris", "Wrote", "Дата заявки"],
  mp_f_seen: ["Estimarea văzută", "Estimate they saw", "Показанный расчёт"],
  mp_f_seen_0: ["fără estimare", "no estimate", "расчёта нет"],
  mp_wrote_h: ["Ce a scris", "What they wrote", "Что написал клиент"],
  mp_steps_h: ["Pașii lucrării", "The job's steps", "Шаги объекта"],

  // ---- the four figures
  f_out_s: ["{n#ofertă la client|oferte la clienți|de oferte la clienți}", "{n#quote with a client|quotes with clients}", "{n#оферта у клиента|оферты у клиентов|оферт у клиентов}"],
  f_out_u: ["{n#ofertă|oferte|de oferte}, {m#nedeschisă|nedeschise|nedeschise}", "{n#quote|quotes}, {m} not opened", "{n#оферта|оферты|оферт}, не открыто: {m}"],
  f_live_s: ["{n#semnată, încă nu produce|semnate, încă nu produc|semnate, încă nu produc}", "{n} signed, not producing yet", "подписаны, ещё не работают: {n}"],
  f_live_0: ["toate lucrările semnate produc", "every signed job is producing", "все подписанные станции работают"],
  f_owed: ["De încasat", "To collect", "К получению"],
  f_owed_s: ["{n#factură emisă|facturi emise|de facturi emise}", "{n#invoice issued|invoices issued}", "{n#счёт выставлен|счёта выставлено|счетов выставлено}"],
  f_owed_l: ["{n#factură emisă|facturi emise|de facturi emise}, {m#întârziată|întârziate|întârziate}", "{n#invoice issued|invoices issued}, {m} late", "{n#счёт выставлен|счёта выставлено|счетов выставлено}, просрочено: {m}"],
  f_bill_s: ["{n#semnată fără factură de avans|semnate fără factură de avans|semnate fără factură de avans}", "{n} signed without a deposit invoice", "подписаны без счёта на аванс: {n}"],
  f_in_s: ["{n#plată înregistrată|plăți înregistrate|de plăți înregistrate}", "{n#payment recorded|payments recorded}", "{n#платёж записан|платежа записано|платежей записано}"],
  f_in_0: ["nicio plată înregistrată încă", "no payment recorded yet", "платежей пока нет"],
  f_win_s: ["{w#semnată|semnate|semnate}, {l#pierdută|pierdute|pierdute}", "{w} won, {l} lost", "выиграно: {w}, проиграно: {l}"],
  // before the first signed job: do clients open what they were sent, and what is still to finish
  f_read: ["Deschise de clienți", "Opened by clients", "Открыто клиентами"],
  f_read_v: ["{k} din {n}", "{k} of {n}", "{k} из {n}"],
  f_read_s: ["ultima oară {when}", "most recently {when}", "последний раз {when}"],
  f_read_0: ["încă niciuna", "none yet", "пока ни одной"],
  f_drafts: ["Ciorne", "Drafts", "Черновики"],
  f_drafts_s: ["{n#ofertă de terminat|oferte de terminat|de oferte de terminat}", "{n#offer to finish|offers to finish}", "{n#оферту нужно закончить|оферты нужно закончить|оферт нужно закончить}"],

  // ---- the next seven days
  wk_h: ["Următoarele 7 zile", "The next 7 days", "Следующие 7 дней"],
  wk_link: ["Echipele de montaj", "The crews' week", "Неделя бригад"],
  wk_none: ["Nimic programat în următoarele 7 zile.", "Nothing planned for the next 7 days.", "На ближайшие 7 дней ничего не запланировано."],
  wk_book_lead: ["Programează o vizită", "Book a visit", "Назначить выезд"],
  wk_today: ["Azi", "Today", "Сегодня"],
  wk_tomorrow: ["Mâine", "Tomorrow", "Завтра"],
  wk_visit: ["Vizită tehnică", "Site visit", "Технический осмотр"],
  wk_crew_other: ["Vizita echipei", "Crew visit", "Выезд бригады"],
  wk_due: ["Ultima zi de plată, {sum}", "Last day to pay, {sum}", "Последний день оплаты, {sum}"],
  wk_call: ["Ai spus că suni înapoi", "You said you would call back", "Вы обещали перезвонить"],
  wk_follow: ["Ai notat să revii la client", "You planned a follow-up", "Вы планировали связаться"],
  wk_ring: ["Sună: {name}", "Call: {name}", "Позвонить: {name}"],
  wk_n: ["{day}: {n#lucru programat|lucruri programate|de lucruri programate}", "{day}: {n#thing planned|things planned}", "{day}: {n#дело|дела|дел}"],

  // ---- contracts signed, by month
  ch_h: ["Contracte semnate", "Contracts signed", "Подписанные договоры"],
  ch_sub: ["Valoarea după ziua semnării, ultimele 6 luni", "By the day of signing, the last 6 months", "По дню подписания, последние 6 месяцев"],
  ch_all: ["Toate cifrele", "All figures", "Все цифры"],
  ch_n: ["{n#contract|contracte|de contracte}", "{n#contract|contracts}", "{n#договор|договора|договоров}"],
  ch_none: ["{month}: niciun contract semnat încă", "{month}: no contract signed yet", "{month}: договоров пока нет"],
  ch_now: ["{month}: {n#contract|contracte|de contracte}", "{month}: {n#contract|contracts}", "{month}: {n#договор|договора|договоров}"],
  ch_undated: ["{n#lucrare semnată nu are ziua semnării și nu apare aici|lucrări semnate nu au ziua semnării și nu apar aici|de lucrări semnate nu au ziua semnării și nu apar aici}.", "{n#signed job has no signing day and is left out|signed jobs have no signing day and are left out}.", "Без дня подписания, здесь не показаны: {n}."],

  // ---- the clients, by where they are
  bd_h: ["Clienții tăi, pe etape", "Your clients, by stage", "Ваши клиенты по этапам"],
  bd_sub: ["Fiecare client apare o singură dată, acolo unde a ajuns.", "Each client appears once, at the stage they have reached.", "Каждый клиент показан один раз, на своём этапе."],
  bd_days: ["Zilele spun de când așteaptă.", "The days say how long they have waited.", "Дни показывают, сколько он ждёт."],
  bd_all: ["Vezi încă {n}", "See {n} more", "Показать ещё {n}"],
  bd_stuck: ["{n#așteaptă prea mult|așteaptă prea mult|așteaptă prea mult}", "{n#has waited too long|have waited too long}", "Слишком долго ждут: {n}"],
  bd_leads_0: ["Niciun contact deschis.", "No open leads.", "Открытых заявок нет."],
  bd_offers_0: ["Nicio ofertă deschisă.", "No open offers.", "Открытых оферт нет."],
  bd_jobs_0: ["Nicio lucrare în execuție.", "No jobs in progress.", "Объектов в работе нет."],
  bd_service_0: ["Niciun sistem predat încă. Lucrările terminate apar aici.", "No system handed over yet. Finished jobs appear here.", "Сданных станций пока нет. Завершённые объекты появятся здесь."],
  c_fresh: ["{n#nou|noi|noi}", "{n} new", "{n#новая|новые|новых}"],
  c_contacted: ["{n#contactat|contactate|contactate}", "{n} contacted", "в работе: {n}"],
  c_visit: ["{n} cu vizită stabilită", "{n} with a visit booked", "с назначенным выездом: {n}"],
  c_sent: ["{n#la client|la clienți|la clienți}", "{n#with the client|with clients}", "у клиентов: {n}"],
  c_draft: ["{n#ciornă|ciorne|de ciorne}", "{n#draft|drafts}", "{n#черновик|черновика|черновиков}"],
  c_you: ["{n} la tine", "{n} with you", "у вас: {n}"],
  c_client: ["{n#la client|la clienți|la clienți}", "{n#with the client|with clients}", "у клиентов: {n}"],
  c_operator: ["{n} la operator", "{n} with the operator", "у оператора: {n}"],
  c_look: ["{n} de verificat", "{n} to look at", "проверить: {n}"],
  c_fine: ["toate merg cum trebuie", "all doing as they should", "все работают как надо"],
  c_noread: ["{n#fără citiri|fără citiri|fără citiri}", "{n} with no readings", "без показаний: {n}"],
  // what is said beside a client's name
  s_new: ["contact nou", "new lead", "новая заявка"],
  s_contacted: ["contactat", "contacted", "на связи"],
  s_visit: ["vizită {when}", "visit {when}", "выезд: {when}"],
  s_visited: ["vizită făcută", "visited", "выезд состоялся"],
  s_callback: ["de sunat pe {date}", "call on {date}", "позвонить {date}"],
  s_draft: ["ciornă", "draft", "черновик"],
  s_unread: ["nedeschisă încă", "not opened yet", "ещё не открыта"],
  s_read: ["{n#deschisă o dată|deschisă de # ori|deschisă de # de ori}", "{n#opened once|opened # times}", "{n#открыта # раз|открыта # раза|открыта # раз}"],
  s_ratio: ["{p}% din cât scrie în ofertă", "{p}% of its offer", "{p}% от оферты"],
  s_noread: ["fără citiri încă", "no readings yet", "показаний ещё нет"],
  s_request: ["cerere de la client", "request from the client", "обращение клиента"],
};

export const DASH_TEXT = T;
const AT = { ro: 0, en: 1, ru: 2 };

/** "2 facturi" and "просрочено: 1" with the two tied together: a number and its word are never on two lines. */
export const keepNumbers = (s) => String(s).replace(/(\d) (?=\p{L})/gu, "$1\u00a0").replace(/: (?=\d)/g, ":\u00a0");

/** dt("sum_money", "ro", { n: 2 }) → "2 facturi de încasat" */
export function dt(key, lang = "ro", vars = null) {
  const e = T[key];
  if (!e) return key;
  return keepNumbers(fillWords(e[AT[lang] ?? 1], vars, lang));
}

/** "a, b și c" in the reader's language. */
export function listOf(parts, lang = "ro") {
  const loc = { ro: "ro-RO", en: "en-GB", ru: "ru-RU" }[lang] || "en-GB";
  return new Intl.ListFormat(loc, { style: "long", type: "conjunction" }).format(parts);
}
