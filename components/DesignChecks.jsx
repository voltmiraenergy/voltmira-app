"use client";
// components/DesignChecks.jsx — the engineering checks, as the installer's card.
//
// The maths and the wording both live in lib/designCheck.js, because the
// client's proposal PDF prints these same rows as an engineering annex. This
// file is only the on-screen presentation of them, and of the fixes: each row
// that can be put right carries its fix as a button (2026-12-20), so the card
// is never a list of problems without a way out.
import { useMemo } from "react";
import { designCheck, designCheckRows, designCheckLead, stringInputs } from "../lib/designCheck.js";
import { roofSummaryFor } from "../lib/roofWiring.js";
import { value as regValue } from "@voltmira/engine/equipment";
import { Check, ChevronDown } from "lucide-react";

const t3 = (lang, ro, en, ru, uk) => (lang === "en" ? en : lang === "ru" ? ru : lang === "uk" ? (uk ?? en) : ro);

// "1 panou", "12 panouri", "32 de panouri"; "1 panel", "32 panels"; "1 панель", "32 панели", "45 панелей"
function countOf(n, lang, [one, few, many], [roOne, roMany], [enOne, enMany]) {
  if (lang === "ru" || lang === "uk") {
    const m10 = n % 10, m100 = n % 100;
    return `${n} ${m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many}`;
  }
  if (lang === "en") return `${n} ${n === 1 ? enOne : enMany}`;
  return `${n} ${n === 1 ? roOne : n >= 20 && (n % 100 === 0 || n % 100 >= 20) ? "de " + roMany : roMany}`;
}
const panelsN = (n, lang) => countOf(n, lang, ["панель", "панели", "панелей"], ["panou", "panouri"], ["panel", "panels"]);
const invertersN = (n, lang) => countOf(n, lang, ["инвертор", "инвертора", "инверторов"], ["invertor", "invertoare"], ["inverter", "inverters"]);

// A close model from the register, named with what tells it apart from its sibling (a panel's system voltage, an inverter's power)
function candLabel(e, kind) {
  if (kind === "panel") {
    const v = regValue(e, "maxSystemV");
    return v ? `${e.id}, ${v} V` : e.id;
  }
  return e.rating ? `${e.id}, ${e.rating} kW` : e.id;
}

/**
 * @param {object} props
 * @param {(m:{kind:"panel"|"inverter", brand:string, model:string})=>void} [props.onSetModel]  a close register model confirmed
 * @param {(n:number)=>void} [props.onSetInverterQty]  the quote's inverter count set
 * @param {(n:number)=>void} [props.onSetPanelQty]  the quote's panel count set
 * @param {()=>void} [props.onDesignRoof]  the roof designer opened to design the roof on its own
 * @param {boolean} [props.fold]  when every check passes, the card is one line that opens
 * @param {()=>void} [props.onOpenRoof]  the roof designer opened as it is (when there is no automatic design to offer)
 */
// the reader's decimal mark: "1,20" in Romanian and Russian
const dec2For = (lang) => (x) => (lang === "en" ? x.toFixed(2) : x.toFixed(2).replace(".", ","));

