// app/login/page.jsx: the installer sign-in / create-account page (VoltMira Studio). Since 2026-12-06 it is built like the
// homeowners' sign-in (/my/login): a white bar with the logo, "Studio" and a way back to the site; the rooftop photograph on the left
// with one sentence at its foot; the form as a white card on warm paper. Flat, in the house rules (no shadows, small corners, amber
// only on the button that signs in). On a phone the photograph steps aside, as on /my/login.
//
// Split in two. This SERVER component owns the static half: language choice, the stylesheet and the photo pane. The interactive
// half (Supabase auth, Turnstile, Google, the theme and language controls, the toast) lives in LoginForm.jsx. The photo is a
// normal file served through next/image, so a phone downloads a phone-sized copy.
import Image from "next/image";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import LoginForm from "./LoginForm.jsx";
import { supabaseServer } from "../../lib/supabase.js";
import { COPY, pickLoginLang } from "./copy.js";

async function langFor(searchParams) {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  return pickLoginLang(
    searchParams?.lang,
    jar.get("voltmira_lang")?.value,
    h.get("accept-language"),
  );
}

export async function generateMetadata(props) {
  const searchParams = await props.searchParams;
  const c = COPY[await langFor(searchParams)];
  return {
    title: c.meta_title,
    description: c.meta_desc,
    robots: { index: false, follow: true },
  };
}

