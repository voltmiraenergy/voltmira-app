"use client";
// components/TechnicalAnnex.jsx — the technical annex a grid operator may ask for beside the application: who applies and where,
// the system's figures, the single-line diagram, the equipment and the interface protection. It came from the Atelier, which kept
// its own copy of the job; here every figure is the offer's own: the design check (lib/designCheck.js), the diagram the
// documents window already draws (components/SingleLineDiagram.jsx) and the applicant's details from the grid file
// (lib/gridDetails.js). What nobody filled in says it is missing (lib/emptyValue.js); nothing is guessed on a paper that goes
// to an operator, so with no panel or inverter in the offer their electrical figures are left out.
import SingleLineDiagram from "./SingleLineDiagram.jsx";
import { designCheck, stringInputs } from "../lib/designCheck.js";
import { acBreakerA } from "../lib/bosEstimate.js";
import { bomLineText } from "../lib/quoteAnalysis.js";
import { gridApplicant } from "../lib/gridDetails.js";
import { protectionRows } from "../lib/gridProtection.js";
import { emptyText } from "../lib/emptyValue.js";
import { dec } from "../lib/decimals.js";
import { at } from "../lib/annexText.js";

const STD = { panel: "IEC 61215, IEC 61730", inverter: "IEC 62109, SR EN 50549-1", battery: "IEC 62619" };

export default function TechnicalAnnex({ locale = "ro", company = "", operator = "", project }) {
  const A = (k, v) => at(k, locale, v);
  const none = emptyText(locale);
  const bom = (Array.isArray(project.bom) ? project.bom : []).filter((l) => l && Number(l.qty) > 0);
  const battKwh = project.batt ? Number(project.battKwh) || 0 : 0;
  const d = designCheck({ bom, kw: project.kw, battKwh, market: project.market, roof: project.roof || null });
  const known = { panel: !!d.fromBom?.panel, inverter: !!d.fromBom?.inverter && d.acChecked !== false };
  const who = gridApplicant(project.gridDetails, { client_name: project.clientName, address: project.address });
  const num = (v, n) => dec(v, n, locale);
  const qty = (v) => num(v, Number.isInteger(Math.round(v * 100) / 100) ? 0 : 1);
  const line = (kind) => bom.filter((l) => l.kind === kind).map((l) => `${Number(l.qty)} × ${bomLineText(l, locale)}`).join("; ");
  const lengths = known.panel && known.inverter && !d.mixed ? stringInputs(d).flatMap((r) => r.lengths || []) : [];
  const breaker = known.inverter && !d.mixed ? acBreakerA(d.acKw / Math.max(1, d.nInv), d.ph) : null;
  const parts = bom.filter((l) => ["panel", "inverter", "battery", "mounting"].includes(l.kind));
  const prot = locale === "ro" ? protectionRows("ro") : [];
  const kv = (k, v) => <tr><th>{k}</th><td>{v || none}</td></tr>;
  return (
    <div className="annex-doc">
      <p className="annex-co">{[company, new Date().toLocaleDateString(locale === "uk" ? "uk-UA" : "ro-RO")].filter(Boolean).join(", ")}</p>
      <h1>{A("title")}</h1>
      {operator && <p className="annex-sub">{A("to", { op: operator })}</p>}

      <h2>{A("ident")}</h2>
      <table><tbody>
        {kv(A("applicant"), who.name)}
        {kv(A("site"), who.siteAddress)}
        {kv(A("cadastral"), who.cadastral)}
        {kv(A("nlc"), who.nlc)}
        {kv(A("contracted"), who.contractedKw ? `${qty(who.contractedKw)} kW` : "")}
        {kv(A("installer"), company)}
        <tr><th>{A("licence")}</th><td><span className="annex-fill" /></td></tr>
      </tbody></table>

      <h2>{A("system")}</h2>
      <table><tbody>
        {kv(A("dc"), known.panel ? `${num(d.dcKw, 2)} kWp` : Number(project.kw) > 0 ? `${num(Number(project.kw), 2)} kWp` : "")}
        {kv(A("ac"), known.inverter ? `${qty(d.acKw)} kW, ${d.ph === 3 ? "3~ 400 V" : "1~ 230 V"}` : "")}
        {kv(A("panels"), line("panel"))}
        {kv(A("inverter"), line("inverter"))}
        {battKwh > 0 && kv(A("battery"), line("battery") || `${qty(battKwh)} kWh`)}
        {kv(A("strings"), lengths.length ? lengths.join(" + ") : "")}
        {kv(A("voc", { t: num(d.coldT, 0) }), known.panel && lengths.length && d.vString > 0 ? `${num(d.vString, 0)} V` : "")}
        {kv(A("isc"), known.panel && d.panel?.isc ? `${num(d.panel.isc, 1)} A` : "")}
        {kv(A("breaker"), breaker ? `${d.nInv > 1 ? `${d.nInv} × ` : ""}${breaker} A` : "")}
      </tbody></table>

      <h2>{A("diagram")}</h2>
      <SingleLineDiagram bare lang={locale} bom={bom} kw={project.kw} battKwh={battKwh} hasBattery={!!project.batt} market={project.market} roof={project.roof || null} />

      {parts.length > 0 && <>
        <h2>{A("equipment")}</h2>
        <table>
          <thead><tr><th>{A("c_name")}</th><th>{A("c_qty")}</th><th>{A("c_std")}</th></tr></thead>
          <tbody>{parts.map((l, i) => <tr key={i}><td>{bomLineText(l, locale)}</td><td>{Number(l.qty)}</td><td>{STD[l.kind] || ""}</td></tr>)}</tbody>
        </table>
      </>}

      {prot.length > 0 && <div className="annex-keep">
        <h2>{A("prot")}</h2>
        <p className="annex-sub">{A("prot_p")}</p>
        <table>
          <thead><tr><th>{A("p_fn")}</th><th>{A("p_set")}</th><th>{A("p_time")}</th></tr></thead>
          <tbody>{prot.map((r) => <tr key={r.fn}><td>{r.fn}</td><td>{r.set}</td><td>{r.time}</td></tr>)}</tbody>
        </table>
      </div>}

      <div className="annex-keep">
        <p className="annex-sub">{A("note")}</p>
        <div className="annex-sign"><div>{A("sign_inst")}</div><div>{A("sign_app")}</div></div>
      </div>
      <style dangerouslySetInnerHTML={{ __html: ANNEX_CSS }} />
    </div>
  );
}

