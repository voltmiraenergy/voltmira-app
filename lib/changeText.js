// lib/changeText.js — the words of the question asked before a change that signs, loses, reopens or deletes an offer or
// issues an invoice, and of what is said after (components/ChangeHost.jsx). Installer-facing, so Romanian says "tu"; the
// message to the client (m_client) is formal. lib/changeText.test.js holds every key to four languages, the same
// placeholders, and no dash, middle dot or check mark. ct(key, lang, { x }) fills {x}.

export const CT = {
  // ---- the question, one offer and several
  won_q: { en: "Mark this offer as signed?", ro: "Marchezi oferta ca semnată?", ru: "Отметить предложение подписанным?", uk: "Позначити пропозицію підписаною?" },
  won_qs: { en: "Mark the chosen offers as signed?", ro: "Marchezi ofertele alese ca semnate?", ru: "Отметить выбранные предложения подписанными?", uk: "Позначити вибрані пропозиції підписаними?" },
  won_yes: { en: "Mark signed", ro: "Marchează semnată", ru: "Отметить подписанным", uk: "Позначити підписаною" },
  won_p: { en: "It moves to Jobs.", ro: "Trece la Lucrări.", ru: "Оно перейдёт в «Объекты».", uk: "Вона перейде до «Об’єктів»." },
  lost_q: { en: "Mark this one as lost?", ro: "O marchezi ca pierdută?", ru: "Отметить как проигранное?", uk: "Позначити як програну?" },
  lost_qs: { en: "Mark the chosen ones as lost?", ro: "Le marchezi pe cele alese ca pierdute?", ru: "Отметить выбранные как проигранные?", uk: "Позначити вибрані як програні?" },
  lost_yes: { en: "Mark lost", ro: "Marchează pierdută", ru: "Отметить проигранным", uk: "Позначити програною" },
  lost_p: { en: "It leaves Jobs. Payments already recorded stay.", ro: "Iese din Lucrări. Plățile deja înregistrate rămân.", ru: "Уйдёт из «Объектов». Уже записанные платежи останутся.", uk: "Зникне з «Об’єктів». Уже записані платежі залишаться." },
  reopen_q: { en: "Reopen this offer?", ro: "Redeschizi oferta?", ru: "Открыть предложение снова?", uk: "Відкрити пропозицію знову?" },
  reopen_qs: { en: "Reopen the chosen offers?", ro: "Redeschizi ofertele alese?", ru: "Открыть выбранные предложения снова?", uk: "Відкрити вибрані пропозиції знову?" },
  reopen_yes: { en: "Reopen", ro: "Redeschide", ru: "Открыть снова", uk: "Відкрити знову" },
  reopen_p: { en: "It goes back among your offers and leaves Jobs.", ro: "Revine între oferte și iese din Lucrări.", ru: "Вернётся к предложениям и уйдёт из «Объектов».", uk: "Повернеться до пропозицій і зникне з «Об’єктів»." },
  delete_q: { en: "Delete this offer for good?", ro: "Ștergi oferta definitiv?", ru: "Удалить предложение навсегда?", uk: "Видалити пропозицію назавжди?" },
  delete_qs: { en: "Delete the chosen offers for good?", ro: "Ștergi definitiv ofertele alese?", ru: "Удалить выбранные предложения навсегда?", uk: "Видалити вибрані пропозиції назавжди?" },
  delete_yes: { en: "Delete for good", ro: "Șterge definitiv", ru: "Удалить навсегда", uk: "Видалити назавжди" },
  delete_p: { en: "The client's link stops working, and the photos, visits and invoices go too. This cannot be undone.", ro: "Linkul clientului nu mai merge, iar pozele, vizitele și facturile se șterg și ele. Nu mai poți reveni.", ru: "Ссылка клиента перестанет работать, фото, визиты и счета тоже удалятся. Вернуть нельзя.", uk: "Посилання клієнта перестане працювати, фото, візити й рахунки теж видаляться. Повернути не можна." },
  delete_skip: { en: "Not deleted, because they have recorded payments: {n}.", ro: "Nu se șterg, pentru că au plăți înregistrate: {n}.", ru: "Не удаляются, так как есть записанные платежи: {n}.", uk: "Не видаляються, бо є записані платежі: {n}." },
  record_q: { en: "This step issues an invoice", ro: "Etapa aceasta emite o factură", ru: "Этот этап выставляет счёт", uk: "Цей етап виставляє рахунок" },
  record_yes: { en: "Record and invoice", ro: "Înregistrează și emite", ru: "Записать и выставить", uk: "Записати й виставити" },
  payment_q: { en: "Did you receive the advance?", ro: "Ai primit avansul?", ru: "Вы получили аванс?", uk: "Ви отримали аванс?" },
  payment_p: { en: "This records a payment of {v} on invoice {no}, dated {d}.", ro: "Se înregistrează plata de {v} pentru factura {no}, cu data de {d}.", ru: "Будет записан платёж {v} по счёту {no}, дата: {d}.", uk: "Буде записано платіж {v} за рахунком {no}, дата: {d}." },
  payment_part: { en: "Only part of it came? Record that amount in Jobs, Payments.", ro: "A venit doar o parte? Înregistreaz-o în Lucrări, la Încasări.", ru: "Пришла только часть? Запишите её в «Объектах», «Поступления».", uk: "Надійшла лише частина? Запишіть її в «Об’єктах», «Надходження»." },
  payment_yes: { en: "Yes, received", ro: "Da, l-am primit", ru: "Да, получен", uk: "Так, отримано" },

  // ---- what it does to the invoices
  offers_n: { en: "Offers: {n}", ro: "Oferte: {n}", ru: "Предложений: {n}", uk: "Пропозицій: {n}" },
  issue: { en: "Invoice {n} of {of} is issued: {v}.", ro: "Se emite factura {n} din {of}: {v}.", ru: "Будет выставлен счёт {n} из {of}: {v}.", uk: "Буде виставлено рахунок {n} з {of}: {v}." },
  issue_all: { en: "Invoices issued: {n}, {v} in total.", ro: "Facturi care se emit: {n}, în total {v}.", ru: "Будет выставлено счетов: {n}, всего {v}.", uk: "Буде виставлено рахунків: {n}, усього {v}." },
  issue_none: { en: "No invoice is issued.", ro: "Nu se emite nicio factură.", ru: "Счёт не выставляется.", uk: "Рахунок не виставляється." },
  no_price: { en: "There is no price yet, so no invoice is issued.", ro: "Încă nu are preț, așa că nu se emite nicio factură.", ru: "Цены ещё нет, поэтому счёт не выставляется.", uk: "Ціни ще немає, тому рахунок не виставляється." },
  cancel: { en: "Invoice {no} is cancelled: {v}.", ro: "Se anulează factura {no}: {v}.", ru: "Будет отменён счёт {no}: {v}.", uk: "Буде скасовано рахунок {no}: {v}." },
  cancel_all: { en: "Invoices cancelled: {n}, {v} in total.", ro: "Facturi care se anulează: {n}, în total {v}.", ru: "Будет отменено счетов: {n}, всего {v}.", uk: "Буде скасовано рахунків: {n}, усього {v}." },
  back: { en: "Go back", ro: "Înapoi", ru: "Назад", uk: "Назад" },
  busy: { en: "Saving", ro: "Se salvează", ru: "Сохраняем", uk: "Зберігаємо" },
  close: { en: "Close", ro: "Închide", ru: "Закрыть", uk: "Закрити" },

  // ---- after: the invoice, and sending it
  done_h: { en: "Invoice {no} is issued", ro: "Factura {no} e emisă", ru: "Счёт {no} выставлен", uk: "Рахунок {no} виставлено" },
  done_hs: { en: "Invoices issued: {n}", ro: "Facturi emise: {n}", ru: "Выставлено счетов: {n}", uk: "Виставлено рахунків: {n}" },
  done_p: { en: "{v}, due {d}", ro: "{v}, scadentă pe {d}", ru: "{v}, срок {d}", uk: "{v}, термін {d}" },
  send_h: { en: "Send the payment link", ro: "Trimite linkul de plată", ru: "Отправить ссылку на оплату", uk: "Надіслати посилання на оплату" },
  copy: { en: "Copy the link", ro: "Copiază linkul", ru: "Скопировать ссылку", uk: "Скопіювати посилання" },
  copied: { en: "Copied", ro: "Copiat", ru: "Скопировано", uk: "Скопійовано" },
  email: { en: "Email", ro: "E-mail", ru: "E-mail", uk: "E-mail" },
  no_email: { en: "This client has no email, so no reminders will reach them. Send the link yourself.", ro: "Clientul nu are e-mail, deci nu primește remindere. Trimite-i tu linkul.", ru: "У клиента нет e-mail, поэтому напоминания он не получит. Отправьте ссылку сами.", uk: "У клієнта немає e-mail, тож нагадувань він не отримає. Надішліть посилання самі." },
  m_client: { en: "Hello! Invoice {no}, {v}, due {d}. You can see it and pay it here: {url}", ro: "Bună ziua! Factura {no}, {v}, scadentă pe {d}. O puteți vedea și achita aici: {url}", ru: "Здравствуйте! Счёт {no}, {v}, срок {d}. Посмотреть и оплатить его можно здесь: {url}", uk: "Вітаємо! Рахунок {no}, {v}, термін {d}. Переглянути й оплатити його можна тут: {url}" },
  m_subject: { en: "Invoice {no}", ro: "Factura {no}", ru: "Счёт {no}", uk: "Рахунок {no}" },

  // ---- why it was not done
  e_h: { en: "Nothing was changed", ro: "Nu s-a schimbat nimic", ru: "Ничего не изменилось", uk: "Нічого не змінилося" },
  e_owner_only: { en: "Only the owner of the workspace can delete offers.", ro: "Doar proprietarul contului poate șterge oferte.", ru: "Удалять предложения может только владелец аккаунта.", uk: "Видаляти пропозиції може лише власник акаунта." },
  e_has_payments: { en: "It has a recorded payment or an accepted e-Factura, so it stays on record. You can mark it as lost.", ro: "Are o plată înregistrată sau o e-Factură acceptată, așa că rămâne în evidență. O poți marca pierdută.", ru: "Есть записанный платёж или принятая e-Factura, поэтому запись остаётся. Можно отметить как проигранное.", uk: "Є записаний платіж або прийнята e-Factura, тому запис залишається. Можна позначити як програну." },
  e_signed_online: { en: "The client signed this offer online, so it cannot go back to an open offer. You can mark it as lost.", ro: "Clientul a semnat oferta online, deci nu mai poate deveni ofertă deschisă. O poți marca pierdută.", ru: "Клиент подписал предложение онлайн, поэтому вернуть его в открытые нельзя. Можно отметить как проигранное.", uk: "Клієнт підписав пропозицію онлайн, тому повернути її до відкритих не можна. Можна позначити як програну." },
  e_advance_paid: { en: "The first invoice is paid, so the advance stays recorded. If that was a mistake, remove the payment from the job's invoices.", ro: "Prima factură e încasată, deci avansul rămâne înregistrat. Dacă a fost o greșeală, șterge plata din facturile lucrării.", ru: "Первый счёт оплачен, поэтому аванс остаётся записанным. Если это ошибка, удалите платёж в счетах объекта.", uk: "Перший рахунок оплачено, тому аванс залишається записаним. Якщо це помилка, видаліть платіж у рахунках об’єкта." },
  e_held: { en: "Another record still says this step happened: a fitted meter, a signed supplier contract or the day the system went live. Correct that one first.", ro: "Alt document arată că pasul e făcut: contorul montat, contractul cu furnizorul sau ziua punerii în funcțiune. Corectează-l întâi pe acela.", ru: "Другая запись говорит, что шаг выполнен: установленный счётчик, договор с поставщиком или день запуска. Сначала исправьте её.", uk: "Інший запис каже, що крок виконано: встановлений лічильник, договір із постачальником або день запуску. Спершу виправте його." },
  e_not_signed: { en: "Mark the offer as signed first.", ro: "Marchează întâi oferta ca semnată.", ru: "Сначала отметьте предложение подписанным.", uk: "Спершу позначте пропозицію підписаною." },
  e_not_found: { en: "It is no longer in your list. Refresh the page.", ro: "Nu mai e în lista ta. Reîncarcă pagina.", ru: "Его больше нет в списке. Обновите страницу.", uk: "Її більше немає у списку. Оновіть сторінку." },
  e_other: { en: "It could not be saved. Try again in a moment.", ro: "Nu s-a putut salva. Mai încearcă o dată.", ru: "Не удалось сохранить. Попробуйте ещё раз.", uk: "Не вдалося зберегти. Спробуйте ще раз." },
  e_offline: { en: "No connection. Try again when you are back online.", ro: "Nu ai conexiune. Încearcă din nou când revine.", ru: "Нет связи. Попробуйте, когда она появится.", uk: "Немає зв’язку. Спробуйте, коли він з’явиться." },
  unsynced_h: { en: "Saved, but the invoice was not issued", ro: "S-a salvat, dar factura nu s-a emis", ru: "Сохранено, но счёт не выставлен", uk: "Збережено, але рахунок не виставлено" },
  unsynced_p: { en: "Look at the job's invoices before you tell the client.", ro: "Verifică facturile lucrării înainte să-i spui clientului.", ru: "Проверьте счета объекта, прежде чем писать клиенту.", uk: "Перевірте рахунки об’єкта, перш ніж писати клієнту." },

  // ---- the row's menu in the offers list
  menu: { en: "More actions", ro: "Mai multe acțiuni", ru: "Ещё действия", uk: "Більше дій" },
  dup: { en: "Make a copy", ro: "Fă o copie", ru: "Сделать копию", uk: "Зробити копію" },
  del: { en: "Delete", ro: "Șterge", ru: "Удалить", uk: "Видалити" },
  reopen: { en: "Reopen the offer", ro: "Redeschide oferta", ru: "Открыть предложение снова", uk: "Відкрити пропозицію знову" },
  bulk_won: { en: "Mark signed", ro: "Marchează semnate", ru: "Отметить подписанными", uk: "Позначити підписаними" },
  bulk_lost: { en: "Mark lost", ro: "Marchează pierdute", ru: "Отметить проигранными", uk: "Позначити програними" },
};

export function ct(key, lang, vars) {
  const e = CT[key];
  let s = e ? e[lang] || e.en : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}