export default function DesignChecks({ lang, bom, kw, battKwh, consKwh, phases, market, siteDesign, onOpenRoof, onDesignRoof, onSetModel, onSetInverterQty, onSetPanelQty, fold = false, className = "card" }) {
  // the strings laid out on the roof, when one is drawn with panels on it (lib/roofWiring.js): the same ones the roof
  // designer, the roof plan, the single-line diagram and the offer show
  const roof = useMemo(() => roofSummaryFor(siteDesign, { bom, kw, market }), [siteDesign, bom, kw, market]);
  const d = useMemo(() => designCheck({ bom, kw, battKwh, consKwh, phases, market, roof }), [bom, kw, battKwh, consKwh, phases, market, roof]);
  const dec2 = dec2For(lang);
  const rows = useMemo(() => designCheckRows(d, { lang, battKwh }), [d, lang, battKwh]);
  // Per-MPPT-input breakdown — "Input A / Input B" — only worth its own table
  // once there's an actual split to show; one string is just the row above.
  // (a roof's strings are always listed: they carry the string numbers the roof plan uses)
  // (with inverters of different models the split per input is not known, so none is shown)
  const inputs = useMemo(() => (!d.mixed && (d.strings > 1 || d.roof) ? stringInputs(d) : []), [d]);

  // a line whose exact model is not in the register but close ones are: the installer says which it is, in one click
  // (the register never guesses: engine/equipment matchEquipment)
  const picks = [
    d.unmatched?.panel && d.match?.panel?.status === "candidates" ? { kind: "panel", line: d.unmatched.panel, cands: d.match.panel.candidates } : null,
    d.unmatched?.inverter && d.match?.inverter?.status === "candidates" ? { kind: "inverter", line: d.unmatched.inverter, cands: d.match.inverter.candidates } : null,
  ].filter((p) => p && p.cands.length);
  const canPick = !!onSetModel && picks.length > 0;
  const lineName = (l) => [l?.brand, l?.model].filter(Boolean).join(" ");

  // a row that could not be run (its equipment is not in the register) is neither passed nor failed
  const allClear = rows.every((r) => r.ok);
  const fix = d.invFix;

  const title = t3(lang, "Verificări de proiectare", "Design checks", "Проверки проекта", "Перевірки проєкту");
  const passed = t3(lang, "Toate verificările trec: sistemul e coerent.", "Every check passes: the design is sound.", "Все проверки пройдены.", "Усі перевірки пройдено: проєкт надійний.");
  const folded = fold && allClear && !canPick, Box = folded ? "details" : "section";

  return (
    <Box className={className + " dc-card" + (folded ? " is-fold" : "")}>
      {folded ? <summary><Check size={18} strokeWidth={2.4} aria-hidden="true" /><span><b>{title}</b><small>{passed}</small></span><ChevronDown size={18} aria-hidden="true" /></summary> : <h3>{title}</h3>}
      <p className="dc-lead">{designCheckLead(d, lang, { pick: canPick })}</p>

      {canPick && picks.map((p) => (
        <div key={p.kind} className="dc-pick" role="group" aria-labelledby={`dc-pick-${p.kind}`}>
          <span className="dc-pick-q" id={`dc-pick-${p.kind}`}>{t3(lang,
            `Care model este ${lineName(p.line)} din deviz?`,
            `Which model is the ${lineName(p.line)} in the quote?`,
            `Какая модель у строки ${lineName(p.line)} в смете?`)}</span>
          <div className="dc-pick-row">
            {p.cands.map((e) => (
              <button key={e.id} type="button" className="dc-pick-btn" onClick={() => onSetModel({ kind: p.kind, brand: e.maker, model: e.id })}>{candLabel(e, p.kind)}</button>
            ))}
          </div>
        </div>
      ))}

      <ul className="dc-list">
        {rows.map((r, i) => (
          <li key={i} className={r.unchecked ? "unchecked" : r.info ? "info" : r.ok ? "ok" : "warn"}>
            <span className="dc-dot" aria-hidden="true">{r.unchecked ? "?" : r.info ? "i" : r.ok ? <Check size={12} strokeWidth={3.2} /> : "!"}</span>
            <div className="dc-body">
              <div className="dc-line"><span className="dc-label">{r.label}</span><b className={r.ok || r.unchecked ? "" : "bad"}>{r.value}</b></div>
              <div className="dc-detail">
                {r.detail}
                {r.note ? <>, <i>{r.note}</i></> : null}
                {r.warn ? <>: <em>{r.warn}</em></> : null}
              </div>
              {/* the inverter too small for its panels: more of the same inverter, or the panels it takes (lib/designCheck.js inverterFix) */}
              {r.fix === "inverter" && fix && (
                <div className="dc-fixes">
                  {fix.count && onSetInverterQty && (
                    <button type="button" className="dc-fix" onClick={() => onSetInverterQty(fix.count)}>
                      {t3(lang, `Pune ${fix.count} × ${fix.name} (DC/AC ${dec2(fix.dcac)})`, `Use ${fix.count} × ${fix.name} (DC/AC ${dec2(fix.dcac)})`, `Поставить ${fix.count} × ${fix.name} (DC/AC ${dec2(fix.dcac)})`)}
                    </button>
                  )}
                  {fix.panels && onSetPanelQty && (
                    <button type="button" className={"dc-fix" + (fix.count && onSetInverterQty ? " alt" : "")} onClick={() => onSetPanelQty(fix.panels.count)}>
                      {fix.count && onSetInverterQty
                        ? t3(lang, `Sau păstrează ${invertersN(d.nInv, lang)}, cu ${panelsN(fix.panels.count, lang)} (DC/AC ${dec2(fix.panels.dcac)})`, `Or keep ${invertersN(d.nInv, lang)}, with ${panelsN(fix.panels.count, lang)} (DC/AC ${dec2(fix.panels.dcac)})`, `Или оставить ${invertersN(d.nInv, lang)} и ${panelsN(fix.panels.count, lang)} (DC/AC ${dec2(fix.panels.dcac)})`)
                        : t3(lang, `Păstrează ${invertersN(d.nInv, lang)}, cu ${panelsN(fix.panels.count, lang)} (DC/AC ${dec2(fix.panels.dcac)})`, `Keep ${invertersN(d.nInv, lang)}, with ${panelsN(fix.panels.count, lang)} (DC/AC ${dec2(fix.panels.dcac)})`, `Оставить ${invertersN(d.nInv, lang)} и ${panelsN(fix.panels.count, lang)} (DC/AC ${dec2(fix.panels.dcac)})`)}
                    </button>
                  )}
                </div>
              )}
              {/* the roof and the quote disagree, or panels are on no string: the roof designed on its own puts it right */}
              {r.fix === "roof" && (onDesignRoof || onOpenRoof) && (
                <div className="dc-fixes">
                  <button type="button" className="dc-fix" onClick={onDesignRoof || onOpenRoof}>
                    {onDesignRoof
                      ? t3(lang, "Proiectează automat acoperișul", "Design the roof for me", "Спроектировать крышу автоматически")
                      : t3(lang, "Deschide proiectarea acoperișului", "Open the roof design", "Открыть проект крыши", "Відкрити проєкт даху")}
                  </button>
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>

      {(inputs.length > 1 || (d.roof && inputs.length > 0)) && (
        <div className="dc-inputs">
          <div className="dc-in-cap">{t3(lang, "Repartizare pe intrări MPPT", "Split across MPPT inputs", "Разбивка по входам MPPT", "Розподіл за входами MPPT")}</div>
          <div className="dc-in-grid" style={{ gridTemplateColumns: `repeat(${Math.min(inputs.length, 4)}, minmax(0, 1fr))` }}>
            {inputs.map((r) => (
              <div key={r.label} className={"dc-in" + (r.ok || !r.checked ? "" : " bad")}>
                <span className="dc-in-label">{t3(lang, "Intrare", "Input", "Вход", "Вхід")} {r.label}</span>
                <b>{r.even === false ? r.lengths.join(" + ") : `${r.strings} × ${r.modulesPerString}`} {t3(lang, "module", "modules", "модулей", "модулів")}</b>
                {r.numbers?.length > 0 && <span className="dc-in-v">{r.numbers.map((n) => "S" + n).join(", ")}</span>}
                {r.vString != null && <span className="dc-in-v">{Math.round(r.vString)} V</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {allClear && !folded && <div className="dc-clear">{passed}</div>}

      {/* scoped under .app: the app's own reset (.app button{border:none;background:none}, AppTheme.jsx) outranks a bare class */}
      <style dangerouslySetInnerHTML={{ __html: `
        .app .dc-lead{font-size:12.5px;color:var(--muted);margin:6px 0 14px;max-width:70ch;line-height:1.55}
        .app .dc-pick{margin:0 0 14px;padding:10px 12px;border:1px solid var(--line);border-radius:0;background:var(--paper,#F5F3ED);display:grid;gap:8px}
        .app .dc-pick-q{font-size:12.5px;font-weight:650;color:var(--ink)}
        .app .dc-pick-row{display:flex;flex-wrap:wrap;gap:8px}
        .app .dc-pick-btn{min-height:40px;padding:0 14px;border-radius:var(--btn-r,6px);border:1px solid var(--amber);background:var(--amber);
          color:var(--on-amber,#142A21);font-size:13px;font-weight:650;font-variant-numeric:tabular-nums}
        .app .dc-pick-btn:hover{background:var(--amber-soft,var(--amber));border-color:var(--amber-soft,var(--amber))}
        .app .dc-list{list-style:none;margin:0;padding:0;display:grid;gap:11px}
        .app .dc-list li{display:flex;gap:10px;align-items:flex-start}
        .app .dc-dot{flex:none;width:18px;height:18px;border-radius:0;display:grid;place-items:center;
          font-size:10px;font-weight:700;margin-top:1px}
        .app .dc-list li.ok .dc-dot{background:var(--green-tint);color:var(--green)}
        .app .dc-list li.warn .dc-dot{background:var(--amber-tint);color:color-mix(in srgb,var(--red) 80%,var(--ink))}
        .app .dc-list li.unchecked .dc-dot,.app .dc-list li.info .dc-dot{background:var(--paper,#F5F3ED);color:var(--muted,#5A675F);font-style:normal}
        .app .dc-list li.info .dc-dot{font-weight:750;font-size:12px}
        .app .dc-list li.unchecked b{color:var(--muted,#5A675F);font-weight:600}
        .app .dc-body{flex:1;min-width:0}
        .app .dc-line{display:flex;gap:10px;align-items:baseline;justify-content:space-between}
        .app .dc-label{font-size:13px;font-weight:600;color:var(--ink)}
        .app .dc-line b{font-size:13px;font-variant-numeric:tabular-nums;color:var(--ink);white-space:nowrap}
        .app .dc-line b.bad{color:var(--red)}
        .app .dc-detail{font-size:11.5px;color:var(--muted);line-height:1.5;margin-top:1px}
        .app .dc-detail em{font-style:normal;color:var(--red)}
        .app .dc-detail i{font-style:normal;color:var(--green)}
        .app .dc-fixes{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
        .app .dc-fix{min-height:40px;padding:0 14px;border-radius:var(--btn-r,6px);border:1px solid var(--amber);background:var(--amber);
          color:var(--on-amber,#142A21);font-size:13px;font-weight:650;cursor:pointer;text-align:left;line-height:1.3}
        .app .dc-fix:hover{background:var(--amber-soft,var(--amber));border-color:var(--amber-soft,var(--amber))}
        .app .dc-fix.alt{background:transparent;border-color:var(--line);color:var(--ink);font-weight:600}
        .app .dc-fix.alt:hover{background:var(--paper,#F5F3ED);border-color:var(--muted,#5A675F)}
        .app .dc-fix:focus-visible,.app .dc-pick-btn:focus-visible{outline:2px solid var(--green);outline-offset:2px}
        .app .dc-clear{margin-top:13px;padding:9px 12px;background:var(--green-tint);color:var(--green);
          border-radius:0;font-size:12.5px;font-weight:600}
        .app .dc-inputs{margin-top:12px}
        .app .dc-in-cap{font-size:12.5px;font-weight:700;letter-spacing:0;color:var(--muted);margin-bottom:6px}
        .app .dc-in-grid{display:grid;gap:8px}
        .app .dc-in{background:var(--paper);border:1px solid var(--line);border-radius:var(--btn-r,6px);padding:9px 11px;
          display:flex;flex-direction:column;gap:2px;min-width:0}
        .app .dc-in.bad{border-color:#E3C0B3;background:var(--amber-tint)}
        .app .dc-in-label{font-size:12.5px;font-weight:700;color:var(--muted);letter-spacing:0}
        .app .dc-in b{font-size:13px;color:var(--ink);font-variant-numeric:tabular-nums}
        .app .dc-in-v{font-size:11px;color:var(--muted)}
        .app .dc-in.bad .dc-in-v{color:color-mix(in srgb,var(--red) 80%,var(--ink));font-weight:600}
        .app .dc-card.is-fold>summary{display:flex;align-items:center;gap:12px;cursor:pointer;list-style:none;color:var(--ink)}
        .app .dc-card.is-fold>summary::-webkit-details-marker{display:none}
        .app .dc-card.is-fold>summary>svg:first-child{flex:none;color:var(--green)}
        .app .dc-card.is-fold>summary>svg:last-child{flex:none;color:var(--muted);transition:transform .18s}
        .app .dc-card.is-fold[open]>summary>svg:last-child{transform:rotate(180deg)}
        .app .dc-card.is-fold>summary span{flex:1;min-width:0;display:grid;gap:1px}
        .app .dc-card.is-fold>summary b{font-size:15px;font-weight:650}
        .app .dc-card.is-fold>summary small{font-size:13px;line-height:1.4;color:var(--muted)}
        .app .dc-card.is-fold>.dc-lead{margin-top:14px}
      ` }} />
    </Box>
  );
}
