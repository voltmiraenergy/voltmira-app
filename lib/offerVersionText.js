// lib/offerVersionText.js: the installer's words for previewing an offer before sending it, its versions, the
// introduction, and what the client did with it (downloaded the PDF, declined). Installer copy says "tu" in Romanian.
// lib/offerVersionText.test.js holds it to four languages, the same placeholders, and none of the banned marks.
// ovt(key, lang, { n: 2 }) fills {n}.

const T = {
  // ---- the editor
  btn_preview: { en: "Preview", ro: "Previzualizează", ru: "Предпросмотр", uk: "Попередній перегляд" },
  btn_preview_t: { en: "See the offer and its PDF as the client would receive them, before sending", ro: "Vezi oferta și PDF-ul așa cum le-ar primi clientul, înainte să le trimiți", ru: "Посмотрите предложение и PDF так, как их получит клиент, до отправки", uk: "Перегляньте пропозицію та PDF так, як їх отримає клієнт, до надсилання" },
  preparing: { en: "Preparing the preview...", ro: "Se pregătește previzualizarea...", ru: "Готовим предпросмотр...", uk: "Готуємо попередній перегляд..." },
  preparing_note: { en: "The offer and its PDF, exactly as your client would receive them.", ro: "Oferta și PDF-ul, exact cum le-ar primi clientul.", ru: "Предложение и его PDF, точно как их получит клиент.", uk: "Пропозиція та її PDF, точно як їх отримає клієнт." },

  // ---- the preview bar
  prev_h: { en: "Preview", ro: "Previzualizare", ru: "Предпросмотр", uk: "Попередній перегляд" },
  prev_draft: { en: "Draft: the offer as the client receives it if you send it now (version {n}).", ro: "Ciornă: oferta așa cum o primește clientul dacă o trimiți acum (versiunea {n}).", ru: "Черновик: предложение в том виде, в каком клиент получит его, если отправить сейчас (версия {n}).", uk: "Чернетка: пропозиція в тому вигляді, в якому клієнт отримає її, якщо надіслати зараз (версія {n})." },
  prev_draft_new: { en: "Draft: the offer as the client receives it when you send it.", ro: "Ciornă: oferta așa cum o primește clientul când o trimiți.", ru: "Черновик: предложение в том виде, в каком клиент получит его после отправки.", uk: "Чернетка: пропозиція в тому вигляді, в якому клієнт отримає її після надсилання." },
  prev_version: { en: "Version {n}, issued on {d}, as the client was shown it.", ro: "Versiunea {n}, emisă pe {d}, așa cum a văzut-o clientul.", ru: "Версия {n} от {d}, в том виде, в каком её видел клиент.", uk: "Версія {n} від {d}, у тому вигляді, в якому її бачив клієнт." },
  prev_current: { en: "This is the version the client sees now.", ro: "Aceasta e versiunea pe care o vede clientul acum.", ru: "Эту версию клиент видит сейчас.", uk: "Цю версію клієнт бачить зараз." },
  prev_old: { en: "A newer version has replaced it.", ro: "A fost înlocuită de o versiune mai nouă.", ru: "Её заменила более новая версия.", uk: "Її замінила новіша версія." },
  prev_signed: { en: "The client accepted and signed this version.", ro: "Clientul a acceptat și a semnat această versiune.", ru: "Клиент принял и подписал эту версию.", uk: "Клієнт прийняв і підписав цю версію." },
  prev_nothing: { en: "Nothing in a preview reaches the client. You send or update the offer from the quote.", ro: "Nimic din previzualizare nu ajunge la client. Trimiți sau actualizezi oferta din ofertă.", ru: "Ничто из предпросмотра не доходит до клиента. Отправить или обновить предложение можно из расчёта.", uk: "Ніщо з попереднього перегляду не доходить до клієнта. Надіслати або оновити пропозицію можна з розрахунку." },
  prev_web: { en: "Web page", ro: "Pagina web", ru: "Веб-страница", uk: "Вебсторінка" },
  prev_pdf: { en: "Open the PDF", ro: "Deschide PDF-ul", ru: "Открыть PDF", uk: "Відкрити PDF" },
  prev_pdf_t: { en: "A draft PDF says DRAFT across each page", ro: "PDF-ul ciornă are scris CIORNĂ pe fiecare pagină", ru: "На каждой странице черновика PDF написано ЧЕРНОВИК", uk: "На кожній сторінці чернетки PDF написано ЧЕРНЕТКА" },
  prev_back: { en: "Back to the quote", ro: "Înapoi la ofertă", ru: "Назад к расчёту", uk: "Назад до розрахунку" },
  prev_versions: { en: "Versions", ro: "Versiuni", ru: "Версии", uk: "Версії" },
  prev_draft_l: { en: "Draft", ro: "Ciornă", ru: "Черновик", uk: "Чернетка" },
  v_n: { en: "Version {n}", ro: "Versiunea {n}", ru: "Версия {n}", uk: "Версія {n}" },
  ref_new: { en: "not sent yet", ro: "netrimisă încă", ru: "ещё не отправлено", uk: "ще не надіслано" },
  note_sign: { en: "Here the client accepts and signs the offer. Nothing is signed or sent from a preview.", ro: "Aici clientul acceptă și semnează oferta. Din previzualizare nu se semnează și nu se trimite nimic.", ru: "Здесь клиент принимает и подписывает предложение. Из предпросмотра ничего не подписывается и не отправляется.", uk: "Тут клієнт приймає та підписує пропозицію. З попереднього перегляду нічого не підписується і не надсилається." },
  watermark: { en: "DRAFT", ro: "CIORNĂ", ru: "ЧЕРНОВИК", uk: "ЧЕРНЕТКА" },
  err_needs_db: { en: "Earlier versions are not kept yet.", ro: "Versiunile anterioare nu se păstrează încă.", ru: "Прежние версии пока не сохраняются.", uk: "Попередні версії поки не зберігаються." },
  err_load: { en: "The preview could not load. Try again in a minute.", ro: "Previzualizarea nu s-a putut încărca. Încearcă din nou peste un minut.", ru: "Не удалось загрузить предпросмотр. Попробуйте через минуту.", uk: "Не вдалося завантажити попередній перегляд. Спробуйте за хвилину." },

  // ---- the introduction
  intro_h: { en: "Your introduction", ro: "Introducerea ta", ru: "Ваше вступление", uk: "Ваш вступ" },
  intro_p: { en: "A few lines from you to the client, in place of the standard sentence. It appears on the first page of the PDF and of the web page. Up to 600 characters.", ro: "Câteva rânduri de la tine pentru client, în locul frazei standard. Apare pe prima pagină a PDF-ului și a paginii web. Maximum 600 de caractere.", ru: "Несколько строк от вас клиенту вместо стандартной фразы. Появляется на первой странице PDF и веб-страницы. До 600 символов.", uk: "Кілька рядків від вас клієнту замість стандартної фрази. З'являється на першій сторінці PDF і вебсторінки. До 600 символів." },
  intro_ph: { en: "For example: Thank you for showing us the roof last week. As agreed, we sized the system for your heat pump.", ro: "De exemplu: Vă mulțumim că ne-ați arătat acoperișul săptămâna trecută. Cum am discutat, am dimensionat sistemul pentru pompa de căldură.", ru: "Например: Спасибо, что показали нам крышу на прошлой неделе. Как договорились, мы подобрали систему с учётом теплового насоса.", uk: "Наприклад: Дякуємо, що показали нам дах минулого тижня. Як домовлялися, ми підібрали систему з урахуванням теплового насоса." },
  intro_left: { en: "{n} characters left", ro: "{n} caractere rămase", ru: "Осталось символов: {n}", uk: "Залишилося символів: {n}" },
  intro_save: { en: "Save the introduction", ro: "Salvează introducerea", ru: "Сохранить вступление", uk: "Зберегти вступ" },
  intro_saving: { en: "Saving...", ro: "Se salvează...", ru: "Сохраняем...", uk: "Зберігаємо..." },
  intro_saved: { en: "Saved. The client gets it when you send or update the offer.", ro: "Salvat. Clientul îl primește când trimiți sau actualizezi oferta.", ru: "Сохранено. Клиент получит его, когда вы отправите или обновите предложение.", uk: "Збережено. Клієнт отримає його, коли ви надішлете або оновите пропозицію." },
  intro_err: { en: "Could not save, try again.", ro: "Nu s-a putut salva, încearcă din nou.", ru: "Не удалось сохранить, попробуйте снова.", uk: "Не вдалося зберегти, спробуйте знову." },
  intro_needs_db: { en: "The introduction cannot be saved yet: this part is not switched on.", ro: "Introducerea nu poate fi salvată încă: partea aceasta nu e pornită.", ru: "Вступление пока нельзя сохранить: эта часть не включена.", uk: "Вступ поки не можна зберегти: цю частину не ввімкнено." },
  intro_signed: { en: "The offer is signed, so it can no longer be updated.", ro: "Oferta e semnată, deci nu mai poate fi actualizată.", ru: "Предложение подписано, поэтому его больше нельзя обновить.", uk: "Пропозицію підписано, тому її більше не можна оновити." },

  // ---- the history, in the "link to the client" window
  hist_h: { en: "Versions sent", ro: "Versiunile trimise", ru: "Отправленные версии", uk: "Надіслані версії" },
  hist_needs_db: { en: "The version history is not switched on yet: updating the offer replaces the version sent.", ro: "Istoricul versiunilor nu e pornit încă: actualizarea ofertei înlocuiește versiunea trimisă.", ru: "История версий ещё не включена: обновление предложения заменяет отправленную версию.", uk: "Історію версій ще не ввімкнено: оновлення пропозиції замінює надіслану версію." },
  hist_first: { en: "First version sent", ro: "Prima versiune trimisă", ru: "Первая отправленная версия", uk: "Перша надіслана версія" },
  hist_same: { en: "Issued again with the same data (new validity dates)", ro: "Emisă din nou cu aceleași date (termen de valabilitate nou)", ru: "Выпущена повторно с теми же данными (новый срок действия)", uk: "Випущена повторно з тими самими даними (новий строк дії)" },
  hist_current: { en: "What the client sees now", ro: "Ce vede clientul acum", ru: "Что клиент видит сейчас", uk: "Що клієнт бачить зараз" },
  hist_accepted: { en: "Signed by the client", ro: "Semnată de client", ru: "Подписана клиентом", uk: "Підписана клієнтом" },
  hist_view: { en: "View", ro: "Vezi", ru: "Открыть", uk: "Відкрити" },
  hist_changed: { en: "Changed: {list}", ro: "Modificat: {list}", ru: "Изменено: {list}", uk: "Змінено: {list}" },
  ch_kw: { en: "power from {a} to {b} kW", ro: "puterea de la {a} la {b} kW", ru: "мощность с {a} до {b} кВт", uk: "потужність з {a} до {b} кВт" },
  ch_batt: { en: "battery from {a} to {b} kWh", ro: "bateria de la {a} la {b} kWh", ru: "батарея с {a} до {b} кВт·ч", uk: "батарея з {a} до {b} кВт·год" },
  ch_cons: { en: "consumption from {a} to {b} kWh a year", ro: "consumul de la {a} la {b} kWh pe an", ru: "потребление с {a} до {b} кВт·ч в год", uk: "споживання з {a} до {b} кВт·год на рік" },
  ch_total: { en: "the offer's price", ro: "prețul ofertei", ru: "цена предложения", uk: "ціна пропозиції" },
  ch_yield: { en: "the sun data", ro: "datele solare", ru: "солнечные данные", uk: "сонячні дані" },
  ch_price: { en: "the client's electricity price", ro: "prețul energiei al clientului", ru: "цена электроэнергии клиента", uk: "ціна електроенергії клієнта" },
  ch_loan: { en: "the monthly instalment", ro: "rata lunară", ru: "ежемесячный платёж", uk: "щомісячний платіж" },
  ch_gear: { en: "the equipment", ro: "echipamentele", ru: "оборудование", uk: "обладнання" },
  ch_options: { en: "the variants", ro: "variantele", ru: "варианты", uk: "варіанти" },
  ch_terms: { en: "what is included and what is not", ro: "ce include și ce nu", ru: "что включено и что нет", uk: "що включено і що ні" },
  ch_pay: { en: "the payment stages", ro: "etapele de plată", ru: "этапы оплаты", uk: "етапи оплати" },
  ch_intro: { en: "the introduction", ro: "introducerea", ru: "вступление", uk: "вступ" },
  ch_client: { en: "the client's details", ro: "datele clientului", ru: "данные клиента", uk: "дані клієнта" },
  ch_usage: { en: "the monthly consumption or the tariff", ro: "consumul lunar sau tariful", ru: "помесячное потребление или тариф", uk: "помісячне споживання або тариф" },
  ch_settings: { en: "the calculation settings", ro: "setările de calcul", ru: "настройки расчёта", uk: "налаштування розрахунку" },
  ch_fx: { en: "the exchange rate", ro: "cursul valutar", ru: "обменный курс", uk: "обмінний курс" },
  ch_roof: { en: "the roof or its photo", ro: "acoperișul sau fotografia", ru: "крыша или её фото", uk: "дах або його фото" },

  // ---- an offer changed after it was sent (the editor's bar), and what counts as sent
  stale_h: { en: "The client sees the version from {d}, in the link and in the PDF.", ro: "Clientul vede versiunea din {d}, în link și în PDF.", ru: "Клиент видит версию от {d}, по ссылке и в PDF.", uk: "Клієнт бачить версію від {d}, за посиланням і в PDF." },
  stale_p: { en: "Since then you changed: {list}.", ro: "De atunci ai schimbat: {list}.", ru: "С тех пор вы изменили: {list}.", uk: "Відтоді ви змінили: {list}." },
  stale_btn: { en: "Send the new version", ro: "Trimite versiunea nouă", ru: "Отправить новую версию", uk: "Надіслати нову версію" },
  pdf_ask: { en: "Did you give the PDF to the client?", ro: "I-ai trimis PDF-ul clientului?", ru: "Вы отправили PDF клиенту?", uk: "Ви надіслали PDF клієнту?" },
  pdf_ask_p: { en: "Until you say so, the offer stays a draft: its validity and the reminders have not started.", ro: "Până spui că da, oferta rămâne ciornă: valabilitatea și reminderele nu au pornit.", ru: "Пока вы не подтвердите, предложение остаётся черновиком: срок действия и напоминания не начались.", uk: "Доки ви не підтвердите, пропозиція лишається чернеткою: строк дії та нагадування не почалися." },
  pdf_yes: { en: "Yes, mark it sent", ro: "Da, marcheaz-o trimisă", ru: "Да, отметить отправленным", uk: "Так, позначити надісланою" },
  pdf_no: { en: "Not yet", ro: "Nu încă", ru: "Ещё нет", uk: "Ще ні" },
  send_draft: { en: "It is marked sent once you send it or copy the link.", ro: "Se marchează trimisă când o trimiți sau copiezi linkul.", ru: "Предложение отметится отправленным, когда вы его отправите или скопируете ссылку.", uk: "Пропозицію буде позначено надісланою, коли ви надішлете її або скопіюєте посилання." },
  sent_now: { en: "Marked as sent.", ro: "Marcată ca trimisă.", ru: "Отмечено как отправленное.", uk: "Позначено як надіслану." },
  sent_fail: { en: "The offer could not be marked as sent. Try again.", ro: "Oferta nu s-a putut marca trimisă. Încearcă din nou.", ru: "Не удалось отметить предложение отправленным. Попробуйте снова.", uk: "Не вдалося позначити пропозицію надісланою. Спробуйте знову." },
  won_signed: { en: "The client signed this offer: the figures they signed no longer change. What you edit here does not reach them.", ro: "Clientul a semnat oferta: cifrele semnate nu se mai schimbă. Ce modifici aici nu ajunge la client.", ru: "Клиент подписал предложение: подписанные цифры больше не меняются. То, что вы измените здесь, клиент не увидит.", uk: "Клієнт підписав пропозицію: підписані цифри більше не змінюються. Те, що ви зміните тут, клієнт не побачить." },
  won_marked: { en: "This offer is marked signed: its invoices keep the price from the day it was signed, whatever you edit here.", ro: "Oferta e marcată semnată: facturile păstrează prețul din ziua semnării, orice ai modifica aici.", ru: "Предложение отмечено подписанным: счета сохраняют цену на день подписания, что бы вы здесь ни изменили.", uk: "Пропозицію позначено підписаною: рахунки зберігають ціну на день підписання, що б ви тут не змінили." },
  // ---- updating the offer
  upd_saved: { en: "Version {n} sent. The earlier versions are kept.", ro: "Versiunea {n} e trimisă. Versiunile anterioare sunt păstrate.", ru: "Версия {n} отправлена. Прежние версии сохранены.", uk: "Версію {n} надіслано. Попередні версії збережено." },
  upd_needs_db: { en: "Updated to version {n}. The earlier version was not kept.", ro: "Actualizată la versiunea {n}. Versiunea anterioară nu a fost păstrată.", ru: "Обновлено до версии {n}. Прежняя версия не сохранена.", uk: "Оновлено до версії {n}. Попередню версію не збережено." },
  upd_failed: { en: "Updated to version {n}, but the history could not be saved.", ro: "Actualizată la versiunea {n}, dar istoricul nu s-a putut salva.", ru: "Обновлено до версии {n}, но историю сохранить не удалось.", uk: "Оновлено до версії {n}, але історію зберегти не вдалося." },
  upd_btn: { en: "Send as a new version", ro: "Trimite ca versiune nouă", ru: "Отправить как новую версию", uk: "Надіслати як нову версію" },

  // ---- what the client did
  ev_h: { en: "What the client did", ro: "Ce a făcut clientul", ru: "Что сделал клиент", uk: "Що зробив клієнт" },
  ev_pdf: { en: "Downloaded the PDF: {n}", ro: "A descărcat PDF-ul: {n}", ru: "Скачал PDF: {n}", uk: "Завантажив PDF: {n}" },
  ev_pdf_none: { en: "Has not downloaded the PDF", ro: "Nu a descărcat PDF-ul", ru: "PDF не скачивал", uk: "PDF не завантажував" },
  ev_declined: { en: "Declined the offer on {d}", ro: "A refuzat oferta pe {d}", ru: "Отклонил предложение {d}", uk: "Відхилив пропозицію {d}" },
  ev_reason: { en: "Reason: {r}", ro: "Motiv: {r}", ru: "Причина: {r}", uk: "Причина: {r}" },
  dr_price: { en: "the price", ro: "prețul", ru: "цена", uk: "ціна" },
  dr_time: { en: "not the right time", ro: "nu e momentul", ru: "не время", uk: "не час" },
  dr_other_offer: { en: "chose another offer", ro: "a ales altă ofertă", ru: "выбрал другое предложение", uk: "обрав іншу пропозицію" },
  dr_other: { en: "another reason", ro: "alt motiv", ru: "другая причина", uk: "інша причина" },
};

export const OVT = T;

export function ovt(key, lang = "ro", vars = null) {
  const row = T[key];
  if (!row) return key;
  let s = row[lang] || row.ro || row.en;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
  return s;
}
/** One change between two versions (lib/proposalVersions.js versionChanges), in words. @param {(v:number, d:number) => string} nf */
export function changeText(c, lang, nf) {
  return c.k === "kw" || c.k === "batt" || c.k === "cons"
    ? ovt("ch_" + c.k, lang, { a: nf(c.from ?? 0, c.k === "cons" ? 0 : 1), b: nf(c.to ?? 0, c.k === "cons" ? 0 : 1) })
    : ovt("ch_" + c.k, lang);
}

/** "puterea de la 6 la 8 kW, echipamentele": what changed, as one list. */
export const changeList = (changes, lang, nf) => changes.map((c) => changeText(c, lang, nf)).join(", ");