const CSS = `
/* The installer sign-in, redone 2026-12-06 in the build of the homeowners' sign-in (/my/login, public/vm/my.css): a white bar with the
   logo and "Studio", the photograph on the left with one sentence at its foot, the form as a white card on warm paper. Flat: no shadows,
   corners of 6 to 8 px, amber only on the one action that signs in. Light unless the person chose dark (the moon button). */
:root{
  --paper:#F7F4ED; --paper-2:#FFFFFF; --paper-3:#F1EDE2;
  --ink:#10281D; --ink-2:#34473C; --muted:#5A675F; --faint:#8E9A91;
  --line:#E4E0D4; --line-2:#D2CDBE;
  --green:#1E6B4E; --green-tint:rgba(30,107,78,.14);
  --amber:#E89B2D; --amber-hover:#F0A945; --amber-tint:#FBF0DD; --on-amber:#1B1305;
  --pess:#C4543B; --expc:#E89B2D; --opti:#2E9A5E;
  --f-d:'Inter Tight',Inter,system-ui,sans-serif;
  --f-b:'Inter',system-ui,-apple-system,'Segoe UI',sans-serif;
  --ease:cubic-bezier(.22,.9,.28,1); --ease-out:cubic-bezier(.16,1,.3,1);
}
:root[data-theme="dark"]{
  --paper:#0B1510; --paper-2:#101C16; --paper-3:#17251E;
  --ink:#EDF2EC; --ink-2:#C2CDC4; --muted:#93A399; --faint:#6F8076;
  --line:#22332A; --line-2:#2E4236;
  --green:#4FB584; --green-tint:rgba(79,181,132,.16);
  --amber:#EBA542; --amber-hover:#F2B85F; --amber-tint:rgba(232,155,45,.14);
  --pess:#E0725A; --expc:#EBA542; --opti:#4FB584;
}
*,*::before,*::after{box-sizing:border-box}
body{margin:0;font-family:var(--f-b);color:var(--ink);background:var(--paper);-webkit-font-smoothing:antialiased}
::selection{background:var(--amber-tint)}
:focus-visible{outline:2.5px solid var(--amber);outline-offset:3px;border-radius:6px}

/* the page: the bar across the top, then the photograph and the form. The form's pane steps aside (display:contents), so its bar
   and its card take their places in this grid */
.auth{display:grid;grid-template-columns:minmax(0,1.08fr) minmax(0,1fr);grid-template-rows:auto minmax(0,1fr);min-height:100dvh;background:var(--paper)}
.fp{display:contents}

/* ---------------- the bar ---------------- */
.fp-bar{grid-column:1 / -1;grid-row:1;display:flex;align-items:center;gap:16px;min-height:68px;padding:0 clamp(20px,3vw,40px);
  background:var(--paper-2);border-bottom:1px solid var(--line)}
.fp-bar-r{display:flex;align-items:center;gap:clamp(12px,2vw,20px);margin-left:auto}
/* the company logo, exactly as on the homepage (lib/Logo.jsx): ink "Volt", brand-green "Mira", never recoloured */
.fp-logo{display:inline-flex;align-items:center;gap:10px;text-decoration:none;min-height:44px;margin-left:-2px;
  font-family:var(--f-d);font-weight:800;font-size:20px;letter-spacing:-.02em;line-height:1}
.fp-logo b{color:var(--logo-volt,#142A21);font-weight:800}
.fp-logo i{color:var(--logo-mira,#1E6B4E);font-style:normal}
:root[data-theme="dark"] .fp-logo{--logo-volt:#EDF2EC;--logo-mira:#3FAE6A}
/* "Studio" beside the logo (lib/brand.js): the same face, lighter and quieter than the wordmark */
.fp-sub{margin-left:-2px;font-weight:600;font-size:15px;letter-spacing:-.01em;color:var(--ink-2)}
.fp-back{display:inline-flex;align-items:center;min-height:44px;color:var(--ink);font-weight:600;font-size:15px;text-decoration:underline;
  text-decoration-color:var(--line-2);text-underline-offset:4px;transition:text-decoration-color .2s}
.fp-back:hover{text-decoration-color:var(--amber)}
.langs{display:flex;gap:2px;padding:3px;border:1px solid var(--line);border-radius:6px;background:var(--paper)}
.langs a{min-width:38px;min-height:32px;padding:0 8px;display:grid;place-items:center;border:1px solid transparent;border-radius:4px;
  font:600 12.5px/1 var(--f-b);letter-spacing:.04em;color:var(--muted);text-decoration:none;transition:color .2s,background-color .2s}
.langs a:hover{color:var(--ink)}
.langs a[aria-current="true"]{background:var(--paper-2);border-color:var(--line-2);color:var(--ink)}
.icon-btn{width:40px;height:40px;border-radius:6px;border:1px solid var(--line);background:var(--paper-2);color:var(--ink-2);
  display:grid;place-items:center;cursor:pointer;padding:0;transition:border-color .2s,color .2s}
.icon-btn:hover{border-color:var(--ink);color:var(--ink)}
.icon-btn svg{width:18px;height:18px}
.icon-btn .ic-sun{display:none}
:root[data-theme="dark"] .icon-btn .ic-sun{display:block}
:root[data-theme="dark"] .icon-btn .ic-moon{display:none}

/* ---------------- the photograph, with one sentence at its foot ---------------- */
.lp{grid-column:1;grid-row:2;position:relative;isolation:isolate;overflow:hidden;color:#fff;background:#10281D;
  display:flex;flex-direction:column;justify-content:flex-end;min-height:calc(100dvh - 69px)}
.lp-photo{position:absolute;inset:0;z-index:-1}
.lp-photo img{object-fit:cover;object-position:50% 40%}
.lp-photo::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,20,13,0) 42%,rgba(8,20,13,.78) 100%)}
.lp-copy{display:grid;gap:14px;max-width:36rem;padding:0 clamp(24px,4vw,56px) clamp(52px,6vw,76px)}
.lp-h{margin:0;font:600 clamp(30px,3.3vw,50px)/1.04 var(--f-d);letter-spacing:-.03em;text-wrap:balance}
.lp-h .hl{color:inherit}
.lang-ru .lp-h{letter-spacing:-.02em}
.lp-lead{margin:0;font-size:16px;line-height:1.5;color:rgba(255,255,255,.86);max-width:28rem}

/* ---------------- the form, as a card ---------------- */
.fp-main{grid-column:2;grid-row:2;display:flex;flex-direction:column;align-items:center;padding:clamp(24px,4vw,48px) clamp(20px,5vw,64px)}
.form{width:min(460px,100%);margin-block:auto;display:grid;grid-template-columns:minmax(0,1fr);padding:clamp(26px,3.4vw,40px);
  background:var(--paper-2);border:1px solid var(--line);border-radius:8px}
.form-kicker{margin:0 0 10px;font:600 15px/1.3 var(--f-b);color:var(--green)}
.form-h{margin:0 0 8px;font:600 clamp(30px,3vw,40px)/1.05 var(--f-d);letter-spacing:-.03em;text-wrap:balance}
.form-sub{margin:0 0 24px;font-size:16px;line-height:1.5;color:var(--ink-2)}

/* sign in / create account: two flat tabs, the chosen one a white tile */
.seg{position:relative;display:grid;grid-template-columns:1fr 1fr;padding:3px;margin-bottom:22px;background:var(--paper);border:1px solid var(--line);border-radius:6px}
.seg-thumb{position:absolute;top:3px;bottom:3px;left:3px;width:calc(50% - 3px);border-radius:4px;background:var(--paper-2);border:1px solid var(--line-2);
  transition:transform .3s var(--ease)}
.seg.up .seg-thumb{transform:translateX(100%)}
.seg button{position:relative;z-index:1;border:0;background:transparent;min-height:42px;padding:0 8px;cursor:pointer;
  font:600 14.5px var(--f-b);color:var(--muted);border-radius:4px;transition:color .2s}
.seg button:hover{color:var(--ink)}
.seg button[aria-selected="true"]{color:var(--ink)}

.field{margin-bottom:16px}
.field label{display:block;font-size:14px;font-weight:600;color:var(--ink-2);margin-bottom:8px}
.field input{width:100%;min-height:54px;padding:0 16px;border-radius:6px;font:400 16px var(--f-b);color:var(--ink);
  border:1px solid var(--line-2);background:var(--paper-2);outline:none;transition:border-color .2s,box-shadow .2s}
.field input::placeholder{color:var(--faint)}
.field input:hover{border-color:var(--faint)}
.field input:focus{border-color:var(--green);box-shadow:0 0 0 4px var(--green-tint)}
.field input:-webkit-autofill,.field input:-webkit-autofill:hover,.field input:-webkit-autofill:focus{
  -webkit-text-fill-color:var(--ink);-webkit-box-shadow:0 0 0 1000px var(--paper-2) inset;caret-color:var(--ink);transition:background-color 9999s}
.company-slot{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .4s var(--ease),opacity .3s}
.company-slot > div{overflow:hidden}
.company-slot.open{grid-template-rows:1fr;opacity:1}
.pw-wrap{position:relative}
.pw-wrap input{padding-right:92px}
.pw-toggle{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;cursor:pointer;background:transparent;border-radius:4px;
  min-height:40px;padding:0 12px;font:600 13.5px var(--f-b);color:var(--ink-2)}
.pw-toggle:hover{color:var(--green);background:var(--green-tint)}
.pw-row{display:flex;justify-content:flex-end;margin-top:8px}
.link-btn{position:relative;background:none;border:0;padding:4px 0;cursor:pointer;color:var(--green);font:600 14px var(--f-b);
  text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:4px;transition:text-decoration-color .2s}
.link-btn:hover{text-decoration-color:var(--amber)}
/* finger-sized targets for the two small text controls, without moving them */
.link-btn::after{content:"";position:absolute;inset:-10px -8px}
.strength{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:9px}
.strength i{height:4px;border-radius:2px;background:var(--line);display:block;transition:background-color .25s}
.strength.s1 i:nth-child(1){background:var(--pess)}
.strength.s2 i:nth-child(-n+2){background:var(--expc)}
.strength.s3 i{background:var(--opti)}

.btn{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 22px;border-radius:6px;
  font:600 16.5px var(--f-b);cursor:pointer;border:1px solid transparent;text-decoration:none;transition:background-color .2s,border-color .2s}
.btn:active:not(:disabled){transform:translateY(1px)}
.btn:disabled{opacity:.6;cursor:default}
.btn-amber{margin-top:6px;background:var(--amber);color:var(--on-amber)}
.btn-amber:hover:not(:disabled){background:var(--amber-hover)}
.btn-line{background:transparent;color:var(--ink);border-color:var(--line-2);font-size:15.5px;min-height:52px}
.btn-line:hover{border-color:var(--ink)}
.btn-line svg{width:18px;height:18px}

.or-row{display:flex;align-items:center;gap:12px;margin:18px 0 14px;color:var(--muted);font-size:13.5px;font-weight:500}
.or-row::before,.or-row::after{content:"";flex:1;height:1px;background:var(--line)}
.switch-line{font-size:15px;color:var(--ink-2);margin:22px 0 0;padding-top:18px;border-top:1px solid var(--line);text-align:center}
.switch-line .link-btn{font-size:15px}
.fine{margin:12px 0 0;text-align:center;font-size:13px;line-height:1.5;color:var(--muted)}
.fine a{color:var(--muted);text-decoration:underline;text-underline-offset:2px}
.fine a:hover{color:var(--ink)}
/* on a phone the bar has no room for "Back to the site": it sits under the card instead (the logo also leads home) */
.fp-back-m{display:none}

.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,120px);background:#142A21;color:#fff;font-size:14px;font-weight:500;
  padding:13px 18px;border-radius:6px;z-index:600;transition:transform .32s var(--ease-out);max-width:calc(100vw - 32px);width:max-content}
.toast.show{transform:translate(-50%,0)}

/* a phone or a narrow window: no photograph (as on /my/login); the card under the bar, with the page's sentence in it */
@media (max-width:900px){
  .auth{grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr}
  .lp{display:none}
  .fp-bar{padding:0 16px;gap:10px}
  .fp-back{display:none}
  .fp-main{grid-column:1;grid-row:2;padding:20px 16px 28px}
  .form{margin-block:0;padding:24px 18px}
  .form-h{font-size:clamp(28px,8vw,34px)}
  .fp-back-m{display:inline-flex;align-items:center;min-height:44px;margin-top:14px;color:var(--ink);font-weight:600;font-size:15px;
    text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:4px}
}
@media (max-width:360px){
  .fp-sub{display:none}
}
@media (prefers-reduced-motion:reduce){
  *,*::before,*::after{animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}
}
`;

