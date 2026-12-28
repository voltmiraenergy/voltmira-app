"use client";
// app/(app)/catalog/CompareModal.jsx: 2 or 3 products of one kind side by side.
//
// The rows are lib/catalogCompare.js's, written by the same formatRowValue() as the product's own window, so the two can
// never disagree. The best cell of a row is marked by bestIndex(): an objective lowest or highest figure (lowest price,
// highest efficiency, longest warranty), never a "recommended" pick.
//
// Its look is its own (.cat-cmp-*): it used to borrow classes from components/DesignSuggestions.jsx, whose styles only
// load on the quote's page, so here the title, the button and every cell stood glued together.
import { productImage, placeholderImage } from "../../../lib/catalogImages.js";
import { compareRows, bestIndex, formatRowValue } from "../../../lib/catalogCompare.js";
import { t } from "../../../lib/i18n.js";
import AppPortal from "../../../components/AppPortal.jsx";

function CompareModalSheet({ items, lang, onClose }) {
  if (!items || items.length < 2) return null;
  const rows = compareRows(items[0].kind, lang);
  // grouped as on the product's card (ProductCard.jsx): "€1.234" in Romanian
  const eur = (n) => "€" + Math.round(n).toLocaleString({ ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "en-IE");
  const prices = items.map((p) => Number(p.price ?? p.eurPerKw) || 0);
  const bestPrice = bestIndex(prices, false);

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal cat-cmp-modal" role="dialog" aria-modal="true" aria-label={t("cat_cmp_title", lang)} onClick={(e) => e.stopPropagation()}>
        <div className="cat-cmp-head">
          <h3>{t("cat_cmp_title", lang)}</h3>
          <button type="button" className="btn ghost sm" onClick={onClose}>{t("cat_det_close", lang)}</button>
        </div>

        <div className="cat-cmp-wrap">
          <table className="cat-cmp-table" style={{ "--n": items.length }}><tbody>
            <tr className="cat-cmp-top">
              <th>{t("cat_cmp_param", lang)}</th>
              {items.map((p) => (
                <th key={p.id}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img className="cat-cmp-img" src={productImage(p)} alt="" width={160} height={110}
                    onError={(e) => { e.currentTarget.onerror = null; e.currentTarget.src = placeholderImage(p); }} />
                  <span className="cat-brand">{p.brand}</span>
                  <b>{p.model}</b>
                </th>
              ))}
            </tr>
            <tr>
              <td>{t("cat_field_price", lang)}</td>
              {items.map((p, i) => <td key={p.id} className={i === bestPrice ? "cat-cmp-best" : ""}>{eur(prices[i])}</td>)}
            </tr>
            {rows.map((r) => {
              const best = bestIndex(items.map((p) => r.get(p)), r.higherIsBetter);
              return (
                <tr key={r.key}>
                  <td>{r.label}</td>
                  {items.map((p, i) => <td key={p.id} className={i === best ? "cat-cmp-best" : ""}>{formatRowValue(r, p, lang)}</td>)}
                </tr>
              );
            })}
          </tbody></table>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .app .modal.cat-cmp-modal{width:min(760px,100%)}
        .app .cat-cmp-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px}
        .app .cat-cmp-head h3{margin:0;font-size:18px;font-weight:700;letter-spacing:-.01em}
        .cat-cmp-wrap{container:cmp / inline-size}
        .cat-cmp-table{width:100%;table-layout:fixed;border-collapse:collapse;font-size:13.5px;font-variant-numeric:tabular-nums}
        .app .cat-cmp-table th,.app .cat-cmp-table td{padding:9px 12px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top;overflow-wrap:anywhere}
        .app .cat-cmp-table tr:last-child td{border-bottom:0}
        .app .cat-cmp-table td:first-child,.app .cat-cmp-table th:first-child{width:30%;padding-left:0;color:var(--muted);overflow-wrap:break-word}
        .app .cat-cmp-table th:first-child{vertical-align:bottom;font-size:12.5px;font-weight:600}
        .cat-cmp-top b{display:block;font-size:13.5px;font-weight:700;line-height:1.35;font-variant-numeric:normal}
        .cat-cmp-top .cat-brand{display:block}
        .cat-cmp-img{display:block;width:100%;max-width:120px;height:auto;aspect-ratio:16/11;object-fit:cover;margin-bottom:8px;
          border:1px solid var(--line);background:var(--paper)}
        .app .cat-cmp-table .cat-cmp-best{font-weight:700;color:var(--green);background:var(--green-tint)}
        /* a phone: each figure's name takes its own line, so the products share the whole width */
        @container cmp (max-width:520px){
          .cat-cmp-table,.cat-cmp-table tbody{display:block}
          .cat-cmp-table tr{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:2px 8px;padding:10px 0;border-bottom:1px solid var(--line)}
          .cat-cmp-table tr:last-child{border-bottom:0}
          .app .cat-cmp-table th,.app .cat-cmp-table td{display:block;padding:2px 0;border:0;font-size:13px}
          .app .cat-cmp-table td:first-child{grid-column:1/-1;width:auto;font-size:12.5px}
          .app .cat-cmp-table th:first-child{display:none}
          .app .cat-cmp-table .cat-cmp-best{justify-self:start;padding:2px 6px;margin-left:-6px}
        }
      ` }} />
    </div>
  );
}

/** Drawn at the app root (components/AppPortal.jsx), so no animated section can trap it. */
export default function CompareModal(props) {
  return <AppPortal><CompareModalSheet {...props} /></AppPortal>;
}
