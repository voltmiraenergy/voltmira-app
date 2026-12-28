// layoutText.js — what does not fit in a job's equipment (lib/studioSystem.js), said in one short title and one sentence with its numbers.
import { stringLayout } from "../../../../../../lib/studioSystem.js";
import { tx, fmtNUM } from "../../../studio-kit.jsx";

/** @returns {{ title: string, text: string }|null} the first thing to fix, null when the parts go together */
export function layoutIssue(l, sys, job, lang) {
  const t = (o) => tx(o, lang), n = (v, d = 0) => fmtNUM(v, d, lang);
  const ph = (p) => (Number(p) === 3 ? t({ en: "three-phase", ro: "trifazat", ru: "трёхфазный", uk: "трифазний" }) : t({ en: "single-phase", ro: "monofazat", ru: "однофазный", uk: "однофазний" }));
  switch (l.issues[0]) {
    case "phases": return {
      title: t({ en: "Inverter and connection do not match", ro: "Invertorul nu se potrivește cu racordarea", ru: "Инвертор не подходит к подключению", uk: "Інвертор не підходить до підключення" }),
      text: t({ en: `The inverter is ${ph(sys.inverter.phases)} and the connection ${ph(job.phases)}.`, ro: `Invertorul e ${ph(sys.inverter.phases)}, iar racordarea e de tip ${ph(job.phases)}.`, ru: `Инвертор ${ph(sys.inverter.phases)}, а подключение: ${ph(job.phases)} тип.`, uk: `Інвертор ${ph(sys.inverter.phases)}, а підключення: ${ph(job.phases)} тип.` }),
    };
    case "voltage": return {
      title: t({ en: "Above the inverter's voltage limit", ro: "Peste limita de tensiune a invertorului", ru: "Выше предела напряжения инвертора", uk: "Вище межі напруги інвертора" }),
      text: t({ en: `No string of these panels fits its ${n(l.maxDcV)} V input at ${l.coldT} °C.`, ro: `Niciun șir din aceste panouri nu încape în intrarea lui de ${n(l.maxDcV)} V la ${l.coldT} °C.`, ru: `Ни одна цепочка этих панелей не подходит к его входу ${n(l.maxDcV)} В при ${l.coldT} °C.`, uk: `Жоден стрінг цих панелей не підходить до його входу ${n(l.maxDcV)} В за ${l.coldT} °C.` }),
    };
    case "short": return {
      title: t({ en: "Strings are too short", ro: "Șirurile sunt prea scurte", ru: "Цепочки слишком короткие", uk: "Стрінги закороткі" }),
      text: t({ en: `${l.perString} panels in a string drop below the inverter's working voltage on a hot day.`, ro: `${l.perString} panouri pe șir coboară sub tensiunea de lucru a invertorului într-o zi caldă.`, ru: `${l.perString} панелей в цепочке в жару не дают рабочего напряжения инвертора.`, uk: `${l.perString} панелей у стрінгу в спеку не дають робочої напруги інвертора.` }),
    };
    case "large": return {
      title: t({ en: "The inverter is far too large", ro: "Invertorul e mult prea mare", ru: "Инвертор намного больше нужного", uk: "Інвертор набагато більший за потрібний" }),
      text: t({ en: `${n(l.acKw, 1)} kW of inverter for ${n(l.dcKw, 1)} kWp of panels.`, ro: `${n(l.acKw, 1)} kW de invertor pentru ${n(l.dcKw, 1)} kWp de panouri.`, ru: `${n(l.acKw, 1)} кВт инвертора на ${n(l.dcKw, 1)} кВт панелей.`, uk: `${n(l.acKw, 1)} кВт інвертора на ${n(l.dcKw, 1)} кВт панелей.` }),
    };
    default: return null;
  }
}

/** The string check in one line: panels in series, their cold voltage, the limit. */
export const stringLine = (l, lang) => {
  const n = (v) => fmtNUM(v, 0, lang);
  return `${stringLayout(l)} ${tx({ en: "panels", ro: "panouri", ru: "панелей", uk: "панелей" }, lang)}, ${n(l.vocCold)} V ${tx({ en: "at", ro: "la", ru: "при", uk: "за" }, lang)} ${l.coldT} °C, ${tx({ en: "limit", ro: "limită", ru: "предел", uk: "межа" }, lang)} ${n(l.maxDcV)} V`;
};
