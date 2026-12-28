// lib/sampleNotes.js: the notes on the example leads (the public demo, lib/demoSeed.js, and "add example data", lib/actions.js), in the
// workspace's language. They used to be English in one place and Romanian in the other, whatever the language on screen.
const NOTES = {
  battery: {
    ro: "Vrea 6 kW + baterie, a scris pe Viber.", en: "Wants 6 kW + battery, wrote on Viber.",
    ru: "Хочет 6 кВт + аккумулятор, написал в Viber.", uk: "Хоче 6 кВт + акумулятор, написав у Viber.",
  },
  form: {
    ro: "Formular pe site, acoperiș 120 m² în Chișinău.", en: "Filled in the website form, 120 m² roof in Chișinău.",
    ru: "Форма на сайте, крыша 120 м² в Кишинёве.", uk: "Форма на сайті, дах 120 м² у Кишиневі.",
  },
  neighbour: {
    ro: "Recomandat de un vecin din Bălți.", en: "Referred by a neighbour in Bălți.",
    ru: "По рекомендации соседа из Бельц.", uk: "За рекомендацією сусіда з Бєльців.",
  },
  spring: {
    ro: "Apel la rece, interesat pentru primăvară.", en: "Cold call, interested for spring.",
    ru: "Холодный звонок, интересуется на весну.", uk: "Холодний дзвінок, цікавиться на весну.",
  },
  bill: {
    ro: "A trimis poza facturii pe Telegram, 850 lei pe lună, casă în Codru.", en: "Sent a photo of the bill on Telegram, 850 lei a month, house in Codru.",
    ru: "Прислал фото счёта в Telegram, 850 леев в месяц, дом в Кодру.", uk: "Надіслав фото рахунку в Telegram, 850 леїв на місяць, будинок у Кодру.",
  },
  post: {
    ro: "A comentat la postarea cu proiectul din Ungheni.", en: "Commented on the post about the Ungheni project.",
    ru: "Оставил комментарий к посту о проекте в Унгенах.", uk: "Залишив коментар до допису про проєкт в Унгенах.",
  },
  ev: {
    ro: "Vrea și încărcător EV inclus în ofertă.", en: "Wants an EV charger included in the offer too.",
    ru: "Хочет включить в предложение и зарядку для электромобиля.", uk: "Хоче включити в пропозицію й зарядку для електромобіля.",
  },
};

export const SAMPLE_NOTES = NOTES;
/** An example note in the workspace's language; Romanian where that language has none. */
export const sampleNote = (key, lang) => NOTES[key]?.[lang] || NOTES[key]?.ro || "";
