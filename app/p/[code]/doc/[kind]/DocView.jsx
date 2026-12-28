// app/p/[code]/doc/[kind]/DocView.jsx — what the client sees of a document the installer put on their page
// (page.jsx loads it, lib/clientDocServer.js): the installer's name or logo and the way back to the offer, the
// document's name, who put it there and when, the Word download, then the text word for word as the installer has it, set as a
// paper (components/PaperText.jsx).
import { ppt } from "../../text.js";
import { dayName } from "../../../../../lib/payText.js";
import PaperText from "../../../../../components/PaperText.jsx";
import { paperCss } from "../../../../../lib/paperText.js";

/** @param {{ doc: { text: string, at: string|null, company: string, logoUrl: string|null, lang: string }, code: string, kind: string }} p */
export default function DocView({ doc: d, code, kind }) {
  const { lang } = d;
  return (
    <main className="pp" lang={lang}>
      <div className="pp-wrap pp-cdoc">
        <header className="pp-cdoc-head">
          {/* the installer's logo, any size from their storage: a plain image, as on the offer */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {d.logoUrl ? <span className="pp-logo"><img src={d.logoUrl} alt={d.company} /></span> : <span className="pp-cdoc-co">{d.company}</span>}
          <a className="pp-btn pp-btn-text" href={`/p/${code}`}>{ppt("doc_back", lang)}</a>
        </header>
        <div className="pp-cdoc-top">
          <h1 className="pp-h2">{ppt("af_doc_" + kind, lang)}</h1>
          <p className="pp-note">{d.at ? ppt("doc_note", lang, { co: d.company, d: dayName(d.at, lang) }) : ppt("doc_note_nd", lang, { co: d.company })}</p>
          <a className="pp-btn pp-btn-ghost" href={`/p/${code}/doc/${kind}/word`}>{ppt("doc_word", lang)}</a>
        </div>
        {/* the document's own language is the installer's (the market's law), whatever the page's */}
        <article className="pp-card pp-cdoc-body"><style>{paperCss(".pp-cdoc-body .paper")}</style><div className="paper"><PaperText text={d.text} /></div></article>
      </div>
    </main>
  );
}
