"use client";
// components/portfolio/PowerCheck.jsx: the power each paper states, side by
// side, and what does not match (lib/powerCheck.js). For a plant between its
// grid section and its permits (PlantsPanel.jsx), in MW; for a quote inside its
// grid file (GridFile.jsx), in kW.
import { gt } from "../../lib/gridToolsText.js";
import { num as fnum } from "../../lib/portfolioFormat.js";

const NEED = { approval: "p_need", drawing: "p_need_draw", inverters: "p_need_inv", panels: "p_need_pan" };

export default function PowerCheck({ check, lang = "en", unit = "MW", className = "pl-comp", children = null }) {
  const { rows, issues, missing } = check;
  if (!rows.length) return null;
  const f = (v) => (v == null ? "-" : fnum(v, lang, 2));
  const wind = rows.some((r) => r.wind != null);
  const val = (v, u) => `${fnum(v, lang, u ? 2 : 0)}${u ? ` ${u}` : ""}`;
  return (
    <section className={`pc ${className}`} aria-label={gt("p_h", lang)}>
      <h4>{gt("p_h", lang)}</h4>
      {children}
      <div className="pf-scroll">
        <table className="pf-t pc-t">
          <thead><tr><th>{gt("p_c_where", lang)}</th><th className="r">{gt("p_c_dc", lang)}, {unit}p</th>{wind && <th className="r">{gt("p_c_wind", lang)}, {unit}</th>}<th className="r">{gt("p_c_ac", lang)}, {unit}</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}><td>{gt("p_w_" + r.id, lang)}</td><td className="r">{f(r.dc)}</td>{wind && <td className="r">{f(r.wind)}</td>}<td className="r">{f(r.ac)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {issues.length > 0 && <ul>{issues.map((x) => <li key={x.id} className="pf-warn">{gt("p_x_" + x.id, lang, { a: x.a == null ? "" : val(x.a, x.unit), b: x.b == null ? "" : val(x.b, x.unit) })}</li>)}</ul>}
      {!issues.length && (missing.length
        ? <p className="pl-line pf-hint">{gt("p_part", lang, { x: missing.map((m) => gt(NEED[m], lang)).join(", ") })}</p>
        : <p className="pl-line ok">{gt("p_ok", lang)}</p>)}
    </section>
  );
}
