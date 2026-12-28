"use client";
// components/BomCard.jsx — the bill of materials, finally reachable from the
// offer itself.
//
// The `projects.bom` column and its migration have existed since add-quote-bom.sql,
// and lib/quoteInput.js documents exactly what it is for — "the installer's
// equipment cost, shown in the editor as a margin figure (quote price −
// materials)" — but no editor UI ever shipped, so the column stayed empty and
// the catalog the page already loads went unused.
//
// Two sources, one list:
//  · the company's own catalog (the `products` table behind /catalog)
//  · the supplier database (lib/supplierCatalog.js), so an installer who hasn't
//    filled their catalog yet can still build a real BOM — the same SKUs the
//    /catalog browser imports from.
//
// Auto-fill sizes a whole system for the current kW/battery in one click:
// modules to cover the array, a phase-matched inverter, an LFP battery near the
// target capacity, and mounting per kWp.
import { useMemo, useState } from "react";
import NumInput from "./NumInput.jsx";
import {
  LISTED_PRODUCTS, recommendInverter, recommendBattery, recommendPanel,
  findMount, DEFAULT_IDS, autoBom,
} from "../lib/supplierCatalog.js";
import { bomTotal, kindLabel, localSpec } from "../lib/quoteAnalysis.js";

const t3 = (lang, ro, en, ru, uk) => (lang === "en" ? en : lang === "ru" ? ru : lang === "uk" ? (uk ?? en) : ro);

// autoBom itself now lives in lib/supplierCatalog.js (pure, no React) so a
// server action can size a lead's first draft without importing a "use client"
// component. Re-exported here so nothing that already imports it from this
// file needs to change.
export { autoBom };

/**
 * @param {Array}  bom       current lines
 * @param {(b:Array)=>void} onChange
 * @param {Array}  catalog   the company's own `products` rows
 * @param {number} kw, battKwh   for auto-fill
 * @param {number} quotePrice    the quote's gross price, for the margin figure
 * @param {(e:number)=>string} money
 */
