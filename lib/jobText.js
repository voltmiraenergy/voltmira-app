// lib/jobText.js — the words of Phase 3 (docs/features/phase3.md): the jobs board and the crews' calendar ("Lucrări",
// /jobs), the visit emails the client gets, the on-site record on a won quote, and the handover document. The
// installer is spoken to as "tu" in Romanian; the client's emails and the handover say "dumneavoastră" (ru/uk
// "вы/ви"). lib/jobText.test.js holds every key to four languages, the same placeholders, and no dash, middle dot or
// check mark. jt(key, lang, { x }) fills {x}.

import { fillWords } from "./plural.js";

const T = {
  // ---- the page
  title: { en: "Jobs", ro: "Lucrări", ru: "Объекты", uk: "Об’єкти" },
  sub: { en: "Every signed job on one board, and the crews' week.", ro: "Toate lucrările semnate pe o singură tablă, și săptămâna echipelor.", ru: "Все подписанные объекты на одной доске и неделя бригад.", uk: "Усі підписані об’єкти на одній дошці й тиждень бригад." },
  tab_board: { en: "Board", ro: "Tablă", ru: "Доска", uk: "Дошка" },
  tab_week: { en: "Crews' week", ro: "Săptămâna echipelor", ru: "Неделя бригад", uk: "Тиждень бригад" },
  needs_db: { en: "Needs the database update (add-jobs-board.sql) for crews, visits and the on-site record.", ro: "Are nevoie de actualizarea bazei de date (add-jobs-board.sql) pentru echipe, vizite și fișa de șantier.", ru: "Нужно обновление базы данных (add-jobs-board.sql) для бригад, визитов и записи на объекте.", uk: "Потрібне оновлення бази даних (add-jobs-board.sql) для бригад, візитів і запису на об’єкті." },

  // ---- the board
  col_signed: { en: "Signed", ro: "Semnat", ru: "Подписан", uk: "Підписано" },
  col_deposit: { en: "Deposit", ro: "Avans", ru: "Аванс", uk: "Аванс" },
  col_permit: { en: "Permit", ro: "Autorizație", ru: "Разрешение", uk: "Дозвіл" },
  col_order: { en: "Equipment", ro: "Echipament", ru: "Оборудование", uk: "Обладнання" },
  col_install: { en: "Installation", ro: "Montaj", ru: "Монтаж", uk: "Монтаж" },
  col_grid: { en: "Grid", ro: "Racordare", ru: "Подключение", uk: "Приєднання" },
  col_commission: { en: "Running", ro: "În funcțiune", ru: "Работает", uk: "Працює" },
  board_empty: { en: "No signed job yet. A quote the client signs, or you mark won, comes here.", ro: "Nicio lucrare semnată încă. O ofertă semnată de client sau marcată câștigată apare aici.", ru: "Подписанных объектов пока нет. Сюда попадает предложение, подписанное клиентом или отмеченное выигранным.", uk: "Підписаних об’єктів ще немає. Сюди потрапляє пропозиція, підписана клієнтом або позначена виграною." },
  col_empty: { en: "Nothing here", ro: "Nimic aici", ru: "Пусто", uk: "Порожньо" },
  days_here: { en: "{n} d in this step", ro: "{n} z în acest pas", ru: "{n} дн. на шаге", uk: "{n} дн. на кроці" },
  // a card past the working rule for its next step (lib/jobBoard.js stuckOf); {n#forms} takes the word the count takes (lib/plural.js)
  stuck_at: { en: "Stuck for {n#day|days} at {col}", ro: "Blocată de {n#zi|zile|de zile} la {col}", ru: "Стоит {n#день|дня|дней} на этапе «{col}»", uk: "Стоїть {n#день|днів} на етапі «{col}»" },
  stuck_op: { en: "Waiting {n#day|days} on the grid operator", ro: "Așteaptă operatorul de rețea de {n#zi|zile|de zile}", ru: "Ждёт оператора сети {n#день|дня|дней}", uk: "Чекає оператора мережі {n#день|днів}" },
  stuck_next: { en: "What comes next", ro: "Ce urmează", ru: "Что дальше", uk: "Що далі" },
  next_visit: { en: "Next visit: {d}", ro: "Următoarea vizită: {d}", ru: "Следующий визит: {d}", uk: "Наступний візит: {d}" },
  move_to: { en: "Move to", ro: "Mută la", ru: "Переместить в", uk: "Перемістити до" },
  move_hint: { en: "Drag a card to another step, or use Move to. The quote's install checklist follows.", ro: "Trage un card la alt pas sau folosește Mută la. Lista de montaj a ofertei se actualizează.", ru: "Перетащите карточку на другой шаг или используйте «Переместить в». Чек-лист монтажа обновится.", uk: "Перетягніть картку на інший крок або скористайтеся «Перемістити до». Чек-лист монтажу оновиться." },
  move_inv_q: { en: "Move it to \"{col}\"? The client's invoice for this step is issued now: {list}.", ro: "Muți la „{col}”? Factura clientului pentru acest pas se emite acum: {list}.", ru: "Переместить в «{col}»? Счёт клиенту за этот шаг выставится сейчас: {list}.", uk: "Перемістити до «{col}»? Рахунок клієнту за цей крок буде виставлено зараз: {list}." },
  v_delete_q: { en: "Delete this visit? If the client was told about it, let them know yourself: no email goes out.", ro: "Ștergi vizita? Dacă ai anunțat clientul despre ea, spune-i tu: nu pleacă niciun e-mail.", ru: "Удалить визит? Если клиенту о нём сообщили, предупредите его сами: письмо не отправляется.", uk: "Видалити візит? Якщо клієнту про нього повідомили, попередьте його самі: лист не надсилається." },
  e_delete: { en: "Not deleted. Try again.", ro: "Nu s-a șters. Încearcă din nou.", ru: "Не удалено. Попробуйте снова.", uk: "Не видалено. Спробуйте ще раз." },
  e_move: { en: "Not moved. Try again.", ro: "Nu s-a mutat. Încearcă din nou.", ru: "Не перемещено. Попробуйте снова.", uk: "Не переміщено. Спробуйте ще раз." },
  record_n: { en: "On site: {d} of {t}", ro: "Pe șantier: {d} din {t}", ru: "На объекте: {d} из {t}", uk: "На об’єкті: {d} з {t}" },
  signed_by_client: { en: "Handed over", ro: "Predat", ru: "Сдан", uk: "Здано" },

  // ---- the week
  week_of: { en: "Week of {d}", ro: "Săptămâna din {d}", ru: "Неделя с {d}", uk: "Тиждень з {d}" },
  prev_week: { en: "Previous week", ro: "Săptămâna trecută", ru: "Прошлая неделя", uk: "Минулий тиждень" },
  next_week: { en: "Next week", ro: "Săptămâna viitoare", ru: "Следующая неделя", uk: "Наступний тиждень" },
  this_week: { en: "This week", ro: "Săptămâna aceasta", ru: "Эта неделя", uk: "Цей тиждень" },
  add_visit: { en: "Plan a visit", ro: "Planifică o vizită", ru: "Запланировать визит", uk: "Запланувати візит" },
  no_crew: { en: "No crew", ro: "Fără echipă", ru: "Без бригады", uk: "Без бригади" },
  crews_h: { en: "Crews", ro: "Echipe", ru: "Бригады", uk: "Бригади" },
  crews_empty: { en: "No crew yet. Add one to plan visits.", ro: "Nicio echipă încă. Adaugă una ca să planifici vizite.", ru: "Бригад пока нет. Добавьте одну, чтобы планировать визиты.", uk: "Бригад ще немає. Додайте одну, щоб планувати візити." },
  crew_add: { en: "Add a crew", ro: "Adaugă o echipă", ru: "Добавить бригаду", uk: "Додати бригаду" },
  crew_name: { en: "Crew name", ro: "Numele echipei", ru: "Название бригады", uk: "Назва бригади" },
  crew_members: { en: "People", ro: "Oameni", ru: "Люди", uk: "Люди" },
  crew_color: { en: "Colour", ro: "Culoare", ru: "Цвет", uk: "Колір" },
  crew_off: { en: "Not used any more", ro: "Nu mai lucrează", ru: "Больше не работает", uk: "Більше не працює" },
  edit: { en: "Edit", ro: "Modifică", ru: "Изменить", uk: "Змінити" },
  pick: { en: "Choose", ro: "Alege", ru: "Выберите", uk: "Оберіть" },
  save: { en: "Save", ro: "Salvează", ru: "Сохранить", uk: "Зберегти" },
  cancel: { en: "Cancel", ro: "Anulează", ru: "Отмена", uk: "Скасувати" },
  delete: { en: "Delete", ro: "Șterge", ru: "Удалить", uk: "Видалити" },
  saved: { en: "Saved", ro: "Salvat", ru: "Сохранено", uk: "Збережено" },
  e_save: { en: "Not saved. Check the fields and try again.", ro: "Nesalvat. Verifică câmpurile și încearcă din nou.", ru: "Не сохранено. Проверьте поля и попробуйте снова.", uk: "Не збережено. Перевірте поля й спробуйте ще раз." },

  // ---- a visit
  visit_h: { en: "Visit", ro: "Vizită", ru: "Визит", uk: "Візит" },
  v_job: { en: "Job", ro: "Lucrare", ru: "Объект", uk: "Об’єкт" },
  v_crew: { en: "Crew", ro: "Echipă", ru: "Бригада", uk: "Бригада" },
  v_kind: { en: "What for", ro: "Pentru ce", ru: "Для чего", uk: "Для чого" },
  k_survey: { en: "Site survey", ro: "Vizită tehnică", ru: "Технический осмотр", uk: "Технічний огляд" },
  k_install: { en: "Installation", ro: "Montaj", ru: "Монтаж", uk: "Монтаж" },
  k_service: { en: "Service", ro: "Service", ru: "Сервис", uk: "Сервіс" },
  k_maintenance: { en: "Yearly check", ro: "Verificare anuală", ru: "Ежегодная проверка", uk: "Щорічна перевірка" },
  k_other: { en: "Other", ro: "Altceva", ru: "Другое", uk: "Інше" },
  v_day: { en: "Day", ro: "Ziua", ru: "День", uk: "День" },
  v_from: { en: "From", ro: "De la", ru: "С", uk: "З" },
  v_to: { en: "To", ro: "Până la", ru: "До", uk: "До" },
  v_note: { en: "Note for the crew", ro: "Notă pentru echipă", ru: "Заметка для бригады", uk: "Примітка для бригади" },
  v_notify: { en: "Email the client the date and time", ro: "Trimite clientului data și ora pe e-mail", ru: "Отправить клиенту дату и время по e-mail", uk: "Надіслати клієнту дату й час e-mailом" },
  v_no_email: { en: "The quote has no client email, so nobody is told.", ro: "Oferta nu are e-mailul clientului, deci nu se trimite nimic.", ru: "В расчёте нет e-mail клиента, поэтому никто не уведомляется.", uk: "У розрахунку немає e-mail клієнта, тому ніхто не отримує повідомлення." },
  v_told: { en: "Client told on {d}", ro: "Clientul anunțat pe {d}", ru: "Клиент уведомлён {d}", uk: "Клієнта повідомлено {d}" },
  clash: { en: "{crew} already has a visit then: {list}. Save anyway?", ro: "{crew} are deja o vizită atunci: {list}. Salvezi oricum?", ru: "У бригады {crew} уже есть визит в это время: {list}. Сохранить всё равно?", uk: "У бригади {crew} уже є візит у цей час: {list}. Зберегти все одно?" },
  save_anyway: { en: "Save anyway", ro: "Salvează oricum", ru: "Сохранить всё равно", uk: "Зберегти все одно" },
  e_not_signed: { en: "A crew is sent to install or service a signed job: mark the quote signed first. A survey visit can be planned before.", ro: "Echipa merge la montaj sau service pentru o lucrare semnată: marchează întâi oferta semnată. O vizită de evaluare se poate planifica înainte.", ru: "Бригада выезжает на монтаж или сервис по подписанному объекту: сначала отметьте предложение подписанным. Осмотр можно запланировать заранее.", uk: "Бригада виїжджає на монтаж чи сервіс для підписаного об’єкта: спершу позначте пропозицію підписаною. Огляд можна запланувати заздалегідь." },
  e_project: { en: "Pick a job.", ro: "Alege o lucrare.", ru: "Выберите объект.", uk: "Оберіть об’єкт." },
  e_crew: { en: "Pick a crew.", ro: "Alege o echipă.", ru: "Выберите бригаду.", uk: "Оберіть бригаду." },
  e_time: { en: "The end comes after the start.", ro: "Sfârșitul vine după început.", ru: "Окончание должно быть позже начала.", uk: "Кінець має бути пізніше за початок." },

  // ---- the client's email about a visit (formal)
  ve_kicker: { en: "Your solar system", ro: "Sistemul dumneavoastră solar", ru: "Ваша солнечная система", uk: "Ваша сонячна система" },
  ve_new: { en: "{company} will visit you on {d}", ro: "{company} vine la dumneavoastră pe {d}", ru: "{company} приедет к вам {d}", uk: "{company} приїде до вас {d}" },
  ve_moved: { en: "New date for {company}'s visit: {d}", ro: "Dată nouă pentru vizita {company}: {d}", ru: "Новая дата визита {company}: {d}", uk: "Нова дата візиту {company}: {d}" },
  ve_lead_survey: { en: "The crew will look at the roof, the electrical panel and the meter, to prepare the exact installation.", ro: "Echipa va vedea acoperișul, tabloul electric și contorul, ca să pregătească montajul exact.", ru: "Бригада осмотрит крышу, электрощит и счётчик, чтобы точно подготовить монтаж.", uk: "Бригада огляне дах, електрощит і лічильник, щоб точно підготувати монтаж." },
  ve_lead_install: { en: "The crew will install your system. Please make sure someone can let them in and that the roof and the electrical panel can be reached.", ro: "Echipa vă montează sistemul. Vă rugăm să fie cineva acasă și să se poată ajunge la acoperiș și la tabloul electric.", ru: "Бригада установит вашу систему. Пожалуйста, обеспечьте доступ на объект, к крыше и электрощиту.", uk: "Бригада встановить вашу систему. Будь ласка, забезпечте доступ на об’єкт, до даху й електрощита." },
  ve_lead_service: { en: "The crew will check your system.", ro: "Echipa vă verifică sistemul.", ru: "Бригада проверит вашу систему.", uk: "Бригада перевірить вашу систему." },
  ve_lead_maintenance: { en: "The crew will do your system's yearly check: the panels, the fixings, the cables and the inverter. Please make sure the roof and the electrical panel can be reached.", ro: "Echipa face verificarea anuală a sistemului: panourile, prinderile, cablurile și invertorul. Vă rugăm să se poată ajunge la acoperiș și la tabloul electric.", ru: "Бригада проведёт ежегодную проверку системы: панели, крепления, кабели и инвертор. Пожалуйста, обеспечьте доступ к крыше и электрощиту.", uk: "Бригада проведе щорічну перевірку системи: панелі, кріплення, кабелі та інвертор. Будь ласка, забезпечте доступ до даху й електрощита." },
  ve_lead_other: { en: "The crew will come for your solar system.", ro: "Echipa vine pentru sistemul dumneavoastră solar.", ru: "Бригада приедет по вашей солнечной системе.", uk: "Бригада приїде щодо вашої сонячної системи." },
  ve_when: { en: "When", ro: "Când", ru: "Когда", uk: "Коли" },
  ve_crew: { en: "Crew", ro: "Echipa", ru: "Бригада", uk: "Бригада" },
  ve_foot: { en: "To change the date, reply to this email or call {company}.", ro: "Ca să schimbați data, răspundeți la acest e-mail sau sunați la {company}.", ru: "Чтобы изменить дату, ответьте на это письмо или позвоните в {company}.", uk: "Щоб змінити дату, відповідайте на цей лист або зателефонуйте в {company}." },

  // ---- the on-site record on a won quote
  site_h: { en: "On site", ro: "Pe șantier", ru: "На объекте", uk: "На об’єкті" },
  site_p: { en: "Ticks, serial numbers, photos and the client's signature. It works with no signal and sends when the signal is back.", ro: "Bife, numere de serie, poze și semnătura clientului. Merge fără semnal și se trimite când revine semnalul.", ru: "Отметки, серийные номера, фото и подпись клиента. Работает без связи и отправляется, когда связь появится.", uk: "Позначки, серійні номери, фото й підпис клієнта. Працює без зв’язку й надсилається, коли зв’язок з’явиться." },
  f_arrive: { en: "On site, the client met", ro: "Sosit, clientul întâlnit", ru: "На объекте, клиент на месте", uk: "На об’єкті, клієнт на місці" },
  f_mount: { en: "Rails and panels mounted", ro: "Șine și panouri montate", ru: "Рейки и панели смонтированы", uk: "Рейки й панелі змонтовано" },
  f_dc: { en: "DC side wired and checked", ro: "Partea DC cablată și verificată", ru: "Сторона DC подключена и проверена", uk: "Сторону DC підключено й перевірено" },
  f_ac: { en: "AC side and protections connected", ro: "Partea AC și protecțiile conectate", ru: "Сторона AC и защита подключены", uk: "Сторону AC і захист підключено" },
  f_earthing: { en: "Earthing and lightning protection", ro: "Împământare și protecție la trăsnet", ru: "Заземление и молниезащита", uk: "Заземлення й блискавкозахист" },
  f_test: { en: "Tested, inverter producing", ro: "Testat, invertorul produce", ru: "Проверено, инвертор вырабатывает", uk: "Перевірено, інвертор виробляє" },
  f_labels: { en: "Labels and warnings fitted", ro: "Etichete și avertizări puse", ru: "Наклейки и предупреждения установлены", uk: "Наліпки й попередження встановлено" },
  f_cleanup: { en: "Site cleaned, client shown the app", ro: "Șantier curățat, clientului i s-a arătat aplicația", ru: "Объект убран, клиенту показано приложение", uk: "Об’єкт прибрано, клієнту показано застосунок" },
  serials_h: { en: "Serial numbers", ro: "Numere de serie", ru: "Серийные номера", uk: "Серійні номери" },
  serials_p: { en: "One per line, or separated by commas.", ro: "Câte unul pe rând sau separate prin virgulă.", ru: "По одному в строке или через запятую.", uk: "По одному в рядку або через кому." },
  s_panel: { en: "Panels", ro: "Panouri", ru: "Панели", uk: "Панелі" },
  s_inverter: { en: "Inverter", ro: "Invertor", ru: "Инвертор", uk: "Інвертор" },
  s_battery: { en: "Battery", ro: "Baterie", ru: "Батарея", uk: "Батарея" },
  s_meter: { en: "Meter", ro: "Contor", ru: "Счётчик", uk: "Лічильник" },
  s_count: { en: "{n} typed, {q} on the quote", ro: "{n} scrise, {q} în ofertă", ru: "Введено {n}, в расчёте {q}", uk: "Введено {n}, у розрахунку {q}" },
  photos_h: { en: "Photos", ro: "Poze", ru: "Фото", uk: "Фото" },
  p_roof: { en: "Roof before", ro: "Acoperișul înainte", ru: "Крыша до", uk: "Дах до" },
  p_array: { en: "Panels fitted", ro: "Panourile montate", ru: "Панели установлены", uk: "Панелі встановлено" },
  p_inverter: { en: "Inverter", ro: "Invertor", ru: "Инвертор", uk: "Інвертор" },
  p_board: { en: "Electrical panel", ro: "Tabloul electric", ru: "Электрощит", uk: "Електрощит" },
  p_meter: { en: "Meter", ro: "Contor", ru: "Счётчик", uk: "Лічильник" },
  p_labels: { en: "Labels", ro: "Etichete", ru: "Наклейки", uk: "Наліпки" },
  p_add: { en: "Take or add a photo", ro: "Fă sau adaugă o poză", ru: "Сделать или добавить фото", uk: "Зробити або додати фото" },
  p_waiting: { en: "{n} photo(s) wait for the signal", ro: "{n} poze așteaptă semnalul", ru: "Фото ждут связи: {n}", uk: "Фото чекають на зв’язок: {n}" },
  p_failed: { en: "A photo could not be sent. It stays on this phone and is tried again.", ro: "O poză nu s-a putut trimite. Rămâne pe telefon și se reîncearcă.", ru: "Фото не удалось отправить. Оно остаётся на телефоне, попытка повторится.", uk: "Фото не вдалося надіслати. Воно лишається на телефоні, спроба повториться." },
  sign_h: { en: "Client's signature at handover", ro: "Semnătura clientului la predare", ru: "Подпись клиента при сдаче", uk: "Підпис клієнта при здачі" },
  sign_name: { en: "Client's name", ro: "Numele clientului", ru: "Имя клиента", uk: "Ім’я клієнта" },
  sign_here: { en: "The client signs here", ro: "Clientul semnează aici", ru: "Клиент подписывает здесь", uk: "Клієнт підписує тут" },
  sign_clear: { en: "Clear", ro: "Șterge", ru: "Очистить", uk: "Очистити" },
  signed_on: { en: "Signed by {n} on {d}", ro: "Semnat de {n} pe {d}", ru: "Подписано: {n}, {d}", uk: "Підписано: {n}, {d}" },
  site_save: { en: "Save", ro: "Salvează", ru: "Сохранить", uk: "Зберегти" },
  site_saving: { en: "Saving...", ro: "Se salvează...", ru: "Сохраняем...", uk: "Зберігаємо..." },
  site_offline: { en: "No signal: kept on this phone, sent when the signal is back.", ro: "Fără semnal: păstrat pe telefon, se trimite când revine semnalul.", ru: "Нет связи: сохранено на телефоне, отправится, когда связь появится.", uk: "Немає зв’язку: збережено на телефоні, надішлеться, коли зв’язок з’явиться." },
  site_merged: { en: "Saved together with a teammate's changes. Where you both changed the same thing, the later change was kept: {list}.", ro: "Salvat împreună cu modificările unui coleg. Unde ați schimbat amândoi același lucru, a rămas modificarea mai nouă: {list}.", ru: "Сохранено вместе с изменениями коллеги. Где вы оба изменили одно и то же, оставлено более позднее: {list}.", uk: "Збережено разом зі змінами колеги. Де ви обоє змінили те саме, лишилася пізніша зміна: {list}." },
  handover_pdf: { en: "Handover document (PDF)", ro: "Actul de predare (PDF)", ru: "Акт сдачи (PDF)", uk: "Акт здачі (PDF)" },
  handover_lang: { en: "In the client's language: {l}", ro: "În limba clientului: {l}", ru: "На языке клиента: {l}", uk: "Мовою клієнта: {l}" },

  // ---- the handover document (to the client, formal)
  ho_title: { en: "Handover of the solar system", ro: "Proces-verbal de predare a sistemului fotovoltaic", ru: "Акт сдачи солнечной системы", uk: "Акт здачі сонячної системи" },
  ho_intro: { en: "{company} hands over to {client} the solar system installed at {address}, tested and working.", ro: "{company} predă către {client} sistemul fotovoltaic montat la {address}, testat și în funcțiune.", ru: "{company} передаёт {client} солнечную систему, установленную по адресу {address}, проверенную и работающую.", uk: "{company} передає {client} сонячну систему, встановлену за адресою {address}, перевірену й робочу." },
  ho_system: { en: "The system", ro: "Sistemul", ru: "Система", uk: "Система" },
  ho_power: { en: "Installed power", ro: "Puterea instalată", ru: "Установленная мощность", uk: "Встановлена потужність" },
  ho_equipment: { en: "Equipment", ro: "Echipamente", ru: "Оборудование", uk: "Обладнання" },
  ho_serials: { en: "Serial numbers", ro: "Numere de serie", ru: "Серийные номера", uk: "Серійні номери" },
  ho_checks: { en: "Work done and checked", ro: "Lucrări efectuate și verificate", ru: "Выполненные и проверенные работы", uk: "Виконані й перевірені роботи" },
  ho_photos: { en: "Photos", ro: "Fotografii", ru: "Фотографии", uk: "Фотографії" },
  ho_service_h: { en: "Something not right with the system?", ro: "Ceva nu merge cu sistemul?", ru: "Что-то не так с системой?", uk: "Щось не так із системою?" },
  ho_service_p: { en: "Scan the code or open the address below to tell {company}; they get it at once.", ro: "Scanați codul sau deschideți adresa de mai jos ca să anunțați {company}; primesc cererea imediat.", ru: "Отсканируйте код или откройте адрес ниже, чтобы сообщить {company}; они получат это сразу.", uk: "Відскануйте код або відкрийте адресу нижче, щоб повідомити {company}; вони отримають це одразу." },
  ho_warranty: { en: "Installation warranty: {n} years from today. The equipment carries its makers' warranties.", ro: "Garanția montajului: {n} ani de astăzi. Echipamentele au garanțiile producătorilor.", ru: "Гарантия на монтаж: {n} лет с сегодняшнего дня. На оборудование действуют гарантии производителей.", uk: "Гарантія на монтаж: {n} років від сьогодні. На обладнання діють гарантії виробників." },
  ho_signed: { en: "Received by the client", ro: "Primit de client", ru: "Принято клиентом", uk: "Прийнято клієнтом" },
  ho_installer: { en: "Handed over by", ro: "Predat de", ru: "Сдал", uk: "Здав" },
  ho_date: { en: "Date", ro: "Data", ru: "Дата", uk: "Дата" },
  ho_unsigned: { en: "Not signed yet", ro: "Nesemnat încă", ru: "Ещё не подписано", uk: "Ще не підписано" },
};

export const JT = T;

export function jt(key, lang = "ro", vars = null) {
  const e = T[key];
  let s = e ? (e[lang] ?? e.ro) : key;
  if (vars && s.includes("#")) return fillWords(s, vars, lang);
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v ?? ""));
  return s;
}
