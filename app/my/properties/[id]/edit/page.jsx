// app/my/properties/[id]/edit/page.jsx: changing a property. Another person's id finds nothing (row level security), exactly like an id that does not exist.
import { notFound } from "next/navigation";
import { requireMy, myContext } from "../../../../../lib/my/server.js";
import { tFor, pick } from "../../../../../lib/my/copy.js";
import { cleanId, propertyPath } from "../../../../../lib/my/paths.js";
import * as repo from "../../../../../lib/my/repo.js";
import Shell, { PageHead } from "../../../_components/Shell.jsx";
import PropertyForm from "../../../_components/PropertyForm.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("pf_edit_h") + " | VoltMira" };
}

export default async function EditPropertyPage({ params }) {
  const id = cleanId((await params).id);
  if (!id) notFound();
  const ctx = await requireMy(propertyPath(id));
  const got = await repo.getProperty(ctx.db, id);
  if (!got.ok) notFound();
  const t = tFor(ctx.lang);
  return (
    <Shell ctx={ctx} t={t} active="properties">
      <PageHead eyebrow={t("nav_properties")} title={t("pf_edit_h")} lead={got.row.name} />
      <PropertyForm property={got.row} copy={pick(ctx.lang, "pf_*", "fe_*", "dir_*", "tilt_*", "op_*", "day_*", "cat_*", "src_*", "err_*", "pd_energy", "pr_limit", "cancel", "working")} cancelHref={propertyPath(id)} />
    </Shell>
  );
}
