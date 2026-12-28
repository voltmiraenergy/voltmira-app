// lib/opsText.js — the words of the Studio features added on 2026-12-22: the call-back date on a lead, the
// new-lead alert (email and Telegram), stock that follows the job, and Facebook and Instagram lead forms.
// Installer-facing, so Romanian says "tu"; the client's own page keeps its formal words in app/p/[code]/text.js.
// lib/opsText.test.js holds every key to four languages, the same placeholders, and no dash, middle dot or
// check mark. ot(key, lang, { x }) fills {x}. Plain module: used on the server and in the browser.

const T = {
  // ---- the call-back date on a lead
  cb_label: { en: "Call back", ro: "Sună înapoi", ru: "Перезвонить", uk: "Передзвонити" },
  cb_field: { en: "Call back on", ro: "Sună înapoi pe", ru: "Перезвонить", uk: "Передзвонити" },
  cb_clear: { en: "Remove the date", ro: "Șterge data", ru: "Убрать дату", uk: "Прибрати дату" },
  cb_today: { en: "today", ro: "azi", ru: "сегодня", uk: "сьогодні" },
  cb_tomorrow: { en: "tomorrow", ro: "mâine", ru: "завтра", uk: "завтра" },
  cb_late: { en: "{date}, overdue", ro: "{date}, întârziat", ru: "{date}, просрочено", uk: "{date}, прострочено" },
  cb_set_tomorrow: { en: "Call back tomorrow", ro: "Sună înapoi mâine", ru: "Перезвонить завтра", uk: "Передзвонити завтра" },
  cb_done: { en: "Mark called", ro: "Marchează sunat", ru: "Отметить звонок", uk: "Позначити дзвінок" },
  cb_move: { en: "Move to tomorrow", ro: "Mută pe mâine", ru: "Перенести на завтра", uk: "Перенести на завтра" },
  cb_needs_db: { en: "Saved, except the call-back date: that part is not switched on yet.", ro: "Salvat, mai puțin data de revenire: partea aceea nu e pornită încă.", ru: "Сохранено, кроме даты звонка: эта часть ещё не включена.", uk: "Збережено, крім дати дзвінка: цю частину ще не ввімкнено." },
  kind_callback: { en: "Call back", ro: "Sună înapoi", ru: "Перезвонить", uk: "Передзвонити" },
  mv_callback: { en: "You said you would call back **today**.", ro: "Ai spus că suni înapoi **azi**.", ru: "Вы обещали перезвонить **сегодня**.", uk: "Ви обіцяли передзвонити **сьогодні**." },
  mv_callback_late: { en: "You said you would call back on **{date}**.", ro: "Ai spus că suni înapoi pe **{date}**.", ru: "Вы обещали перезвонить **{date}**.", uk: "Ви обіцяли передзвонити **{date}**." },

  // ---- the new-lead alert: the switch in Settings, Notifications
  al_toggle: { en: "Email me the moment a new lead arrives", ro: "Trimite-mi email imediat ce vine un contact nou", ru: "Письмо мне сразу, как приходит новая заявка", uk: "Лист мені одразу, щойно надходить нова заявка" },
  al_note: { en: "Every new lead, from any channel, with the name, the phone and what they asked, so you can call while they are still choosing.", ro: "Fiecare contact nou, din orice canal, cu numele, telefonul și ce a cerut, ca să suni cât încă alege.", ru: "Каждая новая заявка, из любого канала, с именем, телефоном и тем, что спросили, чтобы вы позвонили, пока клиент ещё выбирает.", uk: "Кожна нова заявка, з будь-якого каналу, з ім’ям, телефоном і тим, що запитали, щоб ви зателефонували, поки клієнт ще обирає." },
  al_needs_db: { en: "Not switched on yet. Until then the new-lead email follows the call-request switch below.", ro: "Nu e pornit încă. Până atunci, emailul pentru contacte noi urmează comutatorul pentru cererile de apel de mai jos.", ru: "Ещё не включено. До тех пор письмо о новых заявках следует переключателю запросов звонка ниже.", uk: "Ще не ввімкнено. Доти лист про нові заявки слідує перемикачу запитів дзвінка нижче." },

  // ---- the new-lead email to the owner
  ml_subject: { en: "New lead: {client}", ro: "Contact nou: {client}", ru: "Новая заявка: {client}", uk: "Нова заявка: {client}" },
  ml_kicker: { en: "New lead", ro: "Contact nou", ru: "Новая заявка", uk: "Нова заявка" },
  ml_heading: { en: "A new lead from {client}", ro: "Un contact nou de la {client}", ru: "Новая заявка от {client}", uk: "Нова заявка від {client}" },
  ml_lead: { en: "The contact details are below. The lead is already in Leads, with everything they sent.", ro: "Datele de contact sunt mai jos. Contactul e deja în Contacte, cu tot ce a trimis.", ru: "Контакты ниже. Заявка уже в разделе «Заявки», со всем, что прислал клиент.", uk: "Контакти нижче. Заявка вже в розділі «Заявки», з усім, що надіслав клієнт." },
  ml_cta: { en: "Open Leads", ro: "Deschide Contacte", ru: "Открыть заявки", uk: "Відкрити заявки" },
  ml_phone: { en: "Phone", ro: "Telefon", ru: "Телефон", uk: "Телефон" },
  ml_email: { en: "Email", ro: "E-mail", ru: "E-mail", uk: "E-mail" },
  ml_addr: { en: "Address", ro: "Adresa", ru: "Адрес", uk: "Адреса" },
  ml_bill: { en: "Monthly bill", ro: "Factura lunară", ru: "Счёт в месяц", uk: "Рахунок на місяць" },
  ml_est: { en: "Estimate shown", ro: "Estimarea arătată", ru: "Показанный расчёт", uk: "Показаний розрахунок" },
  ml_via: { en: "Came via", ro: "A venit prin", ru: "Канал", uk: "Канал" },
  ml_msg: { en: "Message", ro: "Mesaj", ru: "Сообщение", uk: "Повідомлення" },
  ml_none: { en: "not given", ro: "nu a lăsat", ru: "не указан", uk: "не вказано" },
  ml_test_name: { en: "Ion Popescu (sample)", ro: "Ion Popescu (exemplu)", ru: "Ион Попеску (пример)", uk: "Іон Попеску (приклад)" },
  // where the lead came from, in the email and the Telegram message
  via_website: { en: "Website form", ro: "Formularul de pe site", ru: "Форма на сайте", uk: "Форма на сайті" },
  via_website_chat: { en: "Website chat", ro: "Chatul de pe site", ru: "Чат на сайте", uk: "Чат на сайті" },
  via_telegram: { en: "Telegram bot", ro: "Botul de Telegram", ru: "Telegram-бот", uk: "Telegram-бот" },
  via_estimate: { en: "Estimate page", ro: "Pagina de estimare", ru: "Страница расчёта", uk: "Сторінка розрахунку" },
  via_referral: { en: "Recommended by a client", ro: "Recomandat de un client", ru: "По рекомендации клиента", uk: "За рекомендацією клієнта" },
  via_facebook: { en: "Facebook lead form", ro: "Formular Facebook", ru: "Лид-форма Facebook", uk: "Лід-форма Facebook" },
  via_instagram: { en: "Instagram lead form", ro: "Formular Instagram", ru: "Лид-форма Instagram", uk: "Лід-форма Instagram" },

  // ---- Telegram: the installer's own phone, through VoltMira's alerts bot
  tg_h: { en: "New leads in Telegram", ro: "Contacte noi pe Telegram", ru: "Новые заявки в Telegram", uk: "Нові заявки в Telegram" },
  tg_p: { en: "Each new lead also comes to your phone as a Telegram message, as soon as it arrives. Everyone on the team connects their own Telegram.", ro: "Fiecare contact nou vine și ca mesaj pe Telegram, imediat ce sosește. Fiecare om din echipă își conectează propriul Telegram.", ru: "Каждая новая заявка приходит и сообщением в Telegram, сразу после поступления. Каждый в команде подключает свой Telegram.", uk: "Кожна нова заявка надходить і повідомленням у Telegram, одразу після надходження. Кожен у команді підключає свій Telegram." },
  tg_connect: { en: "Connect Telegram", ro: "Conectează Telegram", ru: "Подключить Telegram", uk: "Підключити Telegram" },
  tg_wait: { en: "Telegram opened in a new tab. Press Start there, then come back and check.", ro: "Telegram s-a deschis într-o filă nouă. Apasă Start acolo, apoi revino și verifică.", ru: "Telegram открылся в новой вкладке. Нажмите Start там, затем вернитесь и проверьте.", uk: "Telegram відкрився в новій вкладці. Натисніть Start там, потім поверніться й перевірте." },
  tg_check: { en: "Check the connection", ro: "Verifică conexiunea", ru: "Проверить подключение", uk: "Перевірити підключення" },
  tg_not_yet: { en: "Not connected yet. Press Start in Telegram, then check again.", ro: "Încă nu e conectat. Apasă Start în Telegram, apoi verifică din nou.", ru: "Ещё не подключено. Нажмите Start в Telegram и проверьте снова.", uk: "Ще не підключено. Натисніть Start у Telegram і перевірте знову." },
  tg_on: { en: "Connected on {date}.", ro: "Conectat pe {date}.", ru: "Подключено {date}.", uk: "Підключено {date}." },
  tg_test: { en: "Send a test", ro: "Trimite un test", ru: "Отправить тест", uk: "Надіслати тест" },
  tg_test_ok: { en: "Sent. Check Telegram.", ro: "Trimis. Verifică Telegram.", ru: "Отправлено. Проверьте Telegram.", uk: "Надіслано. Перевірте Telegram." },
  tg_off: { en: "Disconnect", ro: "Deconectează", ru: "Отключить", uk: "Відключити" },
  tg_unavailable: { en: "Telegram alerts are not switched on yet.", ro: "Alertele pe Telegram nu sunt pornite încă.", ru: "Уведомления в Telegram ещё не включены.", uk: "Сповіщення в Telegram ще не ввімкнено." },
  tg_needs_db: { en: "Telegram alerts are not switched on yet.", ro: "Alertele pe Telegram nu sunt pornite încă.", ru: "Уведомления в Telegram ещё не включены.", uk: "Сповіщення в Telegram ще не ввімкнено." },
  tg_failed: { en: "Telegram did not answer. Try again in a minute.", ro: "Telegram nu a răspuns. Încearcă din nou peste un minut.", ru: "Telegram не ответил. Попробуйте через минуту.", uk: "Telegram не відповів. Спробуйте за хвилину." },
  tg_needs_https: { en: "Telegram can only reach the live site, not this computer.", ro: "Telegram poate ajunge doar la site-ul public, nu la acest calculator.", ru: "Telegram может достучаться только до рабочего сайта, а не до этого компьютера.", uk: "Telegram може звернутися лише до робочого сайту, а не до цього комп’ютера." },
  // what the bot writes to the installer
  tgm_linked: { en: "Connected. New leads for {company} will come here.", ro: "Conectat. Contactele noi pentru {company} vor veni aici.", ru: "Подключено. Новые заявки для {company} будут приходить сюда.", uk: "Підключено. Нові заявки для {company} надходитимуть сюди." },
  tgm_expired: { en: "This link has expired. In VoltMira Studio open Settings, Notifications and press Connect Telegram again.", ro: "Linkul a expirat. În VoltMira Studio deschide Setări, Notificări și apasă din nou Conectează Telegram.", ru: "Ссылка устарела. В VoltMira Studio откройте Настройки, Уведомления и снова нажмите «Подключить Telegram».", uk: "Посилання застаріло. У VoltMira Studio відкрийте Налаштування, Сповіщення і знову натисніть «Підключити Telegram»." },
  tgm_hello: { en: "This bot sends new leads from VoltMira Studio. To connect it, open Settings, Notifications in VoltMira Studio and press Connect Telegram.", ro: "Acest bot trimite contactele noi din VoltMira Studio. Ca să-l conectezi, deschide Setări, Notificări în VoltMira Studio și apasă Conectează Telegram.", ru: "Этот бот присылает новые заявки из VoltMira Studio. Чтобы подключить его, откройте Настройки, Уведомления в VoltMira Studio и нажмите «Подключить Telegram».", uk: "Цей бот надсилає нові заявки з VoltMira Studio. Щоб підключити його, відкрийте Налаштування, Сповіщення у VoltMira Studio і натисніть «Підключити Telegram»." },
  tgm_new: { en: "New lead: {name}", ro: "Contact nou: {name}", ru: "Новая заявка: {name}", uk: "Нова заявка: {name}" },
  tgm_open: { en: "Open: {url}", ro: "Deschide: {url}", ru: "Открыть: {url}", uk: "Відкрити: {url}" },
  tgm_test: { en: "A test from VoltMira Studio. New leads will come here like this.", ro: "Un test din VoltMira Studio. Contactele noi vor veni aici așa.", ru: "Тест из VoltMira Studio. Новые заявки будут приходить сюда так.", uk: "Тест із VoltMira Studio. Нові заявки надходитимуть сюди так." },

  // ---- stock that follows the job
  kind_stock: { en: "Stock", ro: "Stoc", ru: "Склад", uk: "Склад" },
  mv_stock_low: { en: "Only {n} left that no signed job has taken.", ro: "Libere au mai rămas doar {n}.", ru: "Свободных осталось всего {n} шт.", uk: "Вільних залишилося лише {n} шт." },
  mv_stock_out: { en: "None left for new jobs.", ro: "Nu a mai rămas nimic pentru lucrări noi.", ru: "Для новых объектов ничего не осталось.", uk: "Для нових об’єктів нічого не залишилося." },
  mv_stock_over: { en: "Signed jobs need {n} more than you have.", ro: "Lucrările semnate au nevoie de încă {n} peste ce ai în stoc.", ru: "Подписанным объектам нужно ещё {n} сверх того, что есть.", uk: "Підписаним об’єктам потрібно ще {n} понад наявне." },
  mv_stock_short: { en: "Signed, and short of **{item}**: the job needs {need}, {have} are free.", ro: "Semnată, dar lipsește **{item}**: lucrarea are nevoie de {need}, libere sunt {have}.", ru: "Подписан, но не хватает **{item}**: нужно {need}, свободно {have}.", uk: "Підписано, але бракує **{item}**: потрібно {need}, вільно {have}." },
  st_open_catalog: { en: "Open the catalog", ro: "Deschide catalogul", ru: "Открыть каталог", uk: "Відкрити каталог" },
  st_job_h: { en: "Stock for this job", ro: "Stocul pentru această lucrare", ru: "Склад по этому объекту", uk: "Склад за цим об’єктом" },
  st_job_reserved: { en: "Reserved since signing. It leaves the stock when you tick the installation.", ro: "Rezervat de la semnare. Iese din stoc când bifezi montajul.", ru: "Зарезервировано с подписания. Списывается со склада, когда вы отмечаете монтаж.", uk: "Зарезервовано з підписання. Списується зі складу, коли ви позначаєте монтаж." },
  st_job_out: { en: "Taken from the stock at installation.", ro: "Scos din stoc la montaj.", ru: "Списано со склада при монтаже.", uk: "Списано зі складу під час монтажу." },
  st_job_none: { en: "Nothing was taken from the stock for this job when it was installed.", ro: "La montaj nu s-a scos nimic din stoc pentru această lucrare.", ru: "При монтаже по этому объекту ничего не списано со склада.", uk: "Під час монтажу за цим об’єктом нічого не списано зі складу." },
  st_not_taken: { en: "Not taken from the stock: correct its count in the catalog.", ro: "Nu s-a scos din stoc: corectează-i numărul în catalog.", ru: "Не списано со склада: исправьте количество в каталоге.", uk: "Не списано зі складу: виправте кількість у каталозі." },
  st_qty: { en: "{n} pcs", ro: "{n} buc.", ru: "{n} шт.", uk: "{n} шт." },
  st_short: { en: "Short: {have} of {need} free", ro: "Lipsesc: libere {have} din {need}", ru: "Не хватает: свободно {have} из {need}", uk: "Бракує: вільно {have} з {need}" },
  st_taken_part: { en: "{qty} of {need} taken, the stock had no more", ro: "Scoase {qty} din {need}, mai mult nu era în stoc", ru: "Списано {qty} из {need}, больше на складе не было", uk: "Списано {qty} з {need}, більше на складі не було" },
  st_needs_db: { en: "Taking stock at installation is not switched on yet: the catalog counts reservations only.", ro: "Scoaterea din stoc la montaj nu e pornită încă: catalogul numără doar rezervările.", ru: "Списание со склада при монтаже ещё не включено: каталог учитывает только резервы.", uk: "Списання зі складу під час монтажу ще не ввімкнено: каталог враховує лише резерви." },

  // ---- Facebook and Instagram lead forms
  meta_h: { en: "Facebook and Instagram lead forms", ro: "Formulare de contact Facebook și Instagram", ru: "Лид-формы Facebook и Instagram", uk: "Лід-форми Facebook та Instagram" },
  meta_p: { en: "Leads from your Facebook and Instagram lead ads come straight into Leads, with the channel already set. No copying by hand.", ro: "Contactele din reclamele tale cu formular de pe Facebook și Instagram vin direct în Contacte, cu canalul deja setat. Fără copiat de mână.", ru: "Заявки из ваших лид-форм в Facebook и Instagram сразу попадают в «Заявки», канал уже указан. Без ручного копирования.", uk: "Заявки з ваших лід-форм у Facebook та Instagram одразу потрапляють у «Заявки», канал уже вказано. Без ручного копіювання." },
  meta_connect: { en: "Connect a Facebook page", ro: "Conectează o pagină de Facebook", ru: "Подключить страницу Facebook", uk: "Підключити сторінку Facebook" },
  meta_pick: { en: "Choose the page whose lead forms come into VoltMira", ro: "Alege pagina ale cărei formulare vin în VoltMira", ru: "Выберите страницу, чьи лид-формы будут приходить в VoltMira", uk: "Оберіть сторінку, чиї лід-форми надходитимуть у VoltMira" },
  meta_use: { en: "Connect this page", ro: "Conectează pagina", ru: "Подключить страницу", uk: "Підключити сторінку" },
  meta_on: { en: "Connected on {date}", ro: "Conectată pe {date}", ru: "Подключена {date}", uk: "Підключено {date}" },
  meta_off: { en: "Disconnect", ro: "Deconectează", ru: "Отключить", uk: "Відключити" },
  meta_ig: { en: "Instagram lead forms arrive through the Facebook page your Instagram account is linked to.", ro: "Formularele de pe Instagram vin prin pagina de Facebook de care e legat contul tău de Instagram.", ru: "Лид-формы Instagram приходят через страницу Facebook, к которой привязан ваш аккаунт Instagram.", uk: "Лід-форми Instagram надходять через сторінку Facebook, до якої прив’язано ваш акаунт Instagram." },
  meta_no_pages: { en: "This Facebook account manages no pages. Lead forms belong to a page.", ro: "Acest cont de Facebook nu administrează nicio pagină. Formularele aparțin unei pagini.", ru: "Этот аккаунт Facebook не управляет ни одной страницей. Лид-формы принадлежат странице.", uk: "Цей обліковий запис Facebook не керує жодною сторінкою. Лід-форми належать сторінці." },
  meta_unavailable: { en: "Not switched on yet.", ro: "Nu sunt pornite încă.", ru: "Ещё не включено.", uk: "Ще не ввімкнено." },
  meta_needs_db: { en: "Not switched on yet.", ro: "Nu e pornit încă.", ru: "Ещё не включено.", uk: "Ще не ввімкнено." },
  meta_failed: { en: "Facebook did not finish the connection. Try again.", ro: "Facebook nu a terminat conectarea. Încearcă din nou.", ru: "Facebook не завершил подключение. Попробуйте ещё раз.", uk: "Facebook не завершив підключення. Спробуйте ще раз." },
  meta_denied: { en: "The connection was cancelled on Facebook.", ro: "Conectarea a fost anulată pe Facebook.", ru: "Подключение отменено в Facebook.", uk: "Підключення скасовано у Facebook." },
  meta_manage: { en: "Only the owner or a manager of the workspace can connect pages.", ro: "Doar proprietarul sau un manager al contului poate conecta pagini.", ru: "Подключать страницы может только владелец или менеджер.", uk: "Підключати сторінки може лише власник або менеджер." },
  meta_done: { en: "Page connected. New leads from its forms will come into Leads.", ro: "Pagina e conectată. Contactele noi din formularele ei vor veni în Contacte.", ru: "Страница подключена. Новые заявки из её форм будут приходить в «Заявки».", uk: "Сторінку підключено. Нові заявки з її форм надходитимуть у «Заявки»." },
  meta_taken: { en: "This page is already connected to another VoltMira workspace. Its leads go to one place only.", ro: "Pagina e deja conectată la alt cont VoltMira. Contactele ei merg într-un singur loc.", ru: "Эта страница уже подключена к другому аккаунту VoltMira. Её заявки идут только в одно место.", uk: "Ця сторінка вже підключена до іншого облікового запису VoltMira. Її заявки йдуть лише в одне місце." },
  meta_broken: { en: "Facebook no longer gives access to this page's leads. Connect it again: the leads that arrived meanwhile come in then.", ro: "Facebook nu mai dă acces la contactele acestei pagini. Conecteaz-o din nou: contactele venite între timp intră atunci.", ru: "Facebook больше не даёт доступ к заявкам этой страницы. Подключите её снова: заявки, пришедшие за это время, появятся тогда.", uk: "Facebook більше не дає доступу до заявок цієї сторінки. Підключіть її знову: заявки, що надійшли за цей час, з’являться тоді." },
  meta_last: { en: "Last lead: {date}", ro: "Ultimul contact: {date}", ru: "Последняя заявка: {date}", uk: "Остання заявка: {date}" },
  meta_none_yet: { en: "No lead from it yet", ro: "Încă niciun contact de pe ea", ru: "Заявок с неё пока нет", uk: "Заявок із неї поки немає" },
  meta_again: { en: "Connect again", ro: "Conectează din nou", ru: "Подключить снова", uk: "Підключити знову" },
  meta_another: { en: "Connect another page", ro: "Conectează altă pagină", ru: "Подключить другую страницу", uk: "Підключити іншу сторінку" },
  meta_is_on: { en: "Connected", ro: "Conectată", ru: "Подключена", uk: "Підключено" },
  meta_close: { en: "Done", ro: "Gata", ru: "Готово", uk: "Готово" },
  meta_see: { en: "Open in Settings", ro: "Deschide în Setări", ru: "Открыть в настройках", uk: "Відкрити в налаштуваннях" },
  kind_meta: { en: "Lead forms", ro: "Formulare", ru: "Лид-формы", uk: "Лід-форми" },
  mv_meta_broken: { en: "Facebook no longer gives access to this page's leads. Connect it again so the new ones come in.", ro: "Facebook nu mai dă acces la contactele acestei pagini. Conecteaz-o din nou ca să intre cele noi.", ru: "Facebook больше не даёт доступ к заявкам этой страницы. Подключите её снова, чтобы новые заявки приходили.", uk: "Facebook більше не дає доступу до заявок цієї сторінки. Підключіть її знову, щоб нові заявки надходили." },
  meta_expired: { en: "The list of pages has expired. Connect again.", ro: "Lista de pagini a expirat. Conectează din nou.", ru: "Список страниц устарел. Подключите снова.", uk: "Список сторінок застарів. Підключіть знову." },

  // ---- documents on the client's own page (lib/clientPapers.js): the contract and the handover act from Documents
  cd_h: { en: "On the client's page", ro: "Pe pagina clientului", ru: "На странице клиента", uk: "На сторінці клієнта" },
  cd_share: { en: "Put on the client's page", ro: "Pune pe pagina clientului", ru: "Показать клиенту", uk: "Показати клієнту" },
  cd_update: { en: "Update the client's copy", ro: "Actualizează copia clientului", ru: "Обновить копию клиента", uk: "Оновити копію клієнта" },
  cd_remove: { en: "Take it off", ro: "Scoate-l de pe pagină", ru: "Убрать со страницы", uk: "Прибрати зі сторінки" },
  cd_off: { en: "The client sees it on their offer page, next to the signed offer, once they have accepted the offer online.", ro: "Clientul îl vede pe pagina ofertei, lângă oferta semnată, după ce a acceptat oferta online.", ru: "Клиент увидит его на странице предложения, рядом с подписанным предложением, после того как примет предложение онлайн.", uk: "Клієнт побачить його на сторінці пропозиції, поруч із підписаною пропозицією, після того як прийме пропозицію онлайн." },
  cd_on: { en: "On the client's page since {date}. The text above is the one they see.", ro: "Pe pagina clientului din {date}. Textul de mai sus e cel pe care îl vede.", ru: "На странице клиента с {date}. Текст выше и есть тот, что он видит.", uk: "На сторінці клієнта з {date}. Текст вище і є тим, що він бачить." },
  cd_on_changed: { en: "On the client's page since {date}. Your changes above are not on it yet: update the client's copy to put them there.", ro: "Pe pagina clientului din {date}. Modificările de mai sus nu sunt încă acolo: actualizează copia clientului ca să ajungă la el.", ru: "На странице клиента с {date}. Ваших правок выше там ещё нет: обновите копию клиента, чтобы они появились.", uk: "На сторінці клієнта з {date}. Ваших правок вище там ще немає: оновіть копію клієнта, щоб вони з'явилися." },
  cd_template: { en: "Start again from the template", ro: "Pornește din nou de la șablon", ru: "Начать заново с шаблона", uk: "Почати знову з шаблону" },
  cd_saved: { en: "Saved. The client sees this text now.", ro: "Salvat. Clientul vede acum acest text.", ru: "Сохранено. Клиент теперь видит этот текст.", uk: "Збережено. Клієнт тепер бачить цей текст." },
  cd_removed: { en: "Taken off the client's page.", ro: "Scos de pe pagina clientului.", ru: "Убрано со страницы клиента.", uk: "Прибрано зі сторінки клієнта." },
  cd_saving: { en: "Saving", ro: "Se salvează", ru: "Сохраняем", uk: "Зберігаємо" },
  cd_needs_db: { en: "Putting documents on the client's page is not switched on yet.", ro: "Documentele pe pagina clientului nu sunt pornite încă.", ru: "Документы на странице клиента ещё не включены.", uk: "Документи на сторінці клієнта ще не ввімкнено." },
  cd_err_empty: { en: "The text is too short to put on the client's page.", ro: "Textul e prea scurt ca să-l pui pe pagina clientului.", ru: "Текст слишком короткий, чтобы показать его клиенту.", uk: "Текст надто короткий, щоб показати його клієнту." },
  cd_err_long: { en: "The text is too long: at most {n} characters.", ro: "Textul e prea lung: cel mult {n} caractere.", ru: "Текст слишком длинный: не больше {n} знаков.", uk: "Текст задовгий: не більше {n} знаків." },
  cd_err: { en: "Could not save. Try again in a minute.", ro: "Nu s-a putut salva. Încearcă din nou peste un minut.", ru: "Не удалось сохранить. Попробуйте через минуту.", uk: "Не вдалося зберегти. Спробуйте за хвилину." },
};

export const OT = T;

/** The text of `key` in `lang` (English when a language is missing), with {placeholders} filled. */
export function ot(key, lang = "en", vars = null) {
  const e = T[key];
  let s = e ? (e[lang] ?? e.en) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v ?? ""));
  return s;
}
