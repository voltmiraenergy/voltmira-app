// lib/gridToolsText.js: the words, in four languages, of the tools beside a
// plant's grid connection: who is ahead in the queue (GridQueue.jsx), the
// letter to the operator (GridLetter.jsx), whether the approval, the drawing
// and the offer state the same power (PowerCheck.jsx) and the map and drawing
// files (LayoutFiles.jsx). The letter itself is in lib/gridLetter.js.
// lib/gridToolsText.test.js checks languages, placeholders and punctuation.

const T = {
  // ---- the queue
  q_h: { en: "Who is ahead of you in the queue", ro: "Cine e înaintea ta la racordare", ru: "Кто впереди вас в очереди", uk: "Хто попереду вас у черзі" },
  q_sum: {
    en: "Within {km} km, approved: {n} ({mw} MW). Waiting: {w} ({wmw} MW).", ro: "Pe o rază de {km} km, aprobate: {n} ({mw} MW). În așteptare: {w} ({wmw} MW).",
    ru: "В радиусе {km} км одобрено: {n} ({mw} МВт). Ожидают: {w} ({wmw} МВт).", uk: "У радіусі {km} км схвалено: {n} ({mw} МВт). Очікують: {w} ({wmw} МВт).",
  },
  q_none: {
    en: "No approved or waiting project within {km} km.", ro: "Niciun proiect aprobat sau în așteptare pe o rază de {km} km.",
    ru: "В радиусе {km} км нет ни одобренных, ни ожидающих проектов.", uk: "У радіусі {km} км немає ні схвалених, ні очікуваних проєктів.",
  },
  q_lapsed: {
    en: "Past the date printed in the register: {x} ({mw} MW).", ro: "Cu termenul din registru depășit: {x} ({mw} MW).",
    ru: "С истёкшим сроком по реестру: {x} ({mw} МВт).", uk: "Зі строком, що минув за реєстром: {x} ({mw} МВт).",
  },
  q_at: {
    en: "At {point}, the point you chose, approved: {n} ({mw} MW). Waiting: {w} ({wmw} MW).", ro: "La {point}, punctul ales de tine, aprobate: {n} ({mw} MW). În așteptare: {w} ({wmw} MW).",
    ru: "В выбранной точке {point} одобрено: {n} ({mw} МВт). Ожидают: {w} ({wmw} МВт).", uk: "У вибраній точці {point} схвалено: {n} ({mw} МВт). Очікують: {w} ({wmw} МВт).",
  },
  q_over: {
    en: "The operator calls these overloaded for projects waiting here: {x}.", ro: "Pentru proiectele care așteaptă aici, operatorul spune că sunt supraîncărcate: {x}.",
    ru: "Для ожидающих здесь проектов оператор называет перегруженными: {x}.", uk: "Для проєктів, що очікують тут, оператор називає перевантаженими: {x}.",
  },
  q_km: { en: "Distance", ro: "Distanța", ru: "Расстояние", uk: "Відстань" },
  q_km_v: { en: "{km} km", ro: "{km} km", ru: "{km} км", uk: "{km} км" },
  q_all: { en: "Show all {x}", ro: "Arată toate cele {x}", ru: "Показать все: {x}", uk: "Показати всі: {x}" },
  q_less: { en: "Show fewer", ro: "Arată mai puține", ru: "Показать меньше", uk: "Показати менше" },
  q_more: { en: "{x} farther ones are not listed.", ro: "{x} mai îndepărtate nu apar în listă.", ru: "Более далёкие не показаны: {x}.", uk: "Дальші не показано: {x}." },
  q_c_place: { en: "Place", ro: "Locul", ru: "Место", uk: "Місце" },
  q_c_what: { en: "Type", ro: "Tipul", ru: "Тип", uk: "Тип" },
  q_c_point: { en: "Connects at", ro: "Se leagă la", ru: "Подключение", uk: "Підключення" },
  q_c_state: { en: "Status", ro: "Stadiul", ru: "Статус", uk: "Статус" },
  q_s_approved: { en: "Approved until {d}", ro: "Aprobat până la {d}", ru: "Одобрен до {d}", uk: "Схвалено до {d}" },
  q_s_lapsed: { en: "Date passed on {d}", ro: "Termen depășit la {d}", ru: "Срок истёк {d}", uk: "Строк минув {d}" },
  q_s_waiting: { en: "Waiting since {d}", ro: "Așteaptă din {d}", ru: "Ожидает с {d}", uk: "Очікує з {d}" },
  q_flex: { en: "flexible terms", ro: "condiții flexibile", ru: "гибкие условия", uk: "гнучкі умови" },
  q_no: { en: "No. {no}", ro: "Nr. {no}", ru: "№ {no}", uk: "№ {no}" },
  q_line: { en: "line {x}", ro: "linia {x}", ru: "линия {x}", uk: "лінія {x}" },
  q_t_pv: { en: "solar", ro: "solar", ru: "солнце", uk: "сонце" },
  q_t_wind: { en: "wind", ro: "eolian", ru: "ветер", uk: "вітер" },
  q_t_bess: { en: "storage", ro: "stocare", ru: "накопитель", uk: "накопичувач" },
  q_t_chp: { en: "cogeneration", ro: "cogenerare", ru: "когенерация", uk: "когенерація" },
  q_t_engine: { en: "gas engines", ro: "motoare", ru: "двигатели", uk: "двигуни" },
  q_t_load: { en: "consumer", ro: "consumator", ru: "потребитель", uk: "споживач" },
  q_zero: {
    en: "0 MW is what the register prints for some approvals; ask the operator what it means for each.", ro: "0 MW este ce scrie registrul la unele avize; întreabă operatorul ce înseamnă la fiecare.",
    ru: "0 МВт указано в самом реестре у некоторых разрешений; что это значит, уточните у оператора.", uk: "0 МВт зазначено в самому реєстрі для деяких дозволів; що це означає, уточніть в оператора.",
  },
  q_note: {
    en: "An approval is a right to connect, not a plant in operation, and the queue is not the substation's free capacity: only the operator confirms that. Places are the middle of the village named in the list. Applicants' names are left out; the number finds the project in the list.",
    ro: "Un aviz este dreptul de a te racorda, nu o centrală în funcțiune, iar lista nu arată capacitatea liberă a stației: pe aceasta o confirmă doar operatorul. Locul este mijlocul satului numit în listă. Numele solicitanților nu apar; după număr găsești proiectul în listă.",
    ru: "Разрешение даёт право подключиться, но не означает работающую станцию, а очередь не показывает свободную мощность подстанции: её подтверждает только оператор. Место указано по центру названного села. Имена заявителей не показаны; по номеру проект находится в списке.",
    uk: "Дозвіл дає право підключитися, але не означає станцію в роботі, а черга не показує вільну потужність підстанції: її підтверджує лише оператор. Місце вказано за центром названого села. Імена заявників не показано; за номером проєкт знаходиться у списку.",
  },
  q_src: { en: "Moldelectrica:", ro: "Moldelectrica:", ru: "Moldelectrica:", uk: "Moldelectrica:" },
  q_src_reg: { en: "register of approvals, {d}", ro: "registrul avizelor, {d}", ru: "реестр разрешений, {d}", uk: "реєстр дозволів, {d}" },
  q_src_wait: { en: "waiting list, {d}", ro: "lista de așteptare, {d}", ru: "список ожидания, {d}", uk: "список очікування, {d}" },
  q_old: {
    en: "This copy of the register is {x} days old. Newer lists may be on Moldelectrica's site.", ro: "Copia registrului are {x} zile. Pe site-ul Moldelectrica pot fi liste mai noi.",
    ru: "Этой копии реестра {x} дн. На сайте Moldelectrica могут быть более новые списки.", uk: "Цій копії реєстру {x} дн. На сайті Moldelectrica можуть бути новіші списки.",
  },
  q_leg_ok: { en: "approved project", ro: "proiect aprobat", ru: "одобренный проект", uk: "схвалений проєкт" },
  q_leg_wait: { en: "waiting project", ro: "proiect în așteptare", ru: "ожидающий проект", uk: "проєкт, що очікує" },

  // ---- the letter
  l_h: { en: "Ask the operator about capacity", ro: "Întreabă operatorul despre capacitate", ru: "Спросить оператора о мощности", uk: "Запитати оператора про потужність" },
  l_p: {
    en: "A letter with this plant's own figures, asking how much power the point can take. Check it, sign it and send it yourself: VoltMira sends nothing.",
    ro: "O scrisoare cu datele acestei centrale, care întreabă câtă putere poate prelua punctul. Verific-o, semneaz-o și trimite-o tu: VoltMira nu trimite nimic.",
    ru: "Письмо с данными этой станции и вопросом, сколько мощности примет точка. Проверьте, подпишите и отправьте сами: VoltMira ничего не отправляет.",
    uk: "Лист із даними цієї станції та запитанням, скільки потужності прийме точка. Перевірте, підпишіть і надішліть самі: VoltMira нічого не надсилає.",
  },
  l_open: { en: "Write the letter", ro: "Scrie scrisoarea", ru: "Составить письмо", uk: "Скласти лист" },
  l_close: { en: "Close", ro: "Închide", ru: "Закрыть", uk: "Закрити" },
  l_to: { en: "Operator", ro: "Operatorul", ru: "Оператор", uk: "Оператор" },
  l_lang: { en: "Language of the letter", ro: "Limba scrisorii", ru: "Язык письма", uk: "Мова листа" },
  l_ro: { en: "Romanian", ro: "română", ru: "румынский", uk: "румунська" },
  l_en: { en: "English", ro: "engleză", ru: "английский", uk: "англійська" },
  l_text: { en: "The letter", ro: "Scrisoarea", ru: "Письмо", uk: "Лист" },
  l_copy: { en: "Copy", ro: "Copiază", ru: "Копировать", uk: "Копіювати" },
  l_copied: { en: "Copied", ro: "Copiat", ru: "Скопировано", uk: "Скопійовано" },
  l_copy_no: { en: "Could not copy. Select the text and copy it.", ro: "Nu s-a putut copia. Selectează textul și copiază-l.", ru: "Не удалось скопировать. Выделите текст и скопируйте его.", uk: "Не вдалося скопіювати. Виділіть текст і скопіюйте його." },
  l_word: { en: "Download for Word", ro: "Descarcă pentru Word", ru: "Скачать для Word", uk: "Завантажити для Word" },
  l_again: { en: "Write it again from the plant", ro: "Rescrie din datele centralei", ru: "Составить заново по данным станции", uk: "Скласти знову за даними станції" },
  l_stale: {
    en: "The plant changed after you edited this letter. Your text is kept; write it again to take the new figures.", ro: "Centrala s-a schimbat după ce ai modificat scrisoarea. Textul tău rămâne; rescrie-l ca să ia cifrele noi.",
    ru: "Данные станции изменились после вашей правки. Ваш текст сохранён; составьте заново, чтобы взять новые цифры.", uk: "Дані станції змінилися після вашої правки. Ваш текст збережено; складіть знову, щоб узяти нові цифри.",
  },
  l_keep: { en: "Changes made here are not saved with the plant: copy or download the letter before you leave.", ro: "Modificările de aici nu se salvează cu centrala: copiază sau descarcă scrisoarea înainte să ieși.", ru: "Правки здесь не сохраняются со станцией: скопируйте или скачайте письмо до выхода.", uk: "Правки тут не зберігаються зі станцією: скопіюйте або завантажте лист до виходу." },
  l_miss: { en: "Still to fill in, marked with brackets: {x}.", ro: "De completat, marcat între paranteze: {x}.", ru: "Осталось заполнить, отмечено скобками: {x}.", uk: "Залишилося заповнити, позначено дужками: {x}." },
  l_m_sender: { en: "the company that applies", ro: "firma care solicită", ru: "компания-заявитель", uk: "компанія-заявник" },
  l_m_name: { en: "the plant's name", ro: "numele centralei", ru: "название станции", uk: "назва станції" },
  l_m_site: { en: "the site", ro: "amplasamentul", ru: "площадка", uk: "майданчик" },
  l_m_power: { en: "the power", ro: "puterea", ru: "мощность", uk: "потужність" },
  l_m_point: { en: "the connection point", ro: "punctul de racordare", ru: "точка подключения", uk: "точка підключення" },
  l_m_contact: { en: "the contact details and the signature", ro: "datele de contact și semnătura", ru: "контакты и подпись", uk: "контакти та підпис" },

  // ---- the power in each place
  p_h: { en: "The same power everywhere?", ro: "Aceeași putere peste tot?", ru: "Везде ли одна мощность?", uk: "Чи всюди одна потужність?" },
  p_ok: { en: "The approval, the drawing and the figures agree.", ro: "Avizul, desenul și cifrele se potrivesc.", ru: "Разрешение, чертёж и расчёт совпадают.", uk: "Дозвіл, креслення і розрахунок збігаються." },
  p_part: { en: "What is filled in agrees. Still missing: {x}.", ro: "Ce este completat se potrivește. Mai lipsește: {x}.", ru: "Заполненное совпадает. Не хватает: {x}.", uk: "Заповнене збігається. Бракує: {x}." },
  p_c_where: { en: "Where", ro: "Unde", ru: "Где", uk: "Де" },
  p_c_dc: { en: "Panels", ro: "Panouri", ru: "Панели", uk: "Панелі" },
  p_c_wind: { en: "Wind", ro: "Eolian", ru: "Ветер", uk: "Вітер" },
  p_c_ac: { en: "To the grid", ro: "Spre rețea", ru: "В сеть", uk: "У мережу" },
  p_w_figures: { en: "Plant figures", ro: "Cifrele centralei", ru: "Данные станции", uk: "Дані станції" },
  p_w_equipment: { en: "Equipment list", ro: "Lista de echipamente", ru: "Список оборудования", uk: "Список обладнання" },
  p_w_drawing: { en: "Site drawing", ro: "Desenul amplasamentului", ru: "Чертёж площадки", uk: "Креслення майданчика" },
  p_w_approval: { en: "Connection approval", ro: "Avizul de racordare", ru: "Разрешение на подключение", uk: "Дозвіл на підключення" },
  p_w_offer: { en: "Offer", ro: "Oferta", ru: "Расчёт", uk: "Розрахунок" },
  p_w_roof: { en: "Roof drawing", ro: "Desenul acoperișului", ru: "Чертёж крыши", uk: "Креслення даху" },
  p_x_draw_pv: { en: "The drawing holds {a} of panels, the figures say {b}.", ro: "În desen încap panouri de {a}, cifrele spun {b}.", ru: "На чертеже панелей на {a}, в данных {b}.", uk: "На кресленні панелей на {a}, у даних {b}." },
  p_x_draw_wind: { en: "The drawing holds {a} turbines, the figures say {b}.", ro: "Desenul are {a} turbine, cifrele spun {b}.", ru: "На чертеже турбин: {a}, в данных: {b}.", uk: "На кресленні турбін: {a}, у даних: {b}." },
  p_x_eq_pv: { en: "The equipment list adds up to {a} of panels, the figures say {b}.", ro: "Lista de echipamente adună panouri de {a}, cifrele spun {b}.", ru: "По списку оборудования панелей на {a}, в данных {b}.", uk: "За списком обладнання панелей на {a}, у даних {b}." },
  p_x_eq_ac: { en: "The inverters in the equipment list give {a}, the figures say {b}.", ro: "Invertoarele din lista de echipamente dau {a}, cifrele spun {b}.", ru: "Инверторы из списка дают {a}, в данных {b}.", uk: "Інвертори зі списку дають {a}, у даних {b}." },
  p_x_eq_wind: { en: "The turbines in the equipment list give {a}, the figures say {b}.", ro: "Turbinele din lista de echipamente dau {a}, cifrele spun {b}.", ru: "Турбины из списка дают {a}, в данных {b}.", uk: "Турбіни зі списку дають {a}, у даних {b}." },
  p_x_over: {
    en: "The plant can send {a}, the approval allows {b}. Ask for the difference, or limit the plant at the connection point.",
    ro: "Centrala poate livra {a}, avizul permite {b}. Cere diferența sau limitează centrala în punctul de racordare.",
    ru: "Станция может отдать {a}, разрешено {b}. Запросите разницу или ограничьте станцию в точке подключения.",
    uk: "Станція може віддати {a}, дозволено {b}. Запитайте різницю або обмежте станцію в точці підключення.",
  },
  p_x_under: { en: "The approval allows {b}, the plant can send only {a}. Check that it is this plant's approval.", ro: "Avizul permite {b}, centrala poate livra doar {a}. Verifică dacă este avizul acestei centrale.", ru: "Разрешено {b}, станция может отдать только {a}. Проверьте, что это разрешение этой станции.", uk: "Дозволено {b}, станція може віддати лише {a}. Перевірте, що це дозвіл цієї станції." },
  p_x_no_mw: { en: "The approval is marked done, but its power is not written under \"Approved export power\".", ro: "Avizul este bifat ca primit, dar puterea lui nu este scrisă la \"Putere aprobată la racordare\".", ru: "Разрешение отмечено как полученное, но его мощность не указана в поле \"Разрешённая мощность\".", uk: "Дозвіл позначено як отриманий, але його потужність не вказано в полі \"Дозволена потужність\"." },
  p_x_roof: { en: "The roof drawing holds {a} of panels, the offer says {b}.", ro: "Desenul acoperișului are panouri de {a}, oferta spune {b}.", ru: "На чертеже крыши панелей на {a}, в расчёте {b}.", uk: "На кресленні даху панелей на {a}, у розрахунку {b}." },
  p_x_q_over: { en: "The inverter can send {a}, the approval allows {b}. Ask the operator before you install.", ro: "Invertorul poate livra {a}, avizul permite {b}. Întreabă operatorul înainte de montaj.", ru: "Инвертор может отдать {a}, разрешено {b}. Уточните у оператора до монтажа.", uk: "Інвертор може віддати {a}, дозволено {b}. Уточніть в оператора до монтажу." },
  p_x_q_under: { en: "The approval allows {b}, the inverter can send only {a}. Check that it is for this installation.", ro: "Avizul permite {b}, invertorul poate livra doar {a}. Verifică dacă este pentru această instalație.", ru: "Разрешено {b}, инвертор может отдать только {a}. Проверьте, что оно для этой установки.", uk: "Дозволено {b}, інвертор може віддати лише {a}. Перевірте, що він для цієї установки." },
  p_need: { en: "approved power", ro: "puterea din aviz", ru: "разрешённая мощность", uk: "дозволена потужність" },
  p_need_draw: { en: "drawing", ro: "desenul", ru: "чертёж", uk: "креслення" },
  p_need_inv: { en: "the inverters' power", ro: "puterea invertoarelor", ru: "мощность инверторов", uk: "потужність інверторів" },
  p_need_pan: { en: "the power of one panel", ro: "puterea unui panou", ru: "мощность одной панели", uk: "потужність однієї панелі" },
  p_ap_label: { en: "Power in the approval, kW", ro: "Puterea din aviz, kW", ru: "Мощность в разрешении, кВт", uk: "Потужність у дозволі, кВт" },
  p_ap_hint: { en: "As printed on the operator's connection approval.", ro: "Cum scrie în avizul de racordare de la operator.", ru: "Как указано в разрешении оператора на подключение.", uk: "Як зазначено в дозволі оператора на підключення." },
  p_ap_save: { en: "Save", ro: "Salvează", ru: "Сохранить", uk: "Зберегти" },

  // ---- the files
  f_h: { en: "Take the plan into other programs", ro: "Ia planul în alte programe", ru: "План для других программ", uk: "План для інших програм" },
  f_kml: { en: "Map file (KML)", ro: "Fișier de hartă (KML)", ru: "Файл карты (KML)", uk: "Файл карти (KML)" },
  f_dxf: { en: "Drawing for CAD (DXF)", ro: "Desen pentru CAD (DXF)", ru: "Чертёж для CAD (DXF)", uk: "Креслення для CAD (DXF)" },
  f_p: {
    en: "KML opens in Google Earth. DXF opens in AutoCAD and similar programs at full size, in metres, in {crs}, with each part on its own layer.",
    ro: "KML se deschide în Google Earth. DXF se deschide în AutoCAD și programe similare la scara 1:1, în metri, în {crs}, cu fiecare parte pe stratul ei.",
    ru: "KML открывается в Google Earth. DXF открывается в AutoCAD и похожих программах в натуральную величину, в метрах, в системе {crs}, каждая часть на своём слое.",
    uk: "KML відкривається в Google Earth. DXF відкривається в AutoCAD і схожих програмах у натуральну величину, у метрах, у системі {crs}, кожна частина на своєму шарі.",
  },
  f_note: { en: "Indicative, like the plan itself: a surveyor's measurements come before any work on site.", ro: "Orientativ, ca și planul: înaintea oricărei lucrări pe teren vin măsurătorile topografice.", ru: "Ориентировочно, как и сам план: до работ на площадке нужны геодезические измерения.", uk: "Орієнтовно, як і сам план: до робіт на майданчику потрібні геодезичні вимірювання." },
};

export const GT = T;

export function gt(key, lang = "en", vars = null) {
  const e = T[key];
  let s = e ? (e[lang] ?? e.en) : key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v ?? ""));
  return s;
}
