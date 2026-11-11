// app/my/properties/new/page.jsx: adding a property.
import { requireMy, myContext } from "../../../../lib/my/server.js";
import { tFor, pick } from "../../../../lib/my/copy.js";
import { PATHS } from "../../../../lib/my/paths.js";
import Shell, { PageHead } from "../../_components/Shell.jsx";
import PropertyForm from "../../_components/PropertyForm.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("pf_new_h") + " | VoltMira" };
}

export default async function NewPropertyPage() {
  const ctx = await requireMy(PATHS.newProperty);
  const t = tFor(ctx.lang);
  return (
    <Shell ctx={ctx} t={t} active="properties">
      <PageHead eyebrow={t("nav_properties")} title={t("pf_new_h")} lead={t("pd_note")} />
      <PropertyForm copy={pick(ctx.lang, "pf_*", "fe_*", "dir_*", "tilt_*", "op_*", "day_*", "cat_*", "src_*", "err_*", "pd_energy", "pr_limit", "cancel", "working")} cancelHref={PATHS.properties} />
    </Shell>
  );
}
