// app/offer-preview/[id]/page.jsx: the installer's preview of a quote's offer, before it is sent or updated, and any
// earlier version as the client was shown it (?v=2). The same view as the client's link (app/p/[code]/OfferView.jsx),
// with a bar on top that says what is shown, opens the PDF, switches versions and takes the installer's own
// introduction. ?print=1 is the sheet the preview PDF is printed from (app/api/projects/[id]/offer-preview-pdf);
// ?phone=1 is the offer without the bar, for the phone beside the editor's steps (steps/ClientPhone.jsx): the one the client has,
// for as long as the quote still says the same.
// Signed-in installers only (proxy.js and lib/proposalPreview.js); never indexed; nothing here is recorded.
import { notFound, redirect } from "next/navigation";
import OfferView from "../../p/[code]/OfferView.jsx";
import "../../p/[code]/proposal.css";
import "./preview.css";
import PreviewBar from "./PreviewBar.jsx";
import { previewData } from "../../../lib/proposalPreview.js";
import { normLang } from "../../../lib/i18n.js";
import { fmtDate } from "../../../lib/tz.js";
import { ovt } from "../../../lib/offerVersionText.js";
import { INTRO_MAX } from "../../../lib/offerIntro.js";
import { supabaseServer } from "../../../lib/supabase.js";

export const dynamic = "force-dynamic";
export const metadata = { title: "VoltMira", robots: { index: false, follow: false, nocache: true } };

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

export default async function OfferPreviewPage(props) {
  const params = await props.params;
  const sp = (await props.searchParams) || {};
  const want = /^\d{1,4}$/.test(String(sp.v || "")) ? Number(sp.v) : null;
  let r = await previewData(params.id, { version: want, asSent: sp.phone === "1" });
  if (r.error === "unauthorized") redirect("/login");
  if (r.error === "not_found") notFound();
  // a signed offer cannot be updated: its preview is the version the client signed
  if (!r.error && r.mode === "draft" && r.accepted && r.history.versions[0]) r = await previewData(params.id, { version: r.history.versions[0].version });
  if (r.error) {
    return (
      <main className="ovp-err">
        <p>{ovt(r.error === "needs_db" ? "err_needs_db" : "err_load", "ro")}</p>
        <a href={`/projects/${params.id}`}>{ovt("prev_back", "ro")}</a>
      </main>
    );
  }

  const lang = normLang(r.data?.company?.lang);
  const draft = r.mode === "draft";
  const vq = draft ? "" : `?v=${r.version}`;
  const pdfHref = `/api/projects/${params.id}/offer-preview-pdf${vq}`;
  const preview = { pdfHref, note: ovt("note_sign", lang), ...(r.code ? {} : { ref: ovt("ref_new", lang) }) };

  if (sp.print === "1" || sp.phone === "1") return <OfferView data={r.data} code={r.code || ""} searchParams={sp} preview={preview} />;

  // the introduction as saved on the quote (the draft shows it; a version shows what it was sent with)
  let introSaved = "", introDb = true;
  if (draft && !r.accepted) {
    const sb = await supabaseServer();
    const { data, error } = await sb.from("projects").select("offer_intro").eq("id", params.id).maybeSingle();
    if (error) introDb = false; else introSaved = data?.offer_intro || "";
  }
  const date = (iso) => fmtDate(new Date(iso), LOCS[lang] || "ro-RO", { day: "numeric", month: "long", year: "numeric" });
  const current = r.history.versions.find((v) => v.current);
  const shown = draft ? null : r.history.versions.find((v) => v.version === r.version);
  const what = draft
    ? (r.code ? ovt("prev_draft", lang, { n: r.version }) : ovt("prev_draft_new", lang))
    : [ovt("prev_version", lang, { n: r.version, d: shown ? date(shown.at) : "" }),
      shown?.accepted ? ovt("prev_signed", lang) : shown?.current ? ovt("prev_current", lang) : ovt("prev_old", lang)].join(" ");

  return (
    <>
      <PreviewBar
        lang={lang} projectId={params.id} what={what} draft={draft} pdfHref={pdfHref}
        versions={[
          ...(r.accepted ? [] : [{ key: "draft", label: ovt("prev_draft_l", lang), href: `/offer-preview/${params.id}`, on: draft }]),
          ...r.history.versions.map((v) => ({ key: "v" + v.version, label: ovt("v_n", lang, { n: v.version }), href: `/offer-preview/${params.id}?v=${v.version}`, on: !draft && v.version === r.version, note: v.accepted ? ovt("hist_accepted", lang) : v.current ? ovt("hist_current", lang) : "" })),
        ]}
        historyMissing={!!r.code && r.history.missing}
        intro={draft && !r.accepted ? { saved: introSaved, db: introDb, max: INTRO_MAX } : null}
        current={current ? current.version : null}
      />
      <OfferView data={r.data} code={r.code || ""} searchParams={sp} preview={preview} />
    </>
  );
}
