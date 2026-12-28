"use client";
// GridConnectionStep.jsx — absorbs the old standalone Annex tool. Same real
// math (string sizing, breaker/cable sizing, the single-line diagram), now a
// step in the one Workspace instead of a second page with its own copy of
// the job's equipment. The printable document itself is unchanged: still a
// .pv-doc sheet (the shared Studio stylesheet that downloadStudioDoc()'s
// Print/PDF depends on is injected for this whole route already), just
// reached from here instead of /studio/annex.
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, FileText, Send } from "lucide-react";
import SegmentedControl from "./SegmentedControl.jsx";
import { tx, protRows, downloadStudioDoc, DocReveal, useToast, EquipmentNote, fmtNUM, fmtQTY, keepUnits, workspace, readJSON, writeJSON } from "../../../studio-kit.jsx";
import { acOutput, rcdRating } from "../../../../../../lib/acSizing.js";
import { operatorFor } from "../../../../../../lib/workflow.js";
import { stringLayout } from "../../../../../../lib/studioSystem.js";
import { fillWords } from "../../../../../../lib/plural.js";

const D = {
  h_annex: { ro: "Anexă tehnică: instalație de producere a energiei electrice (prosumator)", en: "Technical annex: electricity generating installation (prosumer)" },
  to: { ro: "Către", en: "To" },
  ident: { ro: "1. Date de identificare", en: "1. Identification" },
  beneficiary: { ro: "Beneficiar / Prosumator", en: "Beneficiary / Prosumer" },
  address: { ro: "Adresa locului de consum", en: "Consumption site address" },
  contract: { ro: "Nr. contract furnizare", en: "Supply contract no." },
  pod: { ro: "Punct de delimitare (POD)", en: "Point of delimitation" },
  approved: { ro: "Putere aprobată consum", en: "Approved consumption power" },
  regime: { ro: "Regim de funcționare", en: "Operating regime" },
  regime_MD: { ro: "Prosumator: facturare netă", en: "Prosumer: net billing" },
  regime_RO: { ro: "Prosumator: compensare cantitativă sau valorică", en: "Prosumer: net metering or net billing" },
  regime_UA: { ro: "Tarif verde", en: "Green tariff" },
  installer: { ro: "Instalator autorizat", en: "Authorised installer" },
  atestat: { ro: "Atestat / licență", en: "Attestation / licence" },
  sys: { ro: "2. Caracteristici instalație fotovoltaică", en: "2. PV installation characteristics" },
  pdc: { ro: "Putere instalată DC (module)", en: "Installed DC power (modules)" },
  pac: { ro: "Putere maximă evacuată AC", en: "Maximum AC export power" },
  modules: { ro: "Module fotovoltaice", en: "PV modules" },
  strings: { ro: "Configurație șiruri", en: "String configuration" },
  voc: { ro: "Tensiune șir Voc", en: "String voltage Voc" },
  isc: { ro: "Curent scurtcircuit șir Isc", en: "String short-circuit current Isc" },
  inverter: { ro: "Invertor", en: "Inverter" },
  storage: { ro: "Stocare (baterie)", en: "Storage (battery)" },
  sld: { ro: "3. Schemă electrică monofilară", en: "3. Single-line diagram" },
  sched: { ro: "4. Borderou de echipamente", en: "4. Equipment schedule" },
  c_item: { ro: "Poz.", en: "Item" }, c_desc: { ro: "Denumire / caracteristici", en: "Description / rating" },
  c_qty: { ro: "Cant.", en: "Qty" }, c_std: { ro: "Standard de referință", en: "Reference standard" },
  prot: { ro: "5. Reglaje protecții interfață (SR EN 50549-1)", en: "5. Interface protection settings (SR EN 50549-1)" },
  p_fn: { ro: "Funcție", en: "Function" }, p_set: { ro: "Prag", en: "Setting" }, p_t: { ro: "Temporizare", en: "Trip time" },
  cables: { ro: "6. Cabluri și legare la pământ", en: "6. Cabling and earthing" },
  decl: { ro: "7. Declarație", en: "7. Declaration" },
  decl_v: {
    ro: "Instalația a fost proiectată și va fi executată conform SR HD 60364-7-712, SR EN 50549-1 și normativelor tehnice în vigoare. Invertorul deține certificat de conformitate cu codul de rețea și funcție anti-insularizare (LoM). Instalația nu debitează în rețea în absența tensiunii din rețea.",
    en: "The installation is designed and will be executed to SR HD 60364-7-712, SR EN 50549-1 and applicable technical norms. The inverter holds a grid-code conformity certificate and loss-of-mains (anti-islanding) protection. The installation does not feed the grid in the absence of grid voltage.",
  },
  sign_inst: { ro: "Instalator autorizat (nume, semnătură, ștampilă)", en: "Authorised installer (name, signature, stamp)" },
  sign_ben: { ro: "Beneficiar (nume, semnătură)", en: "Beneficiary (name, signature)" },
  gen: { ro: "generat cu VoltMira, de verificat cu proiectantul", en: "made with VoltMira, to be checked by the design engineer" },
  project: { ro: "după proiect", en: "per the project" },
  date: { ro: "Data", en: "Date" },
};