export default async function LoginPage(props) {
  const searchParams = await props.searchParams;
  const lang = await langFor(searchParams);
  // the "I'm developing a plant" path, from the Project pack on the pricing page
  const dev = searchParams?.for === "developer";
  const c = COPY[lang];

  // Already signed in on this device: straight into the app. The home-screen
  // app often opens on the page it was added from, and this one used to ask
  // for the password again every time even with a valid session.
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    let user = null;
    try { ({ data: { user } } = await (await supabaseServer()).auth.getUser()); } catch { /* no session */ }
    if (user) redirect(dev ? "/portfolios/start" : "/dashboard");
  }

  return (
    <>
      {/* dangerouslySetInnerHTML, not <style>{CSS}</style>: React escapes text
          children, which turned the quotes inside font-family into entities and
          broke those declarations (and tripped a hydration mismatch). */}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {/* the fonts (Inter Tight, Inter) come from the root layout's /app/fonts.css, served by this site */}

      <main className={`auth lang-${lang}`}>
        <section className="lp" aria-label="VoltMira">
          <div className="lp-photo">
            <Image src="/landing/hero-tile-roof.jpg" alt="" fill priority sizes="(max-width: 900px) 100vw, 55vw" />
          </div>

          <div className="lp-copy">
            {/* one sentence at the photo's foot, wrapped by the browser: the copy's line breaks were for the old centred layout */}
            <h1 className="lp-h" dangerouslySetInnerHTML={{ __html: (dev ? c.dev_h1 : c.h1).replace(/<br\s*\/?>/g, " ") }} />
            <p className="lp-lead">{dev ? c.dev_lead : c.lead}</p>
          </div>
        </section>

        <LoginForm lang={lang} c={c} error={searchParams?.error === "auth" ? "oauth" : ""} dev={dev} />
      </main>
    </>
  );
}
