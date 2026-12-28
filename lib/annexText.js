// lib/annexText.js — the words of the technical annex (components/TechnicalAnnex.jsx), a paper for the grid operator. It is
// written in the language of the job's country (lib/legalDocs.js docLocale): Romanian, or Ukrainian for a job in Ukraine.
const T = {
  title: { ro: "Anexă tehnică: instalație fotovoltaică de prosumator", uk: "Технічний додаток: сонячна установка споживача" },
  to: { ro: "Către {op}", uk: "Кому: {op}" },
  ident: { ro: "1. Date de identificare", uk: "1. Ідентифікація" },
  applicant: { ro: "Solicitant", uk: "Заявник" },
  site: { ro: "Adresa locului de consum", uk: "Адреса місця споживання" },
  cadastral: { ro: "Număr cadastral", uk: "Кадастровий номер" },
  nlc: { ro: "Numărul locului de consum (NLC)", uk: "Номер місця споживання" },
  contracted: { ro: "Putere contractată", uk: "Договірна потужність" },
  installer: { ro: "Executant", uk: "Виконавець" },
  licence: { ro: "Autorizația executantului", uk: "Дозвіл виконавця" },
  system: { ro: "2. Caracteristicile instalației", uk: "2. Характеристики установки" },
  dc: { ro: "Putere instalată a panourilor (CC)", uk: "Потужність панелей (DC)" },
  ac: { ro: "Putere maximă la ieșire (CA)", uk: "Максимальна вихідна потужність (AC)" },
  panels: { ro: "Panouri", uk: "Панелі" },
  inverter: { ro: "Invertor", uk: "Інвертор" },
  battery: { ro: "Baterie", uk: "Батарея" },
  strings: { ro: "Șiruri, panouri pe fiecare", uk: "Стрінги, панелей у кожному" },
  voc: { ro: "Tensiunea maximă a șirului (Voc la {t} °C)", uk: "Найбільша напруга стрінга (Voc за {t} °C)" },
  isc: { ro: "Curentul de scurtcircuit al panoului (Isc)", uk: "Струм короткого замикання панелі (Isc)" },
  breaker: { ro: "Întrerupător pe partea de CA", uk: "Автомат на стороні AC" },
  diagram: { ro: "3. Schema monofilară", uk: "3. Однолінійна схема" },
  equipment: { ro: "4. Echipamente", uk: "4. Обладнання" },
  c_name: { ro: "Denumire", uk: "Назва" },
  c_qty: { ro: "Cantitate", uk: "Кількість" },
  c_std: { ro: "Standard de referință", uk: "Стандарт" },
  prot: { ro: "5. Protecția de interfață", uk: "5. Захист інтерфейсу" },
  prot_p: { ro: "Valori tipice după SR EN 50549-1. Reglajele finale se confirmă cu operatorul de distribuție.", uk: "" },
  p_fn: { ro: "Funcție", uk: "Функція" },
  p_set: { ro: "Prag", uk: "Уставка" },
  p_time: { ro: "Timp", uk: "Час" },
  sign_inst: { ro: "Executant (nume, semnătură, ștampilă)", uk: "Виконавець (ім’я, підпис, печатка)" },
  sign_app: { ro: "Solicitant (nume, semnătură)", uk: "Заявник (ім’я, підпис)" },
  note: { ro: "Întocmită din datele ofertei. Proiectantul autorizat o verifică înainte de depunere.", uk: "Складено за даними пропозиції. Уповноважений проєктант перевіряє перед поданням." },
};
export const ANNEX_TEXT = T;
export const at = (key, lang, vars = {}) => {
  const s = T[key]?.[lang] ?? T[key]?.ro ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
};
