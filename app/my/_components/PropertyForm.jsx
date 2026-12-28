"use client";
// app/my/_components/PropertyForm.jsx: adding or changing a property. The server checks every field again (lib/my/validate.js) and names each
// problem by its field; the database checks the shapes a third time. Nothing here is required but a name and a type: a yearly consumption that
// is not known stays empty, because the product never invents one.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api, errorKey } from "./api.js";
import useHydrated, { useKeepEarlyTyping } from "./useHydrated.js";

const CATEGORIES = ["residential", "business", "farm", "commercial"];
const TILTS = [10, 20, 35, 45];
const DIRS = [[0, "dir_0"], [-45, "dir_m45"], [45, "dir_45"], [-90, "dir_m90"], [90, "dir_90"], [180, "dir_180"]];
const SOURCES = ["user_entered", "from_bills", "from_analysis"];
const OPERATORS = ["premier", "rednord", "other"];
const DAYTIME = ["away", "mixed", "home"];
const FIELD_ID = { name: "pf-name", category: "pf-category", location: "pf-location", annualKwh: "pf-kwh", roofAngle: "pf-tilt", roofAspect: "pf-dir", operator: "pf-operator", daytimeUse: "pf-daytime", solarKwp: "pf-solar", inverterKw: "pf-inverter", batteryKwh: "pf-battery" };

