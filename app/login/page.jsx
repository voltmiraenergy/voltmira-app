// app/login/page.jsx: the installer sign-in / create-account page (VoltMira Studio).
// Redrawn 2026-12-16 as the sister of the homeowners' sign-in (/my/login): the same idea and the same motion, its own character.
//   Same: the site's white bar on top, then one photograph across the whole screen under the homepage's dark shade, a kicker with a
//   leaning stroke, one big sentence, words that rise in, the photograph settling into place.
//   Its own: Studio's own photograph, the solar carport it showed before (the installers' own work), in place of the homeowners'
//   sunset; the kicker's stroke is the logo's green, not
//   amber; and the form, which has more to do here (two tabs, password, Google, the robot check), sits in a card that floats on the
//   photograph instead of standing on it. On a phone the photograph is a band with the sentence on it and the card slides up over its
//   foot; the longer line under the sentence and the line under the card's heading wait for a wider screen.
// Since 2026-12-23 in the homepage's look (design v20: buttons and tabs, a card, all square since 2026-12-24; the block near the end of the CSS), amber only
// on the button that signs in. The kicker says who Studio is for, and the card's foot points a homeowner to My VoltMira and anyone curious
// to the demo. ?mode=signup opens on "Create account". Light unless the person chose dark (the moon).
//
// Split in two. This SERVER component owns the static half: language choice, the stylesheet, the photograph and its sentence. The
// interactive half (Supabase auth, Turnstile, Google, the theme and language controls, the toast) lives in LoginForm.jsx; its pane
// steps aside (display:contents) so its bar and its card take their places in this page's grid.
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import LoginForm from "./LoginForm.jsx";
import { supabaseServer } from "../../lib/supabase.js";
import { PRO_BRAND } from "../../lib/brand.js";
import { isDemoEmail } from "../../lib/demo.js";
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

// Studio's photograph before the redraw, kept on the user's wish: a solar carport in evening light (Matt Bango, StockSnap, CC0; listed
// on /credits), the same crop Discover serves, plus a 2800 px size from the original so it stays sharp across a wide screen
const PHOTO = "/landing/v15/photo/array";
const SIZES = "(max-width: 900px) 130vw, 100vw";

