// components/PaperText.jsx: a contract or an act kept as plain text, set as a paper (lib/paperText.js reads the text). The same on the
// client's own page (app/p/[code]/doc/[kind]/DocView.jsx) and in the PDF the installer exports (LegalDocsModal.jsx). The styles come
// from paperCss(), under the wrapper's own class.
import { paperBlocks } from "../lib/paperText.js";

const Side = ({ lines }) => <div>{lines.map((l, i) => (l.rule ? <div key={i} className="pt-rule" /> : <p key={i}>{l.text}</p>))}</div>;

export default function PaperText({ text }) {
  return paperBlocks(text).map((b, i) => {
    if (b.t === "title") return <h2 key={i} className="pt-title">{b.text}</h2>;
    if (b.t === "h") return <h3 key={i} className="pt-h">{b.text}</h3>;
    if (b.t === "kv") return <p key={i} className="pt-kv"><span>{b.k}:</span> <b>{b.v}</b></p>;
    if (b.t === "li") return <p key={i} className="pt-li"><span>{b.mark}</span><span>{b.text}</span></p>;
    if (b.t === "gap") return <div key={i} className="pt-gap" />;
    if (b.t === "sign") return <div key={i} className="pt-sign"><Side lines={b.left} /><Side lines={b.right} /></div>;
    return <p key={i} className={b.t === "meta" ? "pt-meta" : "pt-p"}>{b.text}</p>;
  });
}
