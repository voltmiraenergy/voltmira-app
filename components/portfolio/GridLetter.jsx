"use client";
// components/portfolio/GridLetter.jsx: the letter that asks the grid operator
// how much power a point can take, written from the plant (lib/gridLetter.js),
// in a box the user can change, to copy or download for Word. VoltMira sends
// nothing. Changes typed here stay on the page only; when the plant moves on
// under an edited letter, the text is kept and the user is told.
import { useState } from "react";
import { letterParts, letterText, letterBlocks, letterFile, letterOperator, LETTER_LANGS, LETTER_OPERATORS } from "../../lib/gridLetter.js";
import { downloadFile } from "../../lib/download.js";
import { gt } from "../../lib/gridToolsText.js";
import { mdDayKey } from "../../lib/tz.js";

const DOCX = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export default function GridLetter({ id, lang = "en", pl, company = "", queue = null }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(null);
  const [ll, setLl] = useState("ro");
  const [edit, setEdit] = useState(null);           // null | { text, from }: what was typed, and the letter it was typed over
  const [said, setSaid] = useState("");
  const operator = to ?? letterOperator(pl);
  if (!open) {
    return (
      <div className="gr-area gl">
        <h5>{gt("l_h", lang)}</h5>
        <p className="pl-line">{gt("l_p", lang)}</p>
        <button type="button" className="btn sm amber" aria-expanded="false" onClick={() => setOpen(true)}>{gt("l_open", lang)}</button>
      </div>
    );
  }
  const parts = letterParts({ pl, lang: ll, operator, company, queue, today: mdDayKey(Date.now()) });
  const fresh = letterText(parts);
  const text = edit ? edit.text : fresh;
  const stale = edit && edit.from !== fresh;
  async function copy() {
    try { await navigator.clipboard.writeText(text); setSaid("l_copied"); } catch { setSaid("l_copy_no"); }
  }
  async function word() {
    const { buildDocx } = await import("../../lib/docx.js");
    downloadFile(buildDocx(letterBlocks(text), { title: pl.name || "", creator: pl.borrower || company || "" }), DOCX, letterFile(pl.name, ll));
  }
  return (
    <div className="gr-area gl">
      <div className="gq-h">
        <h5>{gt("l_h", lang)}</h5>
        <button type="button" className="btn ghost sm" aria-expanded="true" onClick={() => setOpen(false)}>{gt("l_close", lang)}</button>
      </div>
      <p className="pl-line">{gt("l_p", lang)}</p>
      <div className="gl-set">
        <div className="field">
          <label htmlFor={`gl-to-${id}`}>{gt("l_to", lang)}</label>
          <input id={`gl-to-${id}`} className="input" list={`gl-ops-${id}`} maxLength={120} value={operator} onChange={(e) => setTo(e.target.value)} />
          <datalist id={`gl-ops-${id}`}>{LETTER_OPERATORS.map((o) => <option key={o} value={o} />)}</datalist>
        </div>
        <div className="pk-base" role="group" aria-label={gt("l_lang", lang)}>
          {LETTER_LANGS.map((l) => <button key={l} type="button" className={"btn ghost sm" + (ll === l ? " on" : "")} aria-pressed={ll === l} onClick={() => setLl(l)}>{gt("l_" + l, lang)}</button>)}
        </div>
      </div>
      {stale && (
        <div className="pl-row">
          <p className="pf-warn">{gt("l_stale", lang)}</p>
          <button type="button" className="btn ghost sm" onClick={() => setEdit(null)}>{gt("l_again", lang)}</button>
        </div>
      )}
      <textarea className="input gl-t" lang={ll} aria-label={gt("l_text", lang)} value={text} spellCheck={false}
        onChange={(e) => { setSaid(""); setEdit({ text: e.target.value, from: edit ? edit.from : fresh }); }} />
      {!edit && <small className="pf-hint">{gt("l_miss", lang, { x: parts.missing.map((m) => gt("l_m_" + m, lang)).join(", ") })}</small>}
      <div className="pl-row">
        <button type="button" className="btn primary sm" onClick={word}>{gt("l_word", lang)}</button>
        <button type="button" className="btn ghost sm" onClick={copy}>{gt("l_copy", lang)}</button>
        {said && <small role="status">{gt(said, lang)}</small>}
      </div>
      <small className="pf-hint">{gt("l_keep", lang)}</small>
    </div>
  );
}
