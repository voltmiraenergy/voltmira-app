"use client";
// studio/studio-shell.jsx — the client half of the Studio layout: the design
// tokens + stylesheet, the editable-client provider, the section kicker and the
// numbered pill nav. `lang` comes from the server layout so nothing here flashes.
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { PREVIEW_CSS, PreviewNav, StudioClientProvider, tx } from "./studio-kit.jsx";
import { PREVIEW_BASE } from "./features.js";
import { hydrate } from "./studio-sync.js";
import LogoLoader from "../../../components/LogoLoader.jsx";

export default function StudioShell({ lang, demo = false, children }) {
  // The hub carries its own "Studio" header, so the kicker only shows on the tools.
  const path = usePathname() || "";
  const onHub = path === PREVIEW_BASE;
  // a job's pages carry their own breadcrumb (Studio, the job, the step)
  const onJob = path.startsWith(PREVIEW_BASE + "/jobs/");
  // The tools read their data synchronously from the local cache, so the
  // workspace copy has to be in it before any of them mounts.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    hydrate().finally(() => { if (alive) setReady(true); });
    return () => { alive = false; };
  }, []);
  if (!ready) {
    return (
      <div className="pv-wrap" aria-busy="true">
        <style dangerouslySetInnerHTML={{ __html: PREVIEW_CSS }} />
        {/* the VoltMira mark writes itself while the workspace copy comes in */}
        <LogoLoader label={tx({ en: "Loading the Workshop…", ro: "Se încarcă Atelierul…", ru: "Загрузка Мастерской…", uk: "Завантаження Майстерні…" }, lang)} />
      </div>
    );
  }
  return (
    <StudioClientProvider demo={demo}>
      <div className="pv-wrap">
        {/* AppTheme.jsx already defines the palette, so the bundled TOKENS_CSS
            is not re-injected here. */}
        <style dangerouslySetInnerHTML={{ __html: PREVIEW_CSS }} />
        {!onHub && !onJob && (
          <div className="pv-topbar">
            <span className="pv-kicker">{tx({
              en: "Workshop: client-ready tools",
              ro: "Atelier: instrumente pentru client",
              ru: "Мастерская: инструменты для клиента",
              uk: "Майстерня: інструменти для клієнта",
            }, lang)}</span>
          </div>
        )}
        {!onJob && <PreviewNav lang={lang} />}
        {children}
      </div>
    </StudioClientProvider>
  );
}