// materialsOnly: the offer editor's System step (Batch 14) shows the materials' total and the warning here, and the price and the
// margin once, in its summary; Studio and the other hosts keep the three lines.
export default function BomCard({
  lang, bom = [], onChange, catalog = [], kw = 0, battKwh = 0, quotePrice = 0, money, className = "card", materialsOnly = false, title = null, lead = null,
}) {
  const [picking, setPicking] = useState(null); // null | "own" | "supplier"
  const [q, setQ] = useState("");

  const materials = useMemo(() => bomTotal(bom), [bom]);
  const margin = quotePrice - materials;
  const marginPct = quotePrice > 0 ? (margin / quotePrice) * 100 : 0;

  // Lines from the company's own catalog carry productId, which is what ties a
  // quote back to inventory: /catalog counts committed units per productId and
  // deducts them from stock once the deal is won. Without it that whole feature
  // is inert — it reads a field the BOM never wrote.
  //
  // Cost basis is the purchase price when the installer has set one; a product
  // that only has a list price falls back to it, which is what happened for
  // every product before add-product-cost.sql existed.
  const ownRows = useMemo(() => (catalog || []).map((r) => ({
    key: "own-" + r.id, productId: r.id,
    kind: r.kind || "other", brand: r.brand || "", model: r.model || "",
    spec: r.spec || "", unit_price: Number(r.cost_price) > 0 ? Number(r.cost_price) : (Number(r.unit_price) || 0),
    meta: r.track_stock ? `${r.stock ?? 0} ${t3(lang, "în stoc", "in stock", "в наличии", "у наявності")}` : "",
  })), [catalog, lang]);

  // No distributor and no stock count here: the ones in lib/supplierCatalog.js are examples (the catalog's browser says so), and beside
  // a real quote "240 in stock" read as fact. The note above the list says what the prices are.
  const supplierRows = useMemo(() => LISTED_PRODUCTS.map((p) => ({
    key: "sup-" + p.id, kind: p.kind, brand: p.brand, model: p.model, spec: p.specString,
    unit_price: Number(p.price ?? p.eurPerKw) || 0,
  })), []);

  const pool = picking === "own" ? ownRows : supplierRows;
  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? pool.filter((r) => `${r.brand} ${r.model} ${r.spec} ${kindLabel(r.kind, lang)}`.toLowerCase().includes(needle))
    : pool;

  const setLine = (i, patch) => onChange(bom.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const addLine = (r) => {
    onChange([...bom, {
      kind: r.kind, brand: r.brand, model: r.model, spec: r.spec,
      qty: 1, unit_price: r.unit_price, source: picking,
      // only own-catalog rows have one; supplier SKUs aren't your stock
      ...(r.productId ? { productId: r.productId } : {}),
    }]);
    setPicking(null); setQ("");
  };

  return (
    <section id="bom" className={className}>
      <div className="bom-head">
        <h3 style={{ margin: 0, flex: 1 }}>{title || t3(lang, "Echipament & deviz", "Equipment & bill of materials", "Оборудование и смета", "Обладнання та специфікація")}</h3>
        {bom.length > 0 && (
          <button type="button" className="btn ghost sm" onClick={() => { if (bom.length < 2 || window.confirm(t3(lang, "Ștergi toate rândurile din deviz?", "Remove every line of the bill of materials?", "Удалить все строки сметы?", "Видалити всі рядки специфікації?"))) onChange([]); }}>
            {t3(lang, "golește", "clear", "очистить", "очистити")}
          </button>
        )}
      </div>
      <p className="bom-lead">
        {lead || t3(lang,
          "Ce intră în sistem și ce te costă lucrarea, la prețurile tale. Nu schimbă prețul din ofertă (îl stabilești în pasul Preț). Arată marja: prețul ofertei minus costurile tale.",
          "What goes into the system and what the job costs you, at your prices. It doesn't change the offer price (you set that in the Price step). It shows the margin: the offer price minus your costs.",
          "Что входит в систему и во что вам обходится работа, по вашим ценам. Цена предложения не меняется (её задаёте в шаге «Цена»). Зато видна маржа: цена минус ваши затраты.", "Що входить у систему і скільки вам коштує робота, за вашими цінами. Ціна пропозиції не змінюється (її задаєте в кроці «Ціна»). Натомість видно маржу: ціна мінус ваші витрати.")}
      </p>

      {bom.length === 0 && (
        <div className="bom-empty">
          {t3(lang, "Niciun articol încă.", "No items yet.", "Пока пусто.", "Поки порожньо.")}
        </div>
      )}

      {bom.length > 0 && (
        <div className="bom-table" role="table">
          {bom.map((l, i) => (
            <div className="bom-row" role="row" key={i}>
              {/* The product name gets the full width: a model like
                  "Hi-MO 9 LR7-72HGD" wrapped to four lines when it shared a
                  grid row with the number inputs in the narrow inputs column. */}
              <div className="bom-desc">
                <b>{l.brand} {l.model}</b>
                <span>{kindLabel(l.kind, lang)}{l.spec ? `, ${localSpec(l.spec, lang)}` : ""}</span>
              </div>
              <div className="bom-nums">
                <NumInput className="input bom-qty" min="0" step="0.1" value={l.qty}
                  aria-label={t3(lang, "cantitate", "quantity", "количество", "кількість")}
                  onValue={(v) => setLine(i, { qty: v })} />
                <span className="bom-op">×</span>
                {/* The price is in euros whatever the offer is written in: the total beside it is shown in the
                    offer's currency, so a price typed in lei read as euros made margins about 20 times off. */}
                <NumInput className="input bom-price" min="0" step="1" value={l.unit_price}
                  aria-label={t3(lang, "preț unitar, în euro", "unit price, in euros", "цена за единицу, в евро", "ціна за одиницю, в євро")}
                  onValue={(v) => setLine(i, { unit_price: v })} />
                <span className="bom-cur" title={t3(lang, "Prețul unitar se introduce în euro", "Enter the unit price in euros", "Цена вводится в евро", "Ціна вводиться в євро")}>€</span>
                <b className="bom-total">{money((Number(l.qty) || 0) * (Number(l.unit_price) || 0))}</b>
                <button type="button" className="bom-del" aria-label={t3(lang, "șterge", "remove", "удалить", "видалити")}
                  onClick={() => onChange(bom.filter((_, j) => j !== i))}>✕</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="bom-acts">
        <button type="button" className="btn ghost sm" onClick={() => { setPicking(picking === "supplier" ? null : "supplier"); setQ(""); }}>
          {t3(lang, "+ din lista de echipamente", "+ from the equipment list", "+ из списка оборудования", "+ зі списку обладнання")}
        </button>
        <button type="button" className="btn ghost sm" disabled={ownRows.length === 0}
          onClick={() => { setPicking(picking === "own" ? null : "own"); setQ(""); }}>
          {ownRows.length
            ? t3(lang, `+ din catalogul meu (${ownRows.length})`, `+ from my catalog (${ownRows.length})`, `+ из моего каталога (${ownRows.length})`, `+ з мого каталогу (${ownRows.length})`)
            : t3(lang, "catalogul meu e gol", "my catalog is empty", "мой каталог пуст", "мій каталог порожній")}
        </button>
        {ownRows.length > 0 && (
          <button type="button" className="btn ghost sm" onClick={() => { setPicking(picking === "own" ? null : "own"); setQ(""); }}>
            {t3(lang, `+ din catalogul meu (${ownRows.length})`, `+ from my catalog (${ownRows.length})`, `+ из моего каталога (${ownRows.length})`, `+ з мого каталогу (${ownRows.length})`)}
          </button>
        )}
        {/* labour, transport and paperwork: a cost of the job, so the margin is real; the client's offer never lists it */}
        {!bom.some((l) => l.kind === "labour") && (
          <button type="button" className="btn ghost sm"
            onClick={() => onChange([...bom, { kind: "labour", brand: "", model: t3(lang, "Manoperă, transport și acte", "Labour, transport and paperwork", "Работа, доставка и документы", "Робота, доставка та документи"), spec: "", qty: 1, unit_price: 0 }])}>
            {t3(lang, "+ manoperă, transport și acte", "+ labour, transport and paperwork", "+ работа, доставка и документы", "+ робота, доставка та документи")}
          </button>
        )}
        {/* auto-fill replaces the equipment, never the labour line the installer typed */}
        <button type="button" className="btn ghost sm" disabled={!(kw > 0)}
          onClick={() => onChange([...autoBom(kw, battKwh), ...bom.filter((l) => l.kind === "labour")])}>
          {t3(lang, "⚡ completează automat", "⚡ auto-fill", "⚡ заполнить автоматически", "⚡ заповнити автоматично")}
        </button>
      </div>

      {picking && (
        <div className="bom-picker">
          <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)}
            placeholder={t3(lang, "caută brand, model sau tip…", "search brand, model or type…", "поиск бренда, модели или типа…", "пошук бренду, моделі або типу…")} />
          {picking === "supplier" && (
            <p className="bom-pick-note">
              {t3(lang,
                "Prețurile de aici sunt orientative. După ce alegi un produs, scrie prețul tău de achiziție.",
                "The prices here are indicative. After you pick a product, type in what it costs you.",
                "Цены здесь ориентировочные. Выбрав товар, впишите свою закупочную цену.",
                "Ціни тут орієнтовні. Вибравши товар, впишіть свою закупівельну ціну.")}
            </p>
          )}
          <div className="bom-pick-list">
            {filtered.map((r) => (
              <button type="button" key={r.key} className="bom-pick" onClick={() => addLine(r)}>
                <span className="bp-main">{r.brand} {r.model}</span>
                <span className="bp-spec">{kindLabel(r.kind, lang)}{r.spec ? `, ${localSpec(r.spec, lang)}` : ""}</span>
                {r.meta && <span className="bp-meta">{r.meta}</span>}
                <b className="bp-price">{money(r.unit_price)}</b>
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="bom-empty">{t3(lang, "nicio potrivire", "no matches", "нет совпадений", "немає збігів")}</div>
            )}
          </div>
        </div>
      )}

      {bom.length > 0 && (
        <div className="bom-sum">
          <div className="bom-sum-row"><span>{bom.some((l) => l.kind === "labour") ? t3(lang, "Costurile tale", "Your costs", "Ваши затраты", "Ваші витрати") : t3(lang, "Materiale", "Materials", "Материалы", "Матеріали")}</span><b>{money(materials)}</b></div>
          {/* prices are typed in euros and the totals shown in the offer's currency: the rate between them, said out loud */}
          {money?.local && money.rate > 0 && (() => {
            const r = `${money.rate.toLocaleString(lang === "en" ? "en-GB" : lang === "ru" ? "ru-RU" : lang === "uk" ? "uk-UA" : "ro-RO", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${money.unit}`;
            return <div className="bom-sum-note">{t3(lang, `Prețurile se introduc în €, socotite la 1 € = ${r}.`, `Prices are typed in €, counted at 1 € = ${r}.`, `Цены вводятся в €, пересчёт по курсу 1 € = ${r}.`, `Ціни вводяться в €, перерахунок за курсом 1 € = ${r}.`)}</div>;
          })()}
          {!materialsOnly && <>
            <div className="bom-sum-row"><span>{t3(lang, "Preț ofertă", "Quote price", "Цена предложения", "Ціна пропозиції")}</span><b>{money(quotePrice)}</b></div>
            <div className={"bom-sum-row margin" + (margin < 0 ? " neg" : "")}>
              <span>{t3(lang, "Marjă brută", "Gross margin", "Валовая маржа", "Валова маржа")}</span>
              <b>{money(margin)} <em>{marginPct.toFixed(0)}%</em></b>
            </div>
          </>}
          {materialsOnly && <div className="bom-sum-note">{t3(lang, "Prețul ofertei și marja ta sunt în capul paginii.", "The offer price and your margin are at the top of the page.", "Цена предложения и ваша маржа вверху страницы.", "Ціна пропозиції та ваша маржа вгорі сторінки.")}</div>}
          {margin < 0 && (
            <div className="bom-warn">
              {t3(lang,
                "Materialele costă mai mult decât prețul din ofertă: manopera și transportul nu sunt încă acoperite.",
                "Materials cost more than the quoted price: labour and transport aren't covered yet.",
                "Материалы дороже цены предложения: работа и доставка ещё не покрыты.", "Матеріали дорожчі за ціну пропозиції: роботу й доставку ще не покрито.")}
            </div>
          )}
        </div>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        .bom-head{display:flex;align-items:center;gap:10px}
        .bom-lead{font-size:12.5px;color:var(--muted);margin:6px 0 14px;max-width:68ch;line-height:1.55}
        .bom-empty{font-size:12.5px;color:var(--muted);padding:12px;text-align:center;
          background:var(--paper);border:1px dashed var(--line);border-radius:0}
        .bom-table{display:grid}
        .bom-row{display:grid;gap:6px;padding:10px 0;border-bottom:1px solid var(--line)}
        .bom-row:first-child{padding-top:0}
        .bom-desc b{display:block;font-size:13px;font-weight:600;color:var(--ink);line-height:1.35}
        .bom-desc span{display:block;font-size:11px;color:var(--muted);margin-top:1px}
        .bom-nums{display:flex;align-items:center;gap:7px}
        .bom-cur{font-size:12.5px;font-weight:700;color:var(--muted);margin-left:-3px}
        .bom-row .input{padding:6px 8px;font-size:12.5px;text-align:right;width:62px;flex:none}
        .bom-row .bom-price{width:76px}
        .bom-op{font-size:12px;color:var(--muted)}
        .bom-total{margin-left:auto;font-size:13.5px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--ink)}
        .bom-del{border:0;background:none;color:var(--muted);cursor:pointer;font-size:13px;padding:4px;border-radius:var(--btn-r,6px);flex:none}
        .bom-del:hover{background:var(--red-tint,var(--amber-tint));color:var(--red,#B4472F)}
        .bom-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
        .bom-picker{margin-top:10px;background:var(--paper);border:1px solid var(--line);border-radius:0;padding:9px}
        .bom-pick-note{margin:8px 2px 0;font-size:12px;line-height:1.5;color:var(--muted)}
        .bom-pick-list{margin-top:8px;max-height:280px;overflow-y:auto;display:grid;gap:3px}
        .bom-pick{display:grid;grid-template-columns:1fr auto;grid-template-areas:"main price" "spec price" "meta price";
          gap:0 10px;text-align:left;border:0;background:none;cursor:pointer;padding:8px 10px;border-radius:var(--btn-r,6px);width:100%}
        .bom-pick:hover{background:var(--green-tint)}
        .bp-main{grid-area:main;font-size:13px;font-weight:600;color:var(--ink)}
        .bp-spec{grid-area:spec;font-size:11px;color:var(--muted)}
        .bp-meta{grid-area:meta;font-size:10.5px;color:var(--muted);opacity:.85}
        .bp-price{grid-area:price;align-self:center;font-size:13px;font-weight:700;color:var(--ink);font-variant-numeric:tabular-nums}
        .bom-sum{margin-top:14px;padding-top:12px;border-top:1px solid var(--line);display:grid;gap:6px}
        .bom-sum-row{display:flex;justify-content:space-between;align-items:baseline;font-size:13px;color:var(--muted)}
        .bom-sum-row b{color:var(--ink);font-variant-numeric:tabular-nums}
        .bom-sum-row.margin{font-weight:600}
        .bom-sum-row.margin b{color:var(--green);font-size:16px}
        .bom-sum-row.margin b em{font-style:normal;font-size:11.5px;color:var(--muted);margin-left:5px}
        .bom-sum-row.margin.neg b{color:var(--red)}
        .bom-sum-note{font-size:12px;color:var(--muted)}
        .bom-warn{font-size:12px;line-height:1.5;color:var(--red);background:var(--amber-tint);border-radius:0;padding:9px 11px}
      ` }} />
    </section>
  );
}