const CSS = `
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
:focus-visible{outline:2.5px solid var(--amber);outline-offset:3px}

/* the page: the bar across the top, then one stage. The photograph fills the stage from edge to edge; the sentence and the card stand
   on it, in two columns that line up with a 1200 px page. */
.auth{--bar-h:73px;--pad:clamp(20px,4vw,48px);display:grid;min-height:100dvh;background:var(--paper);
  grid-template-columns:[full-start] minmax(var(--pad),1fr) [copy-start] minmax(0,600px) [copy-end] minmax(32px,112px) [card-start] minmax(0,440px) [card-end] minmax(var(--pad),1fr) [full-end];
  grid-template-rows:[bar] auto [stage] minmax(calc(100dvh - var(--bar-h)),auto)}
.fp{display:contents}

/* ---------------- the bar ---------------- */
/* the site's bar (public/landing/v12/site.css .nav): the logo on the left, the way back, the language menu and the theme on the right */
.fp-bar{grid-column:full;grid-row:bar;position:sticky;top:0;z-index:30;display:flex;align-items:center;gap:16px;height:72px;box-sizing:content-box;
  padding:0 clamp(20px,3vw,40px);background:var(--paper-2);border-bottom:1px solid var(--line)}
.fp-bar-r{display:flex;align-items:center;gap:clamp(12px,2vw,20px);margin-left:auto}
/* the company logo, exactly as on the homepage (lib/Logo.jsx): ink "Volt", brand-green "Mira", never recoloured */
.fp-logo{display:inline-flex;align-items:center;gap:10px;text-decoration:none;min-height:44px;margin-left:-2px;
  font-family:var(--f-d);font-weight:800;font-size:20px;letter-spacing:-.02em;line-height:1}
.fp-logo b{color:var(--logo-volt,#142A21);font-weight:800}
.fp-logo i{color:var(--logo-mira,#1E6B4E);font-style:normal}
:root[data-theme="dark"] .fp-logo{--logo-volt:#EDF2EC;--logo-mira:#3FAE6A}
/* "Studio" beside the logo (lib/brand.js): the wordmark's own face, size, weight and height (2026-12-08), in its ink; one word space apart */
.fp-sub{margin-left:-4px;font-weight:800;font-size:20px;letter-spacing:-.02em;line-height:1;color:var(--logo-volt,#142A21)}
.fp-back{display:inline-flex;align-items:center;min-height:44px;color:var(--ink);font-weight:600;font-size:15px;text-decoration:underline;
  text-decoration-color:var(--line-2);text-underline-offset:4px;transition:text-decoration-color .2s}
.fp-back:hover{text-decoration-color:var(--amber)}
/* the language menu, as on every page of the site: the flag and the code, a list of the three with their flags */
.lng{position:relative;flex:none}
.lng-btn{display:inline-flex;align-items:center;gap:7px;height:40px;padding:0 10px;border-radius:var(--btn-r,6px);border:1px solid var(--line-2);background:var(--paper-2);
  cursor:pointer;font:600 13.5px/1 var(--f-b);color:var(--ink-2);transition:border-color .2s}
.lng-btn:hover,.lng.open .lng-btn{border-color:var(--ink)}
.lf{width:19px;height:14px;border-radius:0;display:block;flex:none;box-shadow:inset 0 0 0 1px rgba(0,0,0,.12)}
.lng-chev{width:14px;height:14px;opacity:.55;transition:transform .25s var(--ease)}
.lng.open .lng-chev{transform:rotate(180deg)}
.lng-menu{position:absolute;top:calc(100% + 8px);right:0;z-index:40;min-width:190px;margin:0;padding:6px;list-style:none;background:var(--paper-2);
  border:1px solid var(--line-2);border-radius:0;box-shadow:0 18px 36px -22px rgba(15,36,27,.45)}
.lng-menu[hidden]{display:none}
.lng-menu a{display:flex;align-items:center;gap:11px;padding:10px 11px;border-radius:var(--btn-r,6px);font:500 15px/1.2 var(--f-b);color:var(--ink);text-decoration:none}
.lng-menu a:hover,.lng-menu a:focus-visible{background:var(--paper)}
.lng-menu a[aria-current="true"]{font-weight:700;background:var(--paper)}
.icon-btn{width:40px;height:40px;border-radius:var(--btn-r,6px);border:1px solid var(--line-2);background:var(--paper-2);color:var(--ink-2);
  display:grid;place-items:center;cursor:pointer;padding:0;transition:border-color .2s,color .2s}
.icon-btn:hover{border-color:var(--ink);color:var(--ink)}
.icon-btn svg{width:18px;height:18px}
.icon-btn .ic-sun{display:none}
:root[data-theme="dark"] .icon-btn .ic-sun{display:block}
:root[data-theme="dark"] .icon-btn .ic-moon{display:none}

/* ---------------- the photograph and its sentence ---------------- */
/* the homepage's shade, darkest behind the words on the left, a little at the foot; it settles into place as the page opens */
.lp-photo{grid-column:full;grid-row:stage;position:relative;display:block;overflow:hidden;isolation:isolate;background:#0D2118}
.lp-photo img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:46% 38%;display:block;animation:st-settle 2.4s var(--ease) both}
.lp-photo::after{content:"";position:absolute;inset:0;background:linear-gradient(90deg,rgba(6,18,20,.8) 0,rgba(6,18,20,.62) 42%,rgba(6,18,20,.3) 72%,rgba(6,18,20,.4) 100%),
  linear-gradient(180deg,rgba(6,18,20,0) 58%,rgba(6,18,20,.45) 100%)}
.lp-copy{grid-column:copy;grid-row:stage;align-self:center;position:relative;z-index:1;display:grid;gap:16px;padding-block:56px;color:#fff}
.lp-copy>*{animation:st-rise .7s var(--ease) both}
.lp-copy>:nth-child(2){animation-delay:.07s}
.lp-copy>:nth-child(3){animation-delay:.14s}
/* the kicker: the product's name with one leaning stroke in the logo's green (My VoltMira's is amber) */
.lp-kicker{display:inline-flex;align-items:center;gap:10px;margin:0;font:600 16px/1 var(--f-d);letter-spacing:-.005em;color:#fff}
.lp-kicker::before{content:"";width:4px;height:18px;border-radius:0;background:#3FAE6A;transform:skewX(-18deg)}
.lp-h{margin:0;font:600 clamp(40px,4.6vw,68px)/1.02 var(--f-d);letter-spacing:-.03em;text-wrap:balance}
.lp-h .hl{color:inherit}
.lang-ru .lp-h{font-size:clamp(34px,3.9vw,56px);letter-spacing:-.02em}
.lp-lead{margin:0;max-width:30rem;font-size:18px;line-height:1.5;color:rgba(255,255,255,.88);text-wrap:pretty}

/* ---------------- the form, as a card on the photograph ---------------- */
.fp-main{grid-column:card;grid-row:stage;align-self:center;position:relative;z-index:2;display:grid;padding-block:40px}
.form{display:grid;grid-template-columns:minmax(0,1fr);padding:clamp(24px,2.6vw,34px);background:var(--paper-2);border:1px solid var(--line);border-radius:0;
  animation:st-rise .8s var(--ease) .12s both}
/* the heading and its line rise again when the tab changes (they are drawn anew) */
.form-head{display:grid;gap:6px;margin-bottom:20px}
.form-head>*{animation:st-rise .5s var(--ease) both}
.form-head>:nth-child(2){animation-delay:.05s}
.form-h{margin:0;font:600 clamp(26px,2.2vw,32px)/1.08 var(--f-d);letter-spacing:-.025em;text-wrap:balance}
.form-sub{margin:0;font-size:15.5px;line-height:1.5;color:var(--ink-2)}

/* sign in / create account: two flat tabs, the chosen one a white tile */
.seg{position:relative;display:grid;grid-template-columns:1fr 1fr;padding:3px;margin-bottom:20px;background:var(--paper);border:1px solid var(--line);border-radius:calc(var(--btn-r,6px) + 2px)}
.seg-thumb{position:absolute;top:3px;bottom:3px;left:3px;width:calc(50% - 3px);border-radius:var(--btn-r,6px);background:var(--paper-2);border:1px solid var(--line-2);
  transition:transform .3s var(--ease)}
.seg.up .seg-thumb{transform:translateX(100%)}
.seg button{position:relative;z-index:1;border:0;background:transparent;min-height:42px;padding:0 8px;cursor:pointer;
  font:600 14.5px var(--f-b);color:var(--muted);border-radius:var(--btn-r,6px);transition:color .2s}
.seg button:hover{color:var(--ink)}
.seg button[aria-selected="true"]{color:var(--ink)}
.seg button:focus-visible{outline-offset:-3px} /* the ring inside its own half: outside it ran over the other one */

.field{margin-bottom:16px}
.field label{display:block;font-size:14px;font-weight:600;color:var(--ink-2);margin-bottom:8px}
.field input{width:100%;min-height:54px;padding:0 16px;border-radius:var(--btn-r,6px);font:400 16px var(--f-b);color:var(--ink);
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
.pw-toggle{position:absolute;right:6px;top:50%;transform:translateY(-50%);border:0;cursor:pointer;background:transparent;border-radius:var(--btn-r,6px);
  min-height:40px;padding:0 12px;font:600 13.5px var(--f-b);color:var(--ink-2)}
.pw-toggle:hover{color:var(--green);background:var(--green-tint)}
.pw-row{display:flex;justify-content:flex-end;margin-top:8px}
.link-btn{position:relative;background:none;border:0;padding:4px 0;cursor:pointer;color:var(--green);font:600 14px var(--f-b);
  text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:4px;transition:text-decoration-color .2s}
.link-btn:hover{text-decoration-color:var(--amber)}
/* finger-sized targets for the small text control, without moving it */
.link-btn::after{content:"";position:absolute;inset:-10px -8px}
.strength{display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-top:9px}
.strength i{height:4px;border-radius:0;background:var(--line);display:block;transition:background-color .25s}
.strength.s1 i:nth-child(1){background:var(--pess)}
.strength.s2 i:nth-child(-n+2){background:var(--expc)}
.strength.s3 i{background:var(--opti)}

.btn{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:10px;min-height:56px;padding:0 22px;border-radius:var(--btn-r,6px);
  font:600 16.5px var(--f-b);cursor:pointer;border:1px solid transparent;text-decoration:none;transition:background-color .2s,border-color .2s}
.btn:active:not(:disabled){transform:translateY(1px)}
.btn:disabled{opacity:.6;cursor:default}
.btn-amber{margin-top:6px;background:var(--amber);color:var(--on-amber)}
.btn-amber:hover:not(:disabled){background:var(--amber-hover)}
.btn-line{background:transparent;color:var(--ink);border-color:var(--line-2);font-size:15.5px;min-height:52px}
.btn-line:hover{border-color:var(--ink)}
.btn-line svg{width:18px;height:18px}

.or-row{display:flex;align-items:center;gap:12px;margin:16px 0 12px;color:var(--muted);font-size:13.5px;font-weight:500}
.or-row::before,.or-row::after{content:"";flex:1;height:1px;background:var(--line)}
.fine{margin:16px 0 0;text-align:center;font-size:13px;line-height:1.5;color:var(--muted)}
.fine a{color:var(--muted);text-decoration:underline;text-underline-offset:2px}
.fine a:hover{color:var(--ink)}
/* on a phone the bar has no room for "Back to the site": it sits under the card instead (the logo also leads home) */
.fp-back-m{display:none}

/* see-through until it has a message: only parked under the screen, the empty bar showed behind a phone browser's glass toolbar */
.toast{position:fixed;left:50%;bottom:24px;transform:translate(-50%,120px);background:#142A21;color:#fff;font-size:14px;font-weight:500;
  padding:13px 18px;border-radius:0;z-index:600;transition:transform .32s var(--ease-out);max-width:calc(100vw - 32px);width:max-content;opacity:0}
.toast.show{transform:translate(-50%,0);opacity:1}

/* ---------------- 2026-12-23: the homepage's look (design v20, the user's choice): warm frosted bar, the card lifted by one long shadow.
   Every corner square since the evening of 2026-12-23 (the user: "i dont like the round edges make them square"), as on My VoltMira's
   sign-in, its sister page ---------------- */
:root:not([data-theme="dark"]){--paper:#F4F3EE;--amber:#E88B42;--amber-hover:#EE9A57;--on-amber:#1E1307;--green:#2E7D5B}
.fp-bar{background:rgba(244,243,238,.9);-webkit-backdrop-filter:saturate(1.4) blur(14px);backdrop-filter:saturate(1.4) blur(14px)}
:root[data-theme="dark"] .fp-bar{background:rgba(16,28,22,.9)}
.lng-btn{padding:0 12px}
.form{border-color:transparent;box-shadow:0 40px 80px -40px rgba(0,0,0,.6)}
.seg{padding:4px}
.seg-thumb{top:4px;bottom:4px;left:4px;width:calc(50% - 4px)}
.lf,.lng-menu,.form,.strength i,.toast,.lp-kicker::before{border-radius:0}
/* the phone field of a new account (components/PhoneField.jsx, shared with the app, where it keeps its own corners) */
.auth .pf-cc b,.auth .pf-pop{border-radius:0}
/* who it is for, beside the product's name */
.lp-for{font-weight:500;color:rgba(255,255,255,.78)}
/* the other ways in, at the foot of the card: a homeowner's account (My VoltMira) and the demo */
.alt{display:grid;gap:6px;margin-top:18px;padding-top:16px;border-top:1px solid var(--line);text-align:center;font-size:14px;line-height:1.45;color:var(--muted)}
.alt p{margin:0}
.alt a{color:var(--green);font-weight:600;text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:3px;transition:text-decoration-color .2s}
.alt a:hover{text-decoration-color:var(--amber)}

@keyframes st-rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
@keyframes st-settle{from{transform:scale(1.06)}to{transform:none}}

/* a phone or a narrow window: the photograph becomes a band under the bar with the sentence on it, and the card slides up over the
   band's foot; the longer line and the card's own line wait for a wider screen, so the fields come first */
@media (max-width:900px){
  .auth{--bar-h:61px;
    grid-template-columns:[full-start] 16px [copy-start card-start] minmax(0,1fr) [copy-end card-end] 16px [full-end];
    grid-template-rows:[bar] auto [stage] minmax(176px,auto) [lap] 44px [rest] auto [tail] 1fr}
  .lp-photo{grid-row:stage / rest}
  .lp-photo img{object-position:40% 46%}
  .lp-photo::after{background:linear-gradient(180deg,rgba(6,18,20,.42) 0,rgba(6,18,20,.66) 70%,rgba(6,18,20,.78) 100%)}
  .lp-copy{grid-row:stage;align-self:end;gap:12px;padding:32px 0 22px}
  .lp-h{font-size:clamp(30px,8.6vw,42px)}
  .lang-ru .lp-h{font-size:clamp(26px,7.4vw,36px)}
  .lp-lead{display:none}
  .fp-main{grid-row:lap / tail;align-self:start;padding:0 0 8px}
  .form{padding:22px 18px}
  .form-head{margin-bottom:16px}
  .form-sub{display:none}
  .fp-bar{padding:0 16px;gap:10px;height:60px}
  .fp-back{display:none}
  .fp-back-m{justify-self:start;display:inline-flex;align-items:center;min-height:44px;margin:12px 0 16px;
    color:var(--ink);font-weight:600;font-size:15px;text-decoration:underline;text-decoration-color:var(--line-2);text-underline-offset:4px}
}
/* a short laptop screen: the card tighter, so it fits beside the sentence */
@media (min-width:901px) and (max-height:960px){
  .fp-main{padding-block:24px}
  .form{padding:22px 28px}
  .form-head{margin-bottom:14px}
  .seg{margin-bottom:14px}
  .field{margin-bottom:12px}
  .field input{min-height:48px}
  .btn{min-height:50px}
  .lp-lead{font-size:16px}
  .alt{margin-top:12px;padding-top:12px}
}
@media (max-width:420px){
  .fp-logo{font-size:18px;gap:8px}
  .fp-logo svg{width:28px;height:28px}
  .fp-sub{font-size:18px;margin-left:-3px}
  .fp-bar-r{gap:8px}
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
  let leftDemo = false;
  if (process.env.NEXT_PUBLIC_SUPABASE_URL) {
    let user = null;
    try { ({ data: { user } } = await (await supabaseServer()).auth.getUser()); } catch { /* no session */ }
    // a demo visitor (lib/demo.js) who comes here wants their own account: the page is shown, the form signs the demo out and opens on
    // "Create account" (2026-12-22: before, every way to sign up from the demo led back to the demo's dashboard)
    if (user && isDemoEmail(user.email)) leftDemo = true;
    else if (user) redirect(dev ? "/portfolios/start" : "/dashboard");
  }

  return (
    <>
      {/* dangerouslySetInnerHTML, not <style>{CSS}</style>: React escapes text
          children, which turned the quotes inside font-family into entities and
          broke those declarations (and tripped a hydration mismatch). */}
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      {/* the fonts (Inter Tight, Inter) come from the root layout's /app/fonts.css, served by this site */}

      <main className={`auth lang-${lang}`}>
        <picture className="lp-photo">
          <source type="image/avif" srcSet={`${PHOTO}-700.avif 700w, ${PHOTO}-1200.avif 1200w, ${PHOTO}-1800.avif 1800w, ${PHOTO}-2800.avif 2800w`} sizes={SIZES} />
          <source type="image/webp" srcSet={`${PHOTO}-700.webp 700w, ${PHOTO}-1200.webp 1200w, ${PHOTO}-1800.webp 1800w, ${PHOTO}-2800.webp 2800w`} sizes={SIZES} />
          <img src={`${PHOTO}-1800.webp`} width="2800" height="1664" alt="" fetchPriority="high" decoding="async" />
        </picture>

        <section className="lp-copy" aria-label={PRO_BRAND}>
          <p className="lp-kicker"><span>{PRO_BRAND}{dev ? null : <span className="lp-for">, {c.kicker_for}</span>}</span></p>
          {/* one sentence, wrapped by the browser: the copy's line breaks were for the old centred layout */}
          <h1 className="lp-h" dangerouslySetInnerHTML={{ __html: (dev ? c.dev_h1 : c.h1).replace(/<br\s*\/?>/g, " ") }} />
          <p className="lp-lead">{dev ? c.dev_lead : c.lead}</p>
        </section>

        <LoginForm lang={lang} c={c} error={searchParams?.error === "auth" ? "oauth" : ""} dev={dev} start={searchParams?.mode === "signup" || (leftDemo && searchParams?.mode !== "signin") ? "signup" : "signin"} leftDemo={leftDemo} />
      </main>
    </>
  );
}
