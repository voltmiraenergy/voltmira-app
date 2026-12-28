"use client";
// app/(app)/projects/[id]/LegalDocsModal.jsx — five documents:
//   "contract"      — a VoltMira-authored service-contract template (editable
//                      text), exported as a CLEAN server-rendered PDF — see
//                      downloadCleanPdf() below.
//   "racordare"      — Premier Energy Distribution's OWN real prosumer
//                      connection-request PDF
//                      (public/legal/cerere-ar-prosumator-premier-energy.pdf),
//                      filled with this project's real data server-side
//                      (lib/racordarePdf.js, served by
//                      app/api/projects/[id]/racordare-pdf/route.js) — not
//                      retyped, not editable here: a real downloaded PDF, MD only.
//   "commissioning"  — "Act de dare în exploatare": a VoltMira-authored
//                      handover/commissioning attestation, same editable-
//                      template status as the contract — real installer
//                      practice, no official government form exists for it.
//   "diagram"        — a real single-line electrical diagram
//                      (components/SingleLineDiagram.jsx), drawn from the
//                      SAME designCheck()/stringInputs() numbers the editor's
//                      own design-check card already shows.
//   "annex"          — the technical annex an operator may ask for beside the
//                      application (components/TechnicalAnnex.jsx), from the
//                      offer's own equipment and the grid file's details.
//
// Export: contract/commissioning/diagram all used window.print() until a
// client asked why a downloaded contract carried a browser-stamped header
// (page title, URL) and footer (URL again + the exact print date/time) —
// Chrome/Edge add that to any window.print() output unless "Headers and
// footers" is unchecked by hand, which nobody thinks to do. Same fix already
// used for the Studio documents and the proposal PDF: render the exact same
// content server-side with headless Chromium (displayHeaderFooter:false) via
// the existing /api/studio/pdf endpoint instead of the browser's own print
// dialog — see downloadCleanPdf(). "racordare" was already a real generated
// PDF (lib/racordarePdf.js) and never had this problem.
import { useEffect, useRef, useState } from "react";
import { emptyText, emptyName } from "../../../../lib/emptyValue.js";
import { createPortal } from "react-dom";
import { buildServiceContract, buildCommissioningAct, docLocale } from "../../../../lib/legalDocs.js";
import { t } from "../../../../lib/i18n.js";
import { ft } from "../../../../lib/feeText.js";
import { openPaperwork } from "../../../../lib/feeActions.js";
import { dec } from "../../../../lib/decimals.js";
import { kwUnit, kwhUnit } from "../../../p/[code]/text.js";
import SingleLineDiagram from "../../../../components/SingleLineDiagram.jsx";
import TechnicalAnnex, { annexReady } from "../../../../components/TechnicalAnnex.jsx";
import PaperText from "../../../../components/PaperText.jsx";
import { paperCss } from "../../../../lib/paperText.js";
import { OPERATORS, suggestOperator } from "../../../../lib/mdGrid.js";
import { gridFor } from "../../../../lib/gridFile.js";
import { clientDocState } from "../../../../lib/clientDocActions.js";
import ClientDocShare from "./ClientDocShare.jsx";

// Renders its children into a node directly under <body>, isolated from the
// rest of the app — this is also the exact node downloadCleanPdf() reads
// outerHTML from, and the true fallback target if the server render below
// ever fails and window.print() runs instead (print CSS hides every OTHER
// direct child of body, so only this prints, once, regardless of the real
// page's own height behind the modal).
function PrintPortal({ children }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) return null;
  return createPortal(<div className="ld-print-portal">{children}</div>, document.body);
}

// Grabs the currently-rendered document node, posts its markup to the same
// clean-PDF renderer Studio's downloadStudioDoc() uses, and downloads the
// result — no browser print dialog involved, so no browser-stamped header/
// footer. Falls back to window.print() only if the server render fails, so
// the button always produces something.
async function downloadCleanPdf(nodeRef, filename, title, { kind = null, project = null } = {}) {
  const node = nodeRef.current;
  if (!node) { window.print(); return false; }
  // .ld-print-doc styles the contract and the act (lib/paperText.js paperCss); .sld- is
  // SingleLineDiagram's own scoped styling (components/SingleLineDiagram.jsx)
  // — either may be what's actually inside the node, depending on docType.
  let css = "";
  for (const ss of document.styleSheets) {
    let rules; try { rules = ss.cssRules; } catch { continue; }
    for (const r of rules) {
      if (r.selectorText && /\.ld-print-doc|\.sld-|\.annex-/.test(r.selectorText)) css += r.cssText + "\n";
    }
  }
  try {
    const res = await fetch("/api/studio/pdf", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ html: node.outerHTML, css, title, filename, kind, project }),
    });
    // a won job whose fee is overdue (lib/jobFees.js): the payment, not the print dialog
    if (res.status === 402) {
      const j = await res.json().catch(() => ({}));
      window.dispatchEvent(new Event(j.error === "not_signed" ? "vm-sign-needed" : "vm-fee-locked"));
      return false;
    }
    if (!res.ok) throw new Error("pdf_" + res.status);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = /\.pdf$/i.test(filename) ? filename : filename + ".pdf";
    document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
    return true;
  } catch {
    window.print();
    return false;
  }
}