const FILINGS = {
  MD: [
    { id: "premier", label: "Premier Energy Distribution SA" },
    { id: "rednord", label: "ÎCS RED Nord SA" },
    { id: "moldelectrica", label: "ÎS Moldelectrica (OST)" },
  ],
  RO: [
    { id: "anre", label: "ANRE: Autoritatea Națională de Reglementare în Energie" },
    { id: "deer", label: "Distribuție Energie Electrică România (DEER)" },
    { id: "delgaz", label: "Delgaz Grid SA" },
    { id: "other_ro", label: "Operatorul de distribuție din zonă" },
  ],
  // Ukraine has one distribution operator per region: the annex names the role, the installer the firm
  UA: [{ id: "osr", label: "Оператор системи розподілу (ОСР)" }],
};
const filingsOf = (market) => FILINGS[market] || FILINGS.MD;
/** What nobody filled in: a line to write on by hand, never an invented number. */
const BLANK = "\u00a0____________________";
/** The firm's attestation number, typed once and kept for its next jobs. */
const DOC_KEY = "voltmira_studio_doc";

function nextStd(v, list) { return list.find((x) => x >= v) || list[list.length - 1]; }

export default function GridConnectionStep({ job, patch, derived, lang }) {
  const t = (o) => tx(o, lang);
  const [toast, fire] = useToast();
  const { sys, layout } = derived;
  const market = FILINGS[job.market] ? job.market : "MD", phases = job.phases === 3 ? 3 : 1;
  const company = workspace().company;
  const battKwh = +job.batteryKwh || 0;
  const batt = battKwh > 0;

  const [docLang, setDocLang] = useState(lang === "en" ? "en" : "ro");
  // the operator of the address (RED Nord in the north), unless another one was picked for this job
  const suggested = market === "MD" ? operatorFor({ market: "MD", address: job.address, title: job.name })?.id : null;
  const filing = filingsOf(market).some((f) => f.id === job.filing) ? job.filing : filingsOf(market).find((f) => f.id === suggested)?.id || filingsOf(market)[0].id;
  const setFiling = (id) => patch({ filing: id });
  const [firm, setFirm] = useState(() => readJSON(DOC_KEY, {})?.atestat || "");
  const atestat = job.atestat ?? firm;
  useEffect(() => { setDocLang(lang === "en" ? "en" : "ro"); }, [lang]);
  const d = (k) => D[k]?.[docLang] || D[k]?.ro || k;

  const eng = useMemo(() => {
    const { modules, dcKw, perString, vocCold, coldT, inverters, acKw } = layout;
    // the inverter chosen for the job, at its own power: the annex printed its name next to a power worked out from the panels
    const invKw = sys.inverter.kw;
    const ac = acOutput(acKw, phases);
    // string fuse and switch from the panel's own short-circuit current (IEC 62548: at least 1.5 and 1.25 times)
    const fuse = nextStd(sys.panel.isc * 1.5, [10, 12, 15, 16, 20, 25, 30, 32, 40]);
    const dcSwitch = nextStd(sys.panel.isc * 1.25, [16, 25, 32, 40, 63]);
    const filingLabel = (filingsOf(market).find((f) => f.id === filing) || filingsOf(market)[0]).label;
    return { modules, dcKw, strings: layout.strings, perString, vocCold, coldT, inverters, acKw, invKw, mcb: ac.breaker, acCable: ac.cable, rcd: rcdRating(ac.breaker), fuse, dcSwitch, dcV: sys.inverter.maxDcV > 1000 ? 1500 : 1000, filingLabel };
  }, [layout, sys, phases, market, filing]);
  const num = (v, dp = 0) => Number(v).toLocaleString(docLang === "en" ? "en-IE" : "ro-RO", { minimumFractionDigits: dp, maximumFractionDigits: dp });

  const loc = docLang === "en" ? "en-IE" : "ro-RO";
  const kv = (label, value) => (<div className="doc-kv"><span>{label}</span><b>{value ? keepUnits(value) : BLANK}</b></div>);

  const schedule = [
    ["A1", `${d("modules")}: ${sys.panel.brand} ${sys.panel.model}, ${sys.panel.watt} Wp, ${num(eng.dcKw, 2)} kWp total`, `${eng.modules}`, "IEC 61215 / IEC 61730"],
    ["A2", `${d("inverter")}${sys.inverter.type === "hybrid" ? (docLang === "en" ? ", hybrid" : " hibrid") : ""}: ${sys.inverter.brand} ${sys.inverter.model}, ${num(eng.invKw, 1)} kW, ${sys.inverter.phases === 1 ? "1~ 230 V" : "3~ 400 V"}`, `${eng.inverters}`, "IEC 62109-1/-2, SR EN 50549-1"],
    ...(batt ? [["A3", `${d("storage")}: ${sys.battery.brand} ${sys.battery.model}, ${num(battKwh, 1)} kWh, ${sys.battery.chem}`, `${Math.max(1, Math.round(battKwh / (sys.battery.kwh || battKwh)))}`, "IEC 62619, IEC 63056"]] : []),
    ["B1", `${docLang === "en" ? "DC string fuses" : "Siguranțe fuzibile șir DC"} gPV ${eng.fuse} A / ${eng.dcV} V DC`, `${eng.strings * 2}`, "IEC 60269-6"],
    ["B2", `${docLang === "en" ? "DC switch-disconnector" : "Separator de sarcină DC"} ${eng.dcV} V DC / ${eng.dcSwitch} A`, "1", "IEC 60947-3"],
    ["B3", `${docLang === "en" ? "DC surge arrester" : "Descărcător supratensiuni DC"} Type 2, Ucpv ${eng.dcV} V`, "1", "IEC 61643-31"],
    ["C1", `${docLang === "en" ? "AC miniature circuit-breaker" : "Disjunctor AC"} ${eng.mcb ? `C${eng.mcb} ${phases === 3 ? "4P" : "2P"}` : d("project")}`, "1", "IEC 60898-1"],
    ["C2", `${docLang === "en" ? "Residual-current device, Type B" : "Diferențial Tip B"} ${eng.rcd ? `${eng.rcd} A / 30 mA` : d("project")}`, "1", "IEC 62423 / IEC 61008"],
    ["C3", `${docLang === "en" ? "AC surge arrester" : "Descărcător supratensiuni AC"} Type 2, ${phases === 3 ? "4P" : "2P"}`, "1", "IEC 61643-11"],
    ["D1", `${docLang === "en" ? "Bidirectional metering, 4-quadrant, class 1" : "Contor bidirecțional, 4 cadrane, clasa 1"}`, "1", `${market === "MD" ? "SM SR EN 50470" : "SR EN 50470-3"}`],
    ["E1", `${docLang === "en" ? "Mounting system" : "Sistem de montaj"}: ${sys.mount.brand} ${sys.mount.model}`, "1 set", `EN 1991-1-3/-4 (${docLang === "en" ? "loads" : "încărcări"})`],
  ];
  const cables = [
    [docLang === "en" ? "DC string cable" : "Cablu șir DC", "H1Z2Z2-K 1×6 mm² Cu", docLang === "en" ? "length per the route" : "lungime după traseu"],
    [docLang === "en" ? "AC connection cable" : "Cablu racord AC", eng.acCable ? eng.acCable + " Cu" : d("project"), docLang === "en" ? "inverter to panel / board" : "invertor la tablou / panou"],
    [docLang === "en" ? "Protective earthing conductor" : "Conductor de protecție (PE)", "16 mm² Cu", docLang === "en" ? "to main earthing bar" : "la bara principală de egalizare"],
    [docLang === "en" ? "Equipotential bonding (frames/rails)" : "Egalizare potențial (rame/șine)", "6 mm² Cu", "IEC 60364-5-54"],
    [docLang === "en" ? "Earthing arrangement" : "Priză de pământ", `TN-S, R ≤ 4 Ω`, docLang === "en" ? "IEC 62305 if there is lightning protection" : "IEC 62305 dacă există paratrăsnet"],
  ];

  const filed = !!job.paperworkFiled;
  return (
    <>
      {toast}
      <div className={"ws-note " + (filed ? "ok" : "warn")}>
        {filed ? <CheckCircle2 size={16} aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
        <div>
          <b>{filed ? t({ en: "Filed with the grid operator.", ro: "Depus la operatorul de rețea.", ru: "Подано оператору сети.", uk: "Подано оператору мережі." }) : t({ en: "Not filed yet.", ro: "Nedepus încă.", ru: "Ещё не подано.", uk: "Ще не подано." })}</b>{" "}
          {filed
            ? t({ en: "The job moves on to installation.", ro: "Lucrarea trece la montaj.", ru: "Объект переходит к монтажу.", uk: "Об’єкт переходить до монтажу." })
            : t({ en: "Print the annex below, send it with the connection request, then mark it as filed.", ro: "Printează anexa de mai jos, trimite-o cu cererea de racordare, apoi marcheaz-o ca depusă.", ru: "Распечатайте приложение ниже, отправьте с заявкой на подключение и отметьте как поданное.", uk: "Роздрукуйте додаток нижче, надішліть разом із заявою на приєднання та позначте як поданий." })}
        </div>
      </div>

      <div className="ws-cols-3">
        <div>
          <label className="ws-label" htmlFor="ws-filing">{t({ en: "Send to", ro: "Destinatar", ru: "Куда подаётся", uk: "Куди подається" })}</label>
          <select id="ws-filing" value={filing} onChange={(e) => setFiling(e.target.value)} className="ws-select">
            {filingsOf(market).map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
          </select>
        </div>
        <div>
          <span className="ws-label">{t({ en: "Document language", ro: "Limba documentului", ru: "Язык документа", uk: "Мова документа" })}</span>
          <SegmentedControl value={docLang} onChange={setDocLang} label={t({ en: "Document language", ro: "Limba documentului", ru: "Язык документа", uk: "Мова документа" })}
            options={[{ value: "ro", label: "Română" }, { value: "en", label: "English" }]} />
        </div>
        <div>
          <span className="ws-label">{t({ en: "System on the annex", ro: "Sistemul din anexă", ru: "Система в приложении", uk: "Система в додатку" })}</span>
          <div className="ws-value">
            {fmtNUM(eng.dcKw, 2, lang)} kWp, {fillWords(t({ en: "{n#module|modules}", ro: "{n#modul|module|de module}", ru: "{n#модуль|модуля|модулей}", uk: "{n#модуль|модулів}" }), { n: eng.modules }, lang)}, {phases === 3 ? "3~\u00a0400\u00a0V" : "1~\u00a0230\u00a0V"}{batt ? `, ${fmtQTY(battKwh, lang)}\u00a0kWh` : ""}
          </div>
        </div>
      </div>

      {/* what the annex needs and nobody but the installer knows: left empty, the document shows a line to fill in by hand */}
      <div className="ws-cols-3">
        {[
          ["contractNo", t({ en: "Supply contract no.", ro: "Nr. contract de furnizare", ru: "№ договора поставки", uk: "№ договору постачання" }), job.contractNo ?? ""],
          ["pod", t({ en: "Point of delimitation (POD)", ro: "Punct de delimitare (POD)", ru: "Точка разграничения (POD)", uk: "Точка розмежування (POD)" }), job.pod ?? ""],
          ["approvedKw", t({ en: "Approved power (kW)", ro: "Putere aprobată (kW)", ru: "Разрешённая мощность (кВт)", uk: "Дозволена потужність (кВт)" }), job.approvedKw ?? ""],
          ["atestat", t({ en: "Your attestation or licence no.", ro: "Nr. atestatului tău", ru: "№ вашего аттестата", uk: "№ вашого атестата" }), atestat],
        ].map(([k, label, value]) => (
          <div key={k}>
            <label className="ws-label" htmlFor={"ws-an-" + k}>{label}</label>
            <input id={"ws-an-" + k} className="ws-input" value={value} maxLength={80}
              onChange={(e) => { const v = e.target.value; patch({ [k]: v }); if (k === "atestat") { setFirm(v); writeJSON(DOC_KEY, { ...(readJSON(DOC_KEY, {}) || {}), atestat: v }); } }} />
          </div>
        ))}
      </div>
      {!company.legal && <p className="ws-sec-note">{t({ en: "Add your firm's legal name in Settings: it is printed as the installer.", ro: "Completează denumirea juridică a firmei în Setări: apare ca instalator.", ru: "Укажите юридическое название фирмы в настройках: оно печатается как установщик.", uk: "Вкажіть юридичну назву фірми в налаштуваннях: вона друкується як монтажник." })}</p>}

      <div className="ws-actions">
        <button type="button" className={"btn sm " + (filed ? "ghost" : "primary")}
          onClick={() => { const v = !filed; patch({ paperworkFiled: v }); fire(v ? t({ en: "Marked as filed", ro: "Marcat ca depus", ru: "Отмечено как поданное", uk: "Позначено як поданий" }) : t({ en: "Marked as not filed", ro: "Marcat ca nedepus", ru: "Отмечено как не поданное", uk: "Позначено як неподаний" })); }}>
          <CheckCircle2 size={15} aria-hidden="true" />
          {filed ? t({ en: "Undo: not filed", ro: "Anulează: nedepus", ru: "Отменить: не подано", uk: "Скасувати: не подано" }) : t({ en: "Mark as filed", ro: "Marchează ca depus", ru: "Отметить как поданное", uk: "Позначити як поданий" })}
        </button>
        <button type="button" className="btn ghost sm" onClick={() => downloadStudioDoc("anexa-tehnica", undefined, { kind: "annex", ref: job.id })}>
          <FileText size={15} aria-hidden="true" /> {t({ en: "Print or save as PDF", ro: "Printează sau salvează PDF", ru: "Печать или PDF", uk: "Друк або PDF" })}
        </button>
      </div>

      <EquipmentNote job={job} lang={lang} />
      <DocReveal lang={lang}>
        <div className="pv-doc">
          <div className="doc-co">{company.legal ? company.legal + ", " : ""}{new Date().toLocaleDateString(loc, { timeZone: "Europe/Chisinau" })}, {d("gen")}</div>
          <h1>{d("h_annex")}</h1>
          <p className="doc-sub">{d("to")}: <b>{eng.filingLabel}</b></p>

          <h2>{d("ident")}</h2>
          <div className="doc-grid">
            {kv(d("beneficiary"), job.name)}
            {kv(d("contract"), job.contractNo)}
            {kv(d("address"), job.address)}
            {kv(d("pod"), job.pod)}
            {kv(d("approved"), job.approvedKw ? `${job.approvedKw} kW` : "")}
            {kv(d("regime"), d("regime_" + market))}
            {kv(d("installer"), company.legal)}
            {kv(d("atestat"), atestat)}
          </div>

          <h2>{d("sys")}</h2>
          <div className="doc-grid">
            {kv(d("pdc"), `${num(eng.dcKw, 2)} kWp`)}
            {kv(d("pac"), `${num(Math.min(eng.acKw, eng.dcKw), 2)} kW, ${phases === 3 ? "3~ 400 V / 50 Hz" : "1~ 230 V / 50 Hz"}`)}
            {kv(d("modules"), `${eng.modules} × ${sys.panel.brand} ${sys.panel.model} (${sys.panel.watt} Wp)`)}
            {kv(d("strings"), `${stringLayout(eng)} ${docLang === "en" ? "modules/string" : "module/șir"}`)}
            {kv(`${d("voc")} (${String(eng.coldT).replace("-", "−")} °C)`, `${num(eng.vocCold)} V DC`)}
            {kv(d("isc"), `${num(sys.panel.isc, 1)} A`)}
            {kv(d("inverter"), `${eng.inverters > 1 ? eng.inverters + " × " : ""}${sys.inverter.brand} ${sys.inverter.model}, ${num(eng.invKw, 1)} kW, ${sys.inverter.mppt} MPPT`)}
            {batt && kv(d("storage"), `${sys.battery.brand} ${sys.battery.model}, ${num(battKwh, 1)} kWh, ${sys.battery.vdc} V`)}
          </div>

          <h2>{d("sld")}</h2>
          <SLD phases={phases} batt={batt} strings={eng.strings} eng={eng}
            modules={eng.modules} docLang={docLang} market={market} invBrand={sys.inverter.brand}
            battKwh={battKwh} battVdc={sys.battery.vdc} />

          <h2>{d("sched")}</h2>
          <table>
            <thead><tr><th style={{ width: 44 }}>{d("c_item")}</th><th>{d("c_desc")}</th><th style={{ width: 46 }}>{d("c_qty")}</th><th style={{ width: 200 }}>{d("c_std")}</th></tr></thead>
            <tbody>{schedule.map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{keepUnits(r[1])}</td><td>{r[2]}</td><td>{r[3]}</td></tr>)}</tbody>
          </table>

          <h2>{d("prot")}</h2>
          <table>
            <thead><tr><th>{d("p_fn")}</th><th style={{ width: 160 }}>{d("p_set")}</th><th style={{ width: 120 }}>{d("p_t")}</th></tr></thead>
            <tbody>{protRows(docLang === "en" ? "en" : "ro").map((p, i) => <tr key={i}><td>{p.fn}</td><td>{keepUnits(p.set)}</td><td>{keepUnits(p.time)}</td></tr>)}</tbody>
          </table>

          <h2>{d("cables")}</h2>
          <table>
            <tbody>{cables.map((r) => <tr key={r[0]}><td style={{ width: 260 }}>{r[0]}</td><td><b>{keepUnits(r[1])}</b></td><td>{keepUnits(r[2])}</td></tr>)}</tbody>
          </table>

          <h2>{d("decl")}</h2>
          <p style={{ fontSize: "11px" }}>{d("decl_v")}</p>
          <div className="doc-sign">
            <div>{d("sign_inst")}</div>
            <div>{d("sign_ben")}</div>
          </div>
          <p className="doc-note">{d("date")}: {new Date().toLocaleDateString(loc, { timeZone: "Europe/Chisinau" })}, {d("gen")}</p>
        </div>
      </DocReveal>
    </>
  );
}

/* --------------------------------------------------- single-line diagram ---- */
// the page prints this drawing at about three quarters of its size: nothing in it is lettered under 10.5
function SldBox({ x, y, w, h, title, sub, sub2 }) {
  const lines = String(title).split("\n"), subs = [sub, sub2].filter(Boolean);
  const fit = (s, top) => Math.min(top, (w - 10) / (String(s).length * 0.6));
  const size = Math.min(...lines.map((ln) => fit(ln, 12)));
  const top = y + h / 2 - (lines.length * 14 + subs.length * 13) / 2; // the lines stand centred in the box, however many
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#fff" stroke="#14211b" strokeWidth="1.3" />
      {lines.map((ln, i) => (
        <text key={i} x={x + w / 2} y={top + 7 + i * 14} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight="700" fill="#14211b">{ln}</text>
      ))}
      {subs.map((s, i) => (
        <text key={"s" + i} x={x + w / 2} y={top + lines.length * 14 + 7 + i * 13} textAnchor="middle" dominantBaseline="central" fontSize={fit(s, 10.5)} fill="#555">{s}</text>
      ))}
    </g>
  );
}
function SLD({ phases, batt, strings, eng, modules, docLang, invBrand, battKwh, battVdc }) {
  const L = (ro, en) => (docLang === "en" ? en : ro);
  const { mcb } = eng, invKw = `${eng.inverters > 1 ? eng.inverters + " × " : ""}${fmtQTY(eng.invKw, docLang)}`;
  const PW = 108, BW = 128, BH = 72, gap = 16, yMain = 54;
  const H = batt ? 204 : 152;
  const cols = [8, 1, 2, 3, 4].map((v, i) => (i ? 8 + PW + gap + (v - 1) * (BW + gap) : v));
  const gcx = cols[4] + BW + 42, W = gcx + 44;
  const boxY = yMain - BH / 2;
  const array = fillWords(L("{n#modul|module|de module}, {k#șir|șiruri|de șiruri}", "{n#module|modules}, {k#string|strings}"), { n: modules, k: strings }, docLang);
  const wire = (x1, x2, y = yMain) => <line x1={x1} y1={y} x2={x2} y2={y} stroke="#14211b" strokeWidth="1.3" />;
  return (
    <div className="sld-scroll">
      <svg className="sld-svg" viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block", boxSizing: "border-box", maxWidth: "100%", background: "#FCFBF7", border: "1px solid #E5E2D6", borderRadius: 0 }}>
        <rect x={cols[0]} y={yMain - 34} width={PW} height={68} fill="#fff" stroke="#14211b" strokeWidth="1.3" />
        {[0, 1, 2].map((i) => [0, 1, 2].map((j) => (
          <rect key={i + "-" + j} x={cols[0] + 10 + j * 31} y={yMain - 26 + i * 18} width={26} height={16} fill="#E4EDF4" stroke="#3D6B8E" strokeWidth="0.7" />
        )))}
        <text x={cols[0] + PW / 2} y={yMain + 50} textAnchor="middle" fontSize={Math.min(10.5, (PW + 12) / (array.length * 0.55))} fill="#555">{array}</text>
        {wire(cols[0] + PW, cols[1])}

        <SldBox x={cols[1]} y={boxY} w={BW} h={BH} title={L("Separator +\nsiguranțe DC", "DC isolator +\nfuses")} sub={`gPV ${eng.fuse} A, ${eng.dcV} V`} sub2="IEC 60947-3" />
        <line x1={cols[1] + BW / 2} y1={boxY + BH} x2={cols[1] + BW / 2} y2={boxY + BH + 16} stroke="#14211b" strokeWidth="1.1" />
        <text x={cols[1] + BW / 2} y={boxY + BH + 28} textAnchor="middle" fontSize="10.5" fill="#555">SPD T2 DC</text>
        {wire(cols[1] + BW, cols[2])}

        <SldBox x={cols[2]} y={boxY} w={BW} h={BH} title={`${invBrand} ${L("invertor", "inverter")}`} sub={`${invKw} kW, ${phases === 3 ? "3~" : "1~"}, MPPT`} sub2="SR EN 50549-1, LoM" />
        {batt && (
          <>
            <line x1={cols[2] + BW / 2} y1={boxY + BH} x2={cols[2] + BW / 2} y2={yMain + 64} stroke="#14211b" strokeWidth="1.3" />
            <SldBox x={cols[2]} y={yMain + 64} w={BW} h={BH} title={L("Baterie", "Battery")} sub={`${fmtQTY(battKwh, docLang)} kWh, ${fmtQTY(battVdc, docLang)} V DC`} sub2="BMS, IEC 62619" />
          </>
        )}
        {wire(cols[2] + BW, cols[3])}

        <SldBox x={cols[3]} y={boxY} w={BW} h={BH} title={L(`Disjunctor${mcb ? " C" + mcb : ""} +\nRCD tip B`, `MCB${mcb ? " C" + mcb : ""} +\nRCD type B`)} sub={mcb ? `${phases === 3 ? "4P" : "2P"}${eng.rcd ? ", 30 mA" : ""}` : L("după proiect", "per the project")} sub2="IEC 62423, SPD T2 AC" />
        {wire(cols[3] + BW, cols[4])}

        <SldBox x={cols[4]} y={boxY} w={BW} h={BH} title={L("Contor\nbidirecțional", "Bidirectional\nmeter")} sub={L("4 cadrane, clasa 1", "4-quadrant, class 1")} sub2="SR EN 50470" />
        {wire(cols[4] + BW, gcx - 22)}

        <circle cx={gcx} cy={yMain} r="22" fill="#fff" stroke="#14211b" strokeWidth="1.3" />
        <path d={`M${gcx - 14} ${yMain} q 7 -10 14 0 q 7 10 14 0`} fill="none" stroke="#14211b" strokeWidth="1.2" />
        <text x={gcx} y={yMain + 40} textAnchor="middle" fontSize="10.5" fill="#555">{L("Rețea 0,4 kV", "Grid 0.4 kV")}</text>
        <text x={gcx} y={yMain - 32} textAnchor="middle" fontSize="10.5" fill="#3D6B8E" fontWeight="700">POD</text>
        <line x1={cols[4] + BW + 4} y1={yMain - 26} x2={cols[4] + BW + 4} y2={yMain + 26} stroke="#3D6B8E" strokeWidth="1" strokeDasharray="3 3" />

        <line x1={cols[3] + BW / 2} y1={boxY + BH} x2={cols[3] + BW / 2} y2={H - 24} stroke="#14211b" strokeWidth="1.1" />
        <line x1={cols[3] + BW / 2 - 16} y1={H - 24} x2={cols[3] + BW / 2 + 16} y2={H - 24} stroke="#14211b" strokeWidth="1.6" />
        <line x1={cols[3] + BW / 2 - 10} y1={H - 19} x2={cols[3] + BW / 2 + 10} y2={H - 19} stroke="#14211b" strokeWidth="1.3" />
        <line x1={cols[3] + BW / 2 - 5} y1={H - 14} x2={cols[3] + BW / 2 + 5} y2={H - 14} stroke="#14211b" strokeWidth="1" />
        <text x={cols[3] + BW / 2 + 26} y={H - 15} fontSize="10.5" fill="#555">PE 16 mm², TN-S</text>
      </svg>
    </div>
  );
}