export default function PropertyForm({ copy: c, property = null, cancelHref }) {
  const router = useRouter();
  const ch = (property && property.characteristics) || {};
  const eq = (property && property.equipment) || {};
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [kwh, setKwh] = useState(property && property.annual_kwh != null ? String(property.annual_kwh) : "");
  const formRef = useRef(null);
  // inert until the page is interactive: a submit before that would be the browser posting the form itself, with the address and figures in the URL
  const ready = useHydrated();
  // the one field drawn from state: what was typed into it while the page loaded stays (the others are read from the form when it is sent)
  const kwhRef = useRef(null);
  useKeepEarlyTyping(kwhRef, setKwh);
  const tilts = ch.roofAngle != null && !TILTS.includes(ch.roofAngle) ? [...TILTS, ch.roofAngle].sort((a, b) => a - b) : TILTS;
  const dirs = ch.roofAspect != null && !DIRS.some(([v]) => v === ch.roofAspect) ? [...DIRS, [ch.roofAspect, null]] : DIRS;

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(formRef.current);
    const text = (k) => String(f.get(k) || "").trim();
    const body = {
      name: text("name"), category: text("category"), location: text("location"), annualKwh: text("annualKwh"), consumptionSource: text("consumptionSource"),
      roofAngle: text("roofAngle"), roofAspect: text("roofAspect"), operator: text("operator"), daytimeUse: text("daytimeUse"),
      solarKwp: text("solarKwp"), inverterKw: text("inverterKw"), batteryKwh: text("batteryKwh"), evCharger: f.get("evCharger") === "on", heatPump: f.get("heatPump") === "on",
    };
    setBusy(true); setErrors({}); setMsg("");
    const r = property ? await api("PATCH", `/api/my/properties/${property.id}`, body) : await api("POST", "/api/my/properties", body);
    if (r.ok) {
      const id = property ? property.id : r.body && r.body.id;
      router.push(`/my/properties/${id}`);
      router.refresh();
      return;
    }
    setBusy(false);
    if (r.status === 400 && r.body && r.body.fields) {
      setErrors(r.body.fields);
      const first = Object.keys(r.body.fields).map((k) => FIELD_ID[k]).filter(Boolean)[0];
      const el = first && document.getElementById(first);
      if (el) el.focus();
      return;
    }
    setMsg(r.status === 409 && r.body && r.body.error === "limit_reached" ? c.pr_limit : c[errorKey(r)]);
  }

  const err = (k) => (errors[k] ? c["fe_" + errors[k]] || c.fe_invalid : "");
  const inv = (k) => (errors[k] ? "true" : "false");
  const sel = (id, name, value, children, key) => (
    <select className="inp sel" id={id} name={name} defaultValue={value == null ? "" : String(value)} aria-invalid={inv(key)} aria-describedby={`${id}-e`}>{children}</select>
  );

  return (
    <form ref={formRef} className="stack-lg" onSubmit={submit} noValidate>
      <div className="form-sec">
        <div className="form-grid">
          <label className="field wide">
            <span>{c.pf_name}</span>
            <input className="inp" id="pf-name" name="name" defaultValue={property ? property.name : ""} placeholder={c.pf_name_ph} maxLength={80} required aria-invalid={inv("name")} aria-describedby="pf-name-e" />
            <span className="ferr" id="pf-name-e">{err("name")}</span>
          </label>
          <label className="field">
            <span>{c.pf_category}</span>
            {sel("pf-category", "category", property ? property.category : "residential", CATEGORIES.map((k) => <option key={k} value={k}>{c["cat_" + k]}</option>), "category")}
            <span className="ferr" id="pf-category-e">{err("category")}</span>
          </label>
          <label className="field">
            <span>{c.pf_location}</span>
            <input className="inp" id="pf-location" name="location" defaultValue={property && property.location_text ? property.location_text : ""} maxLength={200} autoComplete="street-address" aria-invalid={inv("location")} aria-describedby="pf-location-e" />
            <small>{c.pf_location_hint}</small>
            <span className="ferr" id="pf-location-e">{err("location")}</span>
          </label>
        </div>
      </div>

      <div className="form-sec">
        <h2 className="h3">{c.pd_energy}</h2>
        <div className="form-grid">
          <label className="field">
            <span>{c.pf_kwh}</span>
            <input ref={kwhRef} className="inp" id="pf-kwh" name="annualKwh" inputMode="decimal" value={kwh} onChange={(e) => setKwh(e.target.value)} aria-invalid={inv("annualKwh")} aria-describedby="pf-kwh-e" />
            <small>{c.pf_kwh_hint}</small>
            <span className="ferr" id="pf-kwh-e">{err("annualKwh")}</span>
          </label>
          {kwh.trim() ? (
            <label className="field">
              <span>{c.pf_kwh_src}</span>
              <select className="inp sel" id="pf-src" name="consumptionSource" defaultValue={(property && property.consumption_source) || "user_entered"}>
                {SOURCES.map((k) => <option key={k} value={k}>{c["src_" + k]}</option>)}
              </select>
            </label>
          ) : null}
        </div>
      </div>

      <div className="form-sec">
        <h2 className="h3">{c.pf_roof}</h2>
        <div className="form-grid">
          <label className="field">
            <span>{c.pf_tilt}</span>
            {sel("pf-tilt", "roofAngle", ch.roofAngle, [<option key="" value="">{c.pf_unknown}</option>, ...tilts.map((v) => <option key={v} value={v}>{c["tilt_" + v] || `${v}°`}</option>)], "roofAngle")}
            <span className="ferr" id="pf-tilt-e">{err("roofAngle")}</span>
          </label>
          <label className="field">
            <span>{c.pf_dir}</span>
            {sel("pf-dir", "roofAspect", ch.roofAspect, [<option key="" value="">{c.pf_unknown}</option>, ...dirs.map(([v, k]) => <option key={v} value={v}>{k ? c[k] : `${v}°`}</option>)], "roofAspect")}
            <span className="ferr" id="pf-dir-e">{err("roofAspect")}</span>
          </label>
          <label className="field">
            <span>{c.pf_operator}</span>
            {sel("pf-operator", "operator", ch.operator, [<option key="" value="">{c.pf_unknown}</option>, ...OPERATORS.map((k) => <option key={k} value={k}>{c["op_" + k]}</option>)], "operator")}
            <span className="ferr" id="pf-operator-e">{err("operator")}</span>
          </label>
          <label className="field">
            <span>{c.pf_daytime}</span>
            {sel("pf-daytime", "daytimeUse", ch.daytimeUse, [<option key="" value="">{c.pf_unknown}</option>, ...DAYTIME.map((k) => <option key={k} value={k}>{c["day_" + k]}</option>)], "daytimeUse")}
            <span className="ferr" id="pf-daytime-e">{err("daytimeUse")}</span>
          </label>
        </div>
      </div>

      <div className="form-sec">
        <h2 className="h3">{c.pf_equip}</h2>
        <div className="form-grid">
          {[["pf-solar", "solarKwp", "pf_solar", eq.solarKwp], ["pf-inverter", "inverterKw", "pf_inverter", eq.inverterKw], ["pf-battery", "batteryKwh", "pf_battery", eq.batteryKwh]].map(([id, name, key, v]) => (
            <label className="field" key={id}>
              <span>{c[key]}</span>
              <input className="inp" id={id} name={name} inputMode="decimal" defaultValue={v == null ? "" : String(v)} aria-invalid={inv(name)} aria-describedby={`${id}-e`} />
              <span className="ferr" id={`${id}-e`}>{err(name)}</span>
            </label>
          ))}
          <div className="field" style={{ alignContent: "end", gap: 14 }}>
            <label className="chk"><input type="checkbox" name="evCharger" defaultChecked={!!eq.evCharger} /><span>{c.pf_ev}</span></label>
            <label className="chk"><input type="checkbox" name="heatPump" defaultChecked={!!eq.heatPump} /><span>{c.pf_heatpump}</span></label>
          </div>
        </div>
      </div>

      <p className="msg" role="alert">{msg}</p>
      <div className="form-bar">
        <button className="btn btn-green btn-lg" type="submit" disabled={busy || !ready}>{busy ? c.working : property ? c.pf_update : c.pf_create}</button>
        <a className="btn btn-ghost btn-lg" href={cancelHref}>{c.cancel}</a>
      </div>
    </form>
  );
}