export default function LegalDocsModal({ lang, onClose, company, project, initialTab = "contract", feeLocked: lockedAtOpen = false, signNeeded: signAtOpen = false, docsNote = false }) {
  // what the server says when a document is opened (lib/feeActions.js openPaperwork): it can lock what the page
  // thought was open (a statement gone overdue meanwhile, the job no longer signed)
  const [serverLock, setServerLock] = useState(null);
  const signNeeded = signAtOpen || serverLock === "not_signed";
  const feeLocked = lockedAtOpen || signNeeded || serverLock === "job_fee_due" || serverLock === "needs_idno" || serverLock === "needs_kw";
  const isMd = project.market === "MD";
  // the body is written in the language of the market's law (lib/legalDocs.js)
  const locale = docLocale(project.market);
  const uk = locale === "uk";
  // initialTab lets the Documents page deep-link straight to one document.
  const [docType, setDocType] = useState(() =>
    ["contract", "commissioning", "diagram", "annex"].includes(initialTab) || (initialTab === "racordare" && isMd) ? initialTab : "contract"); // "contract" | "racordare" | "commissioning" | "diagram" | "annex"
  const contractTemplate = () => buildServiceContract({
    companyLegalName: company.legal_name || company.name, companyRegNo: company.reg_no,
    companyAddress: company.legal_address, companyIban: company.iban,
    clientName: project.clientName, clientAddress: project.address,
    systemKw: project.kw, price: project.price, currency: project.currency || "EUR",
    templateOverride: company.contract_template_override, locale,
  });
  const commissioningTemplate = () => buildCommissioningAct({
    companyLegalName: company.legal_name || company.name, companyRegNo: company.reg_no,
    clientName: project.clientName, clientAddress: project.address,
    systemKw: project.kw, hasBattery: !!project.batt, battKwh: project.battKwh,
    warrantyYears: company.install_warranty_years,
    templateOverride: company.commissioning_template_override, locale,
  });
  const [contractText, setContractText] = useState(contractTemplate);
  const [commissioningText, setCommissioningText] = useState(commissioningTemplate);

  // what is on the client's own page (lib/clientDocActions.js): a document put there opens as the client has it, so
  // an update starts from that text and never from a fresh template; unless the installer already typed here
  const [shared, setShared] = useState(null);
  const typed = useRef({ contract: false, commissioning: false });
  useEffect(() => {
    if (!project.id) return;
    let live = true;
    clientDocState(project.id).then((r) => {
      if (!live || !r?.ok) return;
      setShared(r);
      if (r.docs.contract && !typed.current.contract) setContractText(r.docs.contract.text);
      if (r.docs.commissioning && !typed.current.commissioning) setCommissioningText(r.docs.commissioning.text);
    }).catch(() => {});
    return () => { live = false; };
  }, [project.id]);
  const shareFor = (kind) => (shared ? { migrated: shared.migrated, doc: shared.docs?.[kind] || null } : null);
  const onShared = (kind) => (doc) => setShared((s) => (s ? { ...s, docs: { ...s.docs, [kind]: doc } } : s));

  // Two operators, two real forms: RED Nord for Bălți and the north, Premier
  // Energy elsewhere. Starts on the one the quote's grid file chose, else the
  // one its address suggests (lib/mdGrid.js); the installer can switch.
  const [op, setOp] = useState(() => (OPERATORS[project.gridOperator] ? project.gridOperator : suggestOperator([project.address, project.title].filter(Boolean).join(", "))));
  const racordareUrl = project.id ? `/api/projects/${project.id}/racordare-pdf?op=${op}` : null;

  // One ref shared by all three exported doc types — PrintPortal always
  // renders exactly one of them at a time (matching docType), so a single
  // stable node is all downloadCleanPdf() ever needs to read from.
  const printRef = useRef(null);
  const [exporting, setExporting] = useState(false);
  const clientSlug = (project.clientName || "client").trim() || "client";
  async function handleExport(filename, title) {
    if (exporting) return;
    setExporting(true);
    try { await downloadCleanPdf(printRef, filename, title, { kind: docType, project: project.id }); }
    finally { setExporting(false); }
  }

  // each document opened is recorded on the job's fee: the first one decides that the client giving up no longer
  // cancels it (lib/jobFees.js feeOnLost)
  useEffect(() => {
    if (lockedAtOpen || signAtOpen || !project.id || !["contract", "commissioning", "diagram", "annex"].includes(docType)) return;
    let live = true;
    openPaperwork(project.id, docType).then((r) => { if (live && r && !r.ok && ["not_signed", "job_fee_due", "needs_idno", "needs_kw"].includes(r.error)) setServerLock(r.error); }).catch(() => {});
    return () => { live = false; };
  }, [docType, project.id, lockedAtOpen, signAtOpen]);

  const TABS = [
    { id: "contract", label: t("ld_tab_contract", lang), show: true },
    { id: "racordare", label: t("ld_tab_racordare", lang), show: isMd },
    { id: "commissioning", label: t("ld_tab_commissioning", lang), show: true },
    { id: "diagram", label: t("ld_tab_diagram", lang), show: true },
    { id: "annex", label: t("ld_tab_annex", lang), show: true },
  ];
  // the annex is addressed to the operator the grid file chose, else the one the address suggests
  const grid = gridFor(project.market);
  const gridOp = grid?.operators?.[project.gridOperator] || grid?.operators?.[grid.suggest([project.address, project.title].filter(Boolean).join(", "))];
  const annex = docType === "annex" && <TechnicalAnnex locale={locale} company={company.legal_name || company.name || ""} operator={gridOp?.name || ""} project={project} />;

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal ld-modal" onClick={(e) => e.stopPropagation()}>
        <h4>{t("ld_title", lang)}</h4>

        {/* the documents are for a signed job (lib/jobFees.js jobAccess): mark it signed first */}
        {signNeeded && (
          <div className="ld-warn ld-locked" role="status">
            <b>{ft("sign_docs_h", lang)}</b> {ft("sign_docs_p", lang)}{" "}
            <button type="button" className="btn amber sm" onClick={() => { onClose(); window.dispatchEvent(new Event("vm-sign-needed")); }}>{ft("sign_go", lang)}</button>
          </div>
        )}
        {!signNeeded && docsNote && !feeLocked && <p className="ld-warn" role="note">{ft("docs_note", lang)}</p>}

        {/* a signed job whose statement is overdue: the documents wait on it (lib/jobFees.js); the fee card shows the statement */}
        {feeLocked && !signNeeded && (
          <div className="ld-warn ld-locked" role="status">
            <b>{ft("gate_h", lang)}</b> {ft("locked_short", lang)}{" "}
            <button type="button" className="btn amber sm" onClick={() => { onClose(); window.dispatchEvent(new Event("vm-fee-locked")); }}>{ft("statement_open", lang)}</button>
          </div>
        )}

        {!feeLocked && <div className="ld-tabs">
          {TABS.filter((tb) => tb.show).map((tb) => (
            <button key={tb.id} type="button" className={"ld-tab" + (docType === tb.id ? " on" : "")}
              onClick={() => setDocType(tb.id)}>{tb.label}</button>
          ))}
        </div>}

        {!feeLocked && docType === "contract" && (
          <>
            <div className="ld-warn"><b>{t("ld_warn_title", lang)}</b> {t("ld_warn_body", lang)}</div>
            <label className="ld-label" htmlFor="ld-text">{t("ld_preview_label", lang)}</label>
            <textarea id="ld-text" className="ld-textarea" value={contractText} onChange={(e) => { typed.current.contract = true; setContractText(e.target.value); }} spellCheck={false} />
            <ClientDocShare projectId={project.id} kind="contract" text={contractText} lang={lang} shared={shareFor("contract")}
              onShared={onShared("contract")} onTemplate={() => { typed.current.contract = true; setContractText(contractTemplate()); }} />
            <div className="ld-foot">
              <button type="button" className="btn ghost" onClick={onClose}>{t("cat_det_close", lang)}</button>
              <button type="button" className="btn primary" disabled={exporting}
                onClick={() => handleExport(`${uk ? "dogovir-poslug" : "contract-servicii"}-${clientSlug}`, t("ld_tab_contract", lang))}>
                {exporting ? t("ld_exporting", lang) : t("ld_export", lang)}
              </button>
            </div>
          </>
        )}

        {!feeLocked && docType === "racordare" && (
          <>
            <div className="ld-op" role="radiogroup" aria-label={t("gf_operator", lang)}>
              {Object.values(OPERATORS).map((o) => (
                <button key={o.id} type="button" role="radio" aria-checked={op === o.id}
                  className={"ld-tab" + (op === o.id ? " on" : "")} onClick={() => setOp(o.id)}>{o.short}</button>
              ))}
            </div>
            <div className="ld-warn"><b>{t("ld_warn_title", lang)}</b> {t(op === "rednord" ? "ld_racordare_source_rn" : "ld_racordare_source", lang)}</div>
            <div className="ld-rec-card">
              <div className="ld-rec-row"><span>{t("ld_rec_name", lang)}</span><b>{project.clientName || emptyName(lang)}</b></div>
              <div className="ld-rec-row"><span>{t("ld_rec_address", lang)}</span><b>{project.address || emptyText(lang)}</b></div>
              <div className="ld-rec-row"><span>{t("ld_rec_kw", lang)}</span><b>{project.kw ? `${dec(project.kw, 1, lang)} ${kwUnit(lang)}` : emptyText(lang)}</b></div>
              {project.batt && (
                <div className="ld-rec-row"><span>{t("ld_rec_batt", lang)}</span><b>{project.battKwh ? `${dec(project.battKwh, 1, lang)} ${kwhUnit(lang)}` : emptyText(lang)}</b></div>
              )}
            </div>
            <p className="ld-rec-note">{t("ld_rec_blank_note", lang)}</p>
            <div className="ld-foot">
              <button type="button" className="btn ghost" onClick={onClose}>{t("cat_det_close", lang)}</button>
              <a className="btn primary" href={racordareUrl || "#"} target="_blank" rel="noopener noreferrer"
                aria-disabled={!racordareUrl} onClick={(e) => { if (!racordareUrl) e.preventDefault(); }}>
                {t("ld_rec_download", lang)}
              </a>
            </div>
          </>
        )}

        {!feeLocked && docType === "commissioning" && (
          <>
            <div className="ld-warn"><b>{t("ld_warn_title", lang)}</b> {t("ld_commissioning_note", lang)}</div>
            <label className="ld-label" htmlFor="ld-text">{t("ld_preview_label", lang)}</label>
            <textarea id="ld-text" className="ld-textarea" value={commissioningText} onChange={(e) => { typed.current.commissioning = true; setCommissioningText(e.target.value); }} spellCheck={false} />
            <ClientDocShare projectId={project.id} kind="commissioning" text={commissioningText} lang={lang} shared={shareFor("commissioning")}
              onShared={onShared("commissioning")} onTemplate={() => { typed.current.commissioning = true; setCommissioningText(commissioningTemplate()); }} />
            <div className="ld-foot">
              <button type="button" className="btn ghost" onClick={onClose}>{t("cat_det_close", lang)}</button>
              <button type="button" className="btn primary" disabled={exporting}
                onClick={() => handleExport(`${uk ? "akt-vvedennia-v-ekspluatatsiiu" : "act-dare-exploatare"}-${clientSlug}`, t("ld_tab_commissioning", lang))}>
                {exporting ? t("ld_exporting", lang) : t("ld_export", lang)}
              </button>
            </div>
          </>
        )}

        {!feeLocked && docType === "diagram" && (
          <>
            <div className="ld-warn"><b>{t("ld_warn_title", lang)}</b> {t("ld_diagram_note", lang)}</div>
            <SingleLineDiagram lang={lang} bom={project.bom} kw={project.kw} battKwh={project.battKwh}
              hasBattery={!!project.batt} phases={undefined} market={project.market} roof={project.roof || null}
              projectTitle={project.clientName} projectAddress={project.address} />
            <div className="ld-foot">
              <button type="button" className="btn ghost" onClick={onClose}>{t("cat_det_close", lang)}</button>
              <button type="button" className="btn primary" disabled={exporting}
                onClick={() => handleExport(`schema-monofilara-${clientSlug}`, t("ld_tab_diagram", lang))}>
                {exporting ? t("ld_exporting", lang) : t("ld_export", lang)}
              </button>
            </div>
          </>
        )}

        {!feeLocked && docType === "annex" && (
          <>
            <div className="ld-warn"><b>{t("ld_warn_title", lang)}</b> {t("ld_annex_note", lang)}{!annexReady(project.bom) && ` ${t("ld_annex_missing", lang)}`}</div>
            <div className="ld-sheet" tabIndex={0} role="group" aria-label={t("ld_tab_annex", lang)}>{annex}</div>
            <div className="ld-foot">
              <button type="button" className="btn ghost" onClick={onClose}>{t("cat_det_close", lang)}</button>
              <button type="button" className="btn primary" disabled={exporting}
                onClick={() => handleExport(`${uk ? "tekhnichnyi-dodatok" : "anexa-tehnica"}-${clientSlug}`, t("ld_tab_annex", lang))}>
                {exporting ? t("ld_exporting", lang) : t("ld_export", lang)}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Printed/exported exactly once, regardless of what's behind the
          modal — see the file header comment on why this replaced the old
          visibility/position trick. Also the exact node downloadCleanPdf()
          reads from: one stable ref, since only one doc type renders here
          at a time. */}
      <PrintPortal>
        <div ref={printRef} className="ld-doc">
          {docType === "contract" && <div className="ld-print-doc"><PaperText text={contractText} /></div>}
          {docType === "commissioning" && <div className="ld-print-doc"><PaperText text={commissioningText} /></div>}
          {annex}
          {docType === "diagram" && (
            <SingleLineDiagram lang={lang} bom={project.bom} kw={project.kw} battKwh={project.battKwh}
              hasBattery={!!project.batt} phases={undefined} market={project.market} roof={project.roof || null}
              projectTitle={project.clientName} projectAddress={project.address} />
          )}
        </div>
      </PrintPortal>

      <style dangerouslySetInnerHTML={{ __html: `
        .ld-modal{width:min(760px,100%)}
        .ld-tabs{display:flex;gap:2px;background:var(--paper);border:1px solid var(--line);border-radius:calc(var(--btn-r,6px) + 2px);padding:3px;margin:12px 0;flex-wrap:wrap}
        .ld-op{display:flex;gap:2px;background:var(--paper);border:1px solid var(--line);border-radius:calc(var(--btn-r,6px) + 2px);padding:3px;margin:0 0 12px;max-width:380px}
        .ld-tab{flex:1;min-width:120px;padding:9px;font-family:inherit;font-size:13px;font-weight:600;color:var(--muted);
          background:none;border:none;border-radius:var(--btn-r,6px);cursor:pointer;transition:background .14s,color .14s}
        .ld-tab.on{background:var(--paper-2);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
        .ld-warn{display:flex;gap:9px;font-size:12.5px;line-height:1.5;color:var(--amber-ink);background:var(--amber-tint,#FBF0DC);
          border:1px solid color-mix(in srgb,var(--amber) 45%,transparent);border-radius:var(--screen-radius,6px);padding:11px 13px;margin-bottom:14px}
        /* the warning's own words are one sentence with a bold start, not two columns */
        .ld-warn:not(.ld-locked){display:block}
        .ld-label{display:block;font-size:12.5px;font-weight:700;letter-spacing:0;
          color:var(--muted);margin-bottom:6px}
        .app .ld-textarea{width:100%;height:340px;padding:14px;border:1px solid var(--line);border-radius:var(--btn-r,6px);
          font-family:ui-monospace,Consolas,monospace;font-size:12.5px;line-height:1.55;color:var(--ink);
          background:var(--paper-2);resize:vertical}
        .ld-rec-card{border:1px solid var(--line);border-radius:var(--screen-radius,6px);overflow:hidden;margin-bottom:10px}
        .ld-rec-row{display:flex;justify-content:space-between;gap:12px;padding:10px 14px;font-size:13px;border-bottom:1px solid var(--line)}
        .ld-rec-row:last-child{border-bottom:none}
        .ld-rec-row span{color:var(--muted)}
        .ld-rec-note{font-size:12px;color:var(--muted);line-height:1.5;margin:0 0 16px}
        .ld-foot{display:flex;justify-content:flex-end;gap:8px;margin-top:16px}
        .ld-share{display:grid;gap:8px;margin-top:12px;padding:12px 14px;border:1px solid var(--line);border-radius:var(--screen-radius,6px);background:var(--paper)}
        .ld-share-t{display:grid;gap:2px;font-size:12.5px;line-height:1.5;color:var(--muted)}
        .ld-share-t b{font-size:13px;color:var(--ink)}
        .ld-share-b{display:flex;gap:8px;flex-wrap:wrap}
        .ld-share-msg{margin:0;font-size:12.5px;font-weight:600}
        .ld-share-msg.ok{color:var(--green)}
        .ld-share-msg.bad{color:var(--amber-ink)}
        .ld-foot a.btn[aria-disabled="true"]{opacity:.5;pointer-events:none}
        .ld-print-portal{display:none}
        ${paperCss(".ld-print-doc")}
        @media print{
          body > *:not(.ld-print-portal){display:none !important}
          .ld-print-portal{display:block !important;padding:24px}
        }
      ` }} />
    </div>
  );
}