/** Has the offer the equipment the annex describes? */
export const annexReady = (bom) => ["panel", "inverter"].every((k) => (Array.isArray(bom) ? bom : []).some((l) => l?.kind === k && Number(l.qty) > 0));

// a printed sheet: its own fixed colours, never the app's light or dark ones
const ANNEX_CSS = `
.annex-doc{background:#fff;color:#142A21;font-size:12px;line-height:1.45;font-family:Inter,system-ui,sans-serif}
.annex-doc .annex-co{margin:0 0 8px;font-weight:700;color:#1E6B4E}
.annex-doc h1{margin:0 0 4px;font-size:18px;line-height:1.25;color:#142A21}
.annex-doc h2{margin:18px 0 6px;font-size:13px;color:#142A21;break-after:avoid}
.annex-doc .annex-sub{margin:0 0 6px;color:#5A675F}
.annex-doc table{width:100%;border-collapse:collapse;margin:0}
.annex-doc tr{break-inside:avoid}
.annex-doc th,.annex-doc td{padding:5px 6px;border-bottom:1px solid #E3E1D6;text-align:left;vertical-align:top;font-size:11.5px;color:#142A21;overflow-wrap:anywhere}
.annex-doc tbody th{width:40%;font-weight:500;color:#5A675F}
.annex-doc thead th{font-weight:600;background:#F3F2EC}
.annex-doc .annex-fill{display:inline-block;width:180px;height:14px;border-bottom:1px solid #8A938D}
.annex-doc .annex-keep{break-inside:avoid;margin-top:16px}
.annex-doc .annex-sign{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:52px}
.annex-doc .annex-sign div{border-top:1px solid #8A938D;padding-top:6px;color:#5A675F;font-size:11px}
.annex-doc .sld-wrap{padding:8px 0;border:0;break-inside:avoid}
.ld-sheet{max-height:min(54vh,560px);overflow:auto;border:1px solid var(--line);background:#fff}
.ld-sheet .annex-doc{padding:20px}
`;
