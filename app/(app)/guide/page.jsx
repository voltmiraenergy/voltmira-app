// app/(app)/guide/page.jsx — the in-app installer guide, so clients can self-serve
// instead of calling. Rendered as static HTML using the app's theme variables so
// it matches light/dark automatically. Fully translated (EN / RO / RU) and picked
// from the company's language, so nothing here is hardcoded English.
//
// The server gives every section an anchor and hands their titles to GuideToc,
// the sticky "On this page" list that follows the reader down the page.
import "../dx.css";
import { currentCompany } from "../../../lib/session.js";
import { normLang, t } from "../../../lib/i18n.js";
import { FX } from "@voltmira/engine";
import { mdTariffFor } from "../../../lib/quoteInput.js";
import { mdDayKey } from "../../../lib/tz.js";
import GuideToc from "./GuideToc.jsx";
import { appTitle } from "../../../lib/pageTitle.js";
import { catalogOn } from "../../../lib/stockFollow.js";
import { estimatePageOn } from "../../../lib/offerSwitches.js";
import { bySwitch } from "../../../lib/guideSwitch.js";

export const dynamic = "force-dynamic";
export const generateMetadata = appTitle("nav_guide");

const CSS = `
.gx-layout{display:grid;grid-template-columns:230px minmax(0,1fr);gap:40px;align-items:start}
.gx-toc{position:sticky;top:22px}
.gx-toc-h{font-size:12.5px;font-weight:650;letter-spacing:0;color:var(--muted);margin:6px 0 10px 12px}
.gx-toc ol{list-style:none;display:flex;flex-direction:column;gap:2px;border-left:1px solid var(--line)}
.gx-toc a{display:flex;align-items:baseline;gap:9px;padding:7px 12px;margin-left:-1px;border-left:2px solid transparent;
  font-size:13px;font-weight:500;line-height:1.35;color:var(--muted);text-decoration:none;transition:color .15s,border-color .15s,background .15s}
.gx-toc a:hover{color:var(--ink)}
.gx-toc a.on{color:var(--ink);font-weight:650;border-left-color:var(--green);background:linear-gradient(90deg,var(--green-tint),transparent)}
.gx-toc-n{flex:none;width:16px;font-size:11.5px;font-weight:700;color:var(--green);text-align:center}
.guide{max-width:760px;color:var(--ink)}
.guide h1{font-family:'Inter Tight','Inter',system-ui,sans-serif;font-size:32px;line-height:1.12;font-weight:700;letter-spacing:-.03em;margin:4px 0 8px;text-wrap:balance}
.guide .g-sub{color:var(--muted);font-size:15px;line-height:1.55;max-width:60ch;margin:0 0 30px}
.guide section{margin:0 0 38px;scroll-margin-top:22px}
.guide .g-h{display:flex;align-items:center;gap:12px;margin-bottom:6px}
.guide .g-n{font-size:12.5px;font-weight:700;color:var(--green);background:var(--green-tint);width:28px;height:28px;border-radius:0;display:grid;place-items:center;flex:none}
.guide h2{font-family:'Inter Tight','Inter',system-ui,sans-serif;font-size:22px;font-weight:700;letter-spacing:-.02em;margin:0;line-height:1.2}
.guide .g-lede{color:var(--muted);font-size:15px;line-height:1.55;margin:0 0 16px 40px;max-width:62ch}
.guide .g-card{background:var(--paper-2);border:1px solid var(--line);border-radius:0;padding:20px 22px;margin-bottom:12px;box-shadow:var(--shadow)}
.guide .g-card p{margin:0 0 10px;font-size:14.5px;color:var(--ink);opacity:.86;line-height:1.65}
.guide .g-card p:last-child{margin-bottom:0}
.guide .g-card b{color:var(--ink)}
.guide .step{position:relative;display:flex;gap:16px;align-items:flex-start;padding:0 0 18px}
.guide .step:not(:last-child)::before{content:"";position:absolute;left:15px;top:34px;bottom:2px;width:2px;background:var(--line)}
.guide .step .sn{flex:none;width:32px;height:32px;border-radius:0;display:grid;place-items:center;font-weight:700;font-size:13.5px;
  color:var(--green);background:var(--paper-2);border:2px solid var(--green);position:relative;z-index:1}
.guide .step > div{background:var(--paper-2);border:1px solid var(--line);border-radius:0;padding:13px 16px;flex:1;min-width:0;box-shadow:var(--shadow)}
.guide .step h3{font-family:'Inter Tight','Inter',system-ui,sans-serif;margin:0 0 3px;font-size:15.5px;font-weight:700;letter-spacing:-.01em}
.guide .step p{margin:0;font-size:13.5px;color:var(--muted);line-height:1.55}
.guide .row{display:grid;grid-template-columns:170px 1fr;gap:16px;padding:12px 0;border-top:1px solid var(--line)}
.guide .row:first-child{border-top:none;padding-top:2px}
.guide .row .k{font-weight:650;font-size:14px}
.guide .row .k small{display:block;font-size:11.5px;color:var(--muted);font-weight:500;margin-top:2px}
.guide .row .v{font-size:14px;color:var(--ink);opacity:.86;line-height:1.55}
.guide .g-tip{display:flex;gap:11px;background:var(--amber-tint);border-radius:0;padding:14px 16px;margin-top:12px;border:1px solid color-mix(in srgb,var(--amber) 35%,transparent)}
.guide .g-tip::before{content:"";flex:none;width:4px;border-radius:0;background:var(--amber)}
.guide .g-tip p{margin:0;font-size:14px;color:var(--ink);line-height:1.55}
.guide .nums{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:8px 0 4px}
.guide .num-c{background:var(--paper);border:1px solid var(--line);border-radius:0;padding:13px 14px;border-top:3px solid var(--bc)}
.guide .num-c .t{font-size:12.5px;letter-spacing:0;color:var(--ink);font-weight:700}
.guide .num-c p{margin:5px 0 0;font-size:13px;color:var(--ink);opacity:.8;line-height:1.45}
.guide details{background:var(--paper-2);border:1px solid var(--line);border-radius:0;padding:0 18px;margin-bottom:9px;transition:border-color .15s}
.guide details[open]{border-color:color-mix(in srgb,var(--green) 40%,var(--line))}
.guide summary{cursor:pointer;list-style:none;padding:15px 0;font-weight:650;font-size:15px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.guide summary::-webkit-details-marker{display:none}
.guide summary::after{content:"";flex:none;width:9px;height:9px;border-right:2px solid var(--green);border-bottom:2px solid var(--green);transform:rotate(45deg);margin:-4px 4px 0 0;transition:transform .2s}
.guide details[open] summary::after{transform:rotate(225deg);margin-top:4px}
.guide details p{margin:0 0 16px;font-size:14px;color:var(--ink);opacity:.86;line-height:1.6}
.guide .plans{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}
.guide .plan{background:var(--paper-2);border:1px solid var(--line);border-radius:0;padding:16px;box-shadow:var(--shadow)}
.guide .plan.hot{border-color:var(--amber);box-shadow:inset 0 0 0 1px var(--amber),var(--shadow)}
.guide .plan .pn{font-family:'Inter Tight','Inter',system-ui,sans-serif;font-weight:700;font-size:15px}
.guide .plan .pd{font-size:12.5px;color:var(--muted);line-height:1.45;margin-top:4px}
@media(max-width:1000px){.gx-layout{grid-template-columns:minmax(0,1fr)}.gx-toc{display:none}}
@media(max-width:560px){.guide .row{grid-template-columns:1fr;gap:3px}.guide h1{font-size:25px}.guide .g-lede{margin-left:0}.guide h2{font-size:19px}}
`;

const HTML = {
  en: `
<div class="g-sun"></div>
<h1>The VoltMira Studio guide</h1>
<p class="g-sub">From the first phone call to a system that produces, in the order you work.</p>

<section>
  <div class="g-h"><span class="g-n">›</span><h2>The whole way, in short</h2></div>
  <p class="g-lede">One client has one page, from offer to service. You type each thing once.</p>
  <div class="step"><span class="sn">1</span><div><h3>The client calls</h3><p>Press <b>New quote</b> and type the name, phone, address and monthly bill. The contact is saved and the offer opens worked out.</p></div></div>
  <div class="step"><span class="sn">2</span><div><h3>You check the offer</h3><p>Go through five steps: client and home, consumption, system, price, offer.</p></div></div>
  <div class="step"><span class="sn">3</span><div><h3>You send it</h3><p>Press <b>Send the offer</b> and choose Viber, WhatsApp, Telegram, e-mail or a copied link. You see when the client opens it.</p></div></div>
  <div class="step"><span class="sn">4</span><div><h3>The client signs</h3><p>The offer moves to <b>Signed</b> and its page becomes the job, with seven steps.</p></div></div>
  <div class="step"><span class="sn">5</span><div><h3>You hand the job over</h3><p>After the handover the system shows in <b>Service</b>, where you compare what it produces with what you promised.</p></div></div>
</section>

<section>
  <div class="g-h"><span class="g-n">1</span><h2>Leads</h2></div>
  <p class="g-lede">The people who might buy, all in one place.</p>
  <div class="g-card">
    <p><b>How they arrive</b></p>
    <!--ON:page--><p><b>From your estimate page.</b> In <b>Settings</b>, under <b>Estimate page</b>, choose its address and take the link and the code for your own site. Every request becomes a lead.</p><!--/ON-->
    <p><b>From the New quote window.</b> The lead is saved along with the offer.</p>
    <p><b>Added by you.</b> After a fair or a message, when no offer is needed yet.</p>
    <p><b>From an offer you sent.</b> When the client asks for a call, it shows here and you get an e-mail.</p>
  </div>
  <div class="g-card">
    <p>The ones waiting for you come first. Press a lead and it opens beside the list: call or write, book the visit, or pick the day you call again.</p>
    <p><b>Make the offer</b> opens an offer with their name, phone, e-mail and address. If you typed the monthly bill, the consumption and the power are already worked out.</p>
    <div class="row"><div class="k">New lead</div><div class="v">Just arrived. These are the ones you call today.</div></div>
    <div class="row"><div class="k">Answered</div><div class="v">You replied and there is nothing to do for now.</div></div>
    <div class="row"><div class="k">Has an offer</div><div class="v">You carry on from the offer.</div></div>
    <div class="row"><div class="k">In the archive</div><div class="v">Not a fit right now. Put aside, not deleted.</div></div>
  </div>
  <div class="g-tip"><p>Note the channel each one came from (website, Facebook, referral), so you see which one brings you jobs.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">2</span><h2>The offer, in five steps</h2></div>
  <p class="g-lede">The amber button always takes you to the next step.</p>
  <div class="g-card">
    <div class="row"><div class="k">Client and home</div><div class="v">Name, phone, e-mail and address. The sun data for that place comes from the address. Without an e-mail, invoices can't go out by e-mail.</div></div>
    <div class="row"><div class="k">Consumption</div><div class="v">How many kWh the home uses a year, from the bill. If it says <b>to check</b>, the value is assumed: ask the client.</div></div>
    <div class="row"><div class="k">System</div><div class="v">The power, panels, inverter and battery. You can lay the panels out on the roof.</div></div>
    <div class="row"><div class="k">Price</div><div class="v">Your price per kW, the battery and the variants. Your margin is here too, and the client doesn't see it.</div></div>
    <div class="row"><div class="k">Offer</div><div class="v">How it looks to the client. You send it from here.</div></div>
  </div>
  <div class="g-card">
    <p>You set the price per kW once, in <b>Settings</b>, under <b>Prices &amp; calculations</b>. Every new offer starts from it.</p>
    <!--ON:catalog--><p><b>The catalog.</b> On the <b>Catalog</b> page you keep the products you install, with your prices. To begin, press <b>Load starter catalog</b> and correct the prices.</p><!--/ON--><!--OFF:catalog--><p><b>The equipment.</b> The Catalog page is off for now. You add the equipment on the offer itself.</p><!--/OFF-->
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">3</span><h2>Sending, and what comes next</h2></div>
  <p class="g-lede">An offer is Sent only once you have sent it.</p>
  <div class="g-card">
    <p><b>Sending.</b> The client gets a link with your logo. They can read the offer on a phone, download it and sign it there.</p>
    <p><b>Openings.</b> You see when they opened it and how many times. It's a good moment to call.</p>
    <p><b>If you change something.</b> The client keeps seeing the version you sent. A bar tells you what changed, and <b>Send as a new version</b> puts the new one on the same link.</p>
    <p><b>Signed on paper.</b> Choose <b>Mark as signed</b>. Before you confirm, you see which invoice it issues. After signing, the offer's figures stay fixed.</p>
    <p><b>Reminders.</b> Turn them on in <b>Settings</b>, under <b>Notifications</b>, where you also choose the days. They stop by themselves once the offer is signed, lost or declined.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">4</span><h2>The job, in seven steps</h2></div>
  <p class="g-lede">The same client page, after signing. The current step is open, with everything it needs.</p>
  <div class="g-card">
    <div class="row"><div class="k">Contract</div><div class="v">The offer is signed.</div></div>
    <div class="row"><div class="k">Advance</div><div class="v">Ticks itself when you record the payment of the first invoice.</div></div>
    <div class="row"><div class="k">Grid file</div><div class="v">The papers for the operator. Hand it in right after signing: this is where the longest wait is.</div></div>
    <div class="row"><div class="k">Equipment</div><div class="v">The list from the offer, to order.</div></div>
    <div class="row"><div class="k">Installation</div><div class="v">The crew's visit, the photos and the serial numbers.</div></div>
    <div class="row"><div class="k">Meter and contract</div><div class="v">The meter is in and the contract with the supplier is signed.</div></div>
    <div class="row"><div class="k">Handover</div><div class="v">The handover act, the warranties and the manuals for the client.</div></div>
  </div>
  <div class="g-card">
    <p><b>Invoices.</b> The starting plan is 50% on signing, 40% on installation and 10% on the meter. You can change it. The step's button tells you beforehand which invoice it issues.</p>
    <p><b>Jobs</b> shows every job by step and the money to collect. <b>Connections</b> shows the files at the operator and how many days each has waited.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">5</span><h2>Service, after the handover</h2></div>
  <p class="g-lede">For each system you see one verdict: what it produced this year against the offer.</p>
  <div class="g-card">
    <p><b>Readings.</b> They come from the inverter's portal, or you type them month by month.</p>
    <p><b>A weak month.</b> It shows separately, under the verdict. If it is far below the estimate, check the system even when the year is good.</p>
    <p><b>The button.</b> Where there is a problem, you send a crew. Otherwise you send the client a message with the month's production.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">6</span><h2>The figures, in the client's words</h2></div>
  <p class="g-lede">What you can explain when they ask.</p>
  <div class="g-card">
    <p><b>How many years it takes to pay back.</b> The offer shows three scenarios, not one figure:</p>
    <div class="nums">
      <div class="num-c" style="--bc:#C4543B"><div class="t">Conservative</div><p>Weaker sun, faster wear, prices that don't rise.</p></div>
      <div class="num-c" style="--bc:var(--amber)"><div class="t">Expected</div><p>The realistic middle.</p></div>
      <div class="num-c" style="--bc:var(--green)"><div class="t">Optimistic</div><p>Good sun and rising prices.</p></div>
    </div>
  </div>
  <div class="g-card">
    <p><b>How much is used in the home.</b> Power used on the spot is worth the tariff on the bill. The surplus sells for less. If very little is used in the home, say 8%, the system is <b>too big</b>.</p>
  </div>
  <div class="g-card">
    <p><b>The battery in Moldova.</b> Since the move to <b>net billing</b> (2024), the surplus is bought at the operator's published monthly price, around <b>{FEED} lei/kWh</b>, lower in spring and summer. Power from the grid costs about {RETAIL} lei. The difference, about <b>{GAP} lei/kWh</b>, is what a battery earns on each kWh it keeps, not the whole tariff.</p>
  </div>
  <div class="g-tip"><p>Choose the battery by the <b>evening</b> use. One that is too big only makes the system dearer.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">7</span><h2>What it costs</h2></div>
  <p class="g-lede">VoltMira Studio is free, with every feature. There is no subscription, no fee per job and no commission on what you sell.</p>
  <div class="plans">
    <div class="plan"><div class="pn">0 lei</div><div class="pd">a month</div></div>
    <div class="plan"><div class="pn">0 lei</div><div class="pd">per signed job</div></div>
    <div class="plan"><div class="pn">Unlimited</div><div class="pd">offers, jobs and colleagues</div></div>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">?</span><h2>Common questions</h2></div>
  <details><summary>Why does a battery sometimes make the payback longer?</summary><p>A battery costs money, and sometimes the saving it brings is smaller than its cost. Many clients choose it for the evenings and for power cuts, not only for the money.</p></details>
  <details><summary>The address wasn't found. What do I do?</summary><p>Try the name of the town: over a few kilometres the sun changes very little. If that fails too, the offer uses an average and tells you so.</p></details>
  <details><summary>Why does the client see other figures than I do?</summary><p>You changed the offer after sending it. Press <b>Send as a new version</b> and their link shows the new figures. A signed offer no longer changes.</p></details>
  <details><summary>I recorded a wrong step on a job. Can I correct it?</summary><p>Yes. Open the finished step: change the day, or press <b>Not done yet</b>. An invoice already issued stays issued.</p></details>
  <details><summary>Where do I change the logo and company details?</summary><p>In <b>Settings</b>, under <b>Company</b>. They show on every offer, invoice and PDF.</p></details>
  <details><summary>Does it work without signal?</summary><p>Jobs, Connections and Service also open without signal, if you have opened them on that phone before. Recorded steps are sent when the signal returns.</p></details>
  <details><summary>Who sees my clients' data?</summary><p>Only your company. You can download your offers as CSV at any time.</p></details>
</section>
`,

  ro: `
<div class="g-sun"></div>
<h1>Ghidul VoltMira Studio</h1>
<p class="g-sub">De la primul telefon până la sistemul care produce, în ordinea în care lucrezi.</p>

<section>
  <div class="g-h"><span class="g-n">›</span><h2>Tot drumul, pe scurt</h2></div>
  <p class="g-lede">Un client are o singură pagină, de la ofertă până la service. Fiecare lucru îl scrii o singură dată.</p>
  <div class="step"><span class="sn">1</span><div><h3>Clientul sună</h3><p>Apeși <b>Ofertă nouă</b> și scrii numele, telefonul, adresa și factura lunară. Contactul se salvează, iar oferta se deschide calculată.</p></div></div>
  <div class="step"><span class="sn">2</span><div><h3>Verifici oferta</h3><p>Treci prin cinci pași: clientul și casa, consumul, sistemul, prețul, oferta.</p></div></div>
  <div class="step"><span class="sn">3</span><div><h3>O trimiți</h3><p>Apeși <b>Trimite oferta</b> și alegi Viber, WhatsApp, Telegram, e-mail sau linkul copiat. Vezi când o deschide clientul.</p></div></div>
  <div class="step"><span class="sn">4</span><div><h3>Clientul semnează</h3><p>Oferta trece pe <b>Semnată</b>, iar pagina ei devine lucrarea, cu șapte pași.</p></div></div>
  <div class="step"><span class="sn">5</span><div><h3>Predai lucrarea</h3><p>După predare, sistemul apare în <b>Service</b>, unde compari ce produce cu ce ai promis.</p></div></div>
</section>

<section>
  <div class="g-h"><span class="g-n">1</span><h2>Contacte</h2></div>
  <p class="g-lede">Oamenii care ar putea cumpăra, toți într-un loc.</p>
  <div class="g-card">
    <p><b>Cum apar</b></p>
    <!--ON:page--><p><b>De pe pagina ta de estimare.</b> În <b>Setări</b>, la <b>Pagina de estimare</b>, îi alegi adresa și iei linkul și codul pentru site-ul tău. Fiecare cerere devine un contact.</p><!--/ON-->
    <p><b>Din fereastra Ofertă nouă.</b> Contactul se salvează odată cu oferta.</p>
    <p><b>Adăugate de tine.</b> După un târg sau un mesaj, când încă nu e nevoie de o ofertă.</p>
    <p><b>Dintr-o ofertă trimisă.</b> Când clientul cere să fie sunat, apare aici și primești un e-mail.</p>
  </div>
  <div class="g-card">
    <p>Cei care te așteaptă sunt primii. Apasă pe un contact și se deschide lângă listă: suni sau scrii, stabilești vizita ori alegi ziua în care suni din nou.</p>
    <p><b>Fă oferta</b> deschide o ofertă cu numele, telefonul, e-mailul și adresa din contact. Dacă ai scris factura lunară, consumul și puterea sunt deja calculate.</p>
    <div class="row"><div class="k">Contact nou</div><div class="v">Tocmai a sosit. Pe aceștia îi suni azi.</div></div>
    <div class="row"><div class="k">Contactat</div><div class="v">Ai răspuns și acum nu e nimic de făcut.</div></div>
    <div class="row"><div class="k">Are ofertă</div><div class="v">Continui din ofertă.</div></div>
    <div class="row"><div class="k">În arhivă</div><div class="v">Nu se potrivește acum. E pus deoparte, nu șters.</div></div>
  </div>
  <div class="g-tip"><p>Notează și canalul din care a venit (site, Facebook, recomandare), ca să vezi care îți aduce lucrări.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">2</span><h2>Oferta, în cinci pași</h2></div>
  <p class="g-lede">Butonul galben te duce mereu la pasul următor.</p>
  <div class="g-card">
    <div class="row"><div class="k">Client și casa</div><div class="v">Numele, telefonul, e-mailul și adresa. Din adresă se iau datele despre soare pentru locul acela. Fără e-mail, facturile nu pot pleca prin e-mail.</div></div>
    <div class="row"><div class="k">Consum</div><div class="v">Câți kWh folosește casa pe an, de pe factură. Dacă scrie <b>de verificat</b>, valoarea e presupusă: întreabă clientul.</div></div>
    <div class="row"><div class="k">Sistem</div><div class="v">Puterea, panourile, invertorul și bateria. Poți așeza panourile pe acoperiș.</div></div>
    <div class="row"><div class="k">Preț</div><div class="v">Prețul tău pe kW, bateria și variantele. Aici vezi și marja ta, pe care clientul nu o vede.</div></div>
    <div class="row"><div class="k">Oferta</div><div class="v">Cum arată pentru client. De aici o trimiți.</div></div>
  </div>
  <div class="g-card">
    <p>Prețul pe kW se pune o singură dată, în <b>Setări</b>, la <b>Prețuri și calcule</b>. Fiecare ofertă nouă pornește de la el.</p>
    <!--ON:catalog--><p><b>Catalogul.</b> În pagina <b>Catalog</b> pui produsele pe care le instalezi, cu prețurile tale. Pentru început, apasă <b>Încarcă catalog de start</b> și corectează prețurile.</p><!--/ON--><!--OFF:catalog--><p><b>Echipamentele.</b> Pagina Catalog e oprită deocamdată. Adaugi echipamentele direct pe ofertă.</p><!--/OFF-->
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">3</span><h2>Trimiterea și ce urmează</h2></div>
  <p class="g-lede">O ofertă e Trimisă abia după ce ai trimis-o.</p>
  <div class="g-card">
    <p><b>Trimiterea.</b> Clientul primește un link cu sigla ta. Poate citi oferta pe telefon, o poate descărca și o poate semna acolo.</p>
    <p><b>Deschiderile.</b> Vezi când a deschis-o și de câte ori. E un moment bun să suni.</p>
    <p><b>Dacă schimbi ceva.</b> Clientul vede în continuare versiunea trimisă. O bară îți spune ce s-a schimbat, iar <b>Trimite ca versiune nouă</b> pune versiunea nouă la același link.</p>
    <p><b>Semnată pe hârtie.</b> Alegi <b>Marchează semnată</b>. Înainte să confirmi, vezi ce factură se emite. După semnare, cifrele ofertei rămân fixe.</p>
    <p><b>Reamintirile.</b> Le pornești din <b>Setări</b>, la <b>Notificări</b>, unde alegi și zilele. Se opresc singure când oferta e semnată, pierdută sau refuzată.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">4</span><h2>Lucrarea, în șapte pași</h2></div>
  <p class="g-lede">Aceeași pagină a clientului, după semnare. Pasul curent e deschis, cu tot ce îi trebuie.</p>
  <div class="g-card">
    <div class="row"><div class="k">Contract</div><div class="v">Oferta e semnată.</div></div>
    <div class="row"><div class="k">Avans</div><div class="v">Se bifează singur când înregistrezi plata primei facturi.</div></div>
    <div class="row"><div class="k">Dosar de racordare</div><div class="v">Actele pentru operator. Depune-l imediat după semnare: aici se așteaptă cel mai mult.</div></div>
    <div class="row"><div class="k">Echipament</div><div class="v">Lista din ofertă, de comandat.</div></div>
    <div class="row"><div class="k">Montaj</div><div class="v">Vizita echipei de montaj, pozele și seriile.</div></div>
    <div class="row"><div class="k">Contor și contract</div><div class="v">Contorul e montat, iar contractul cu furnizorul e semnat.</div></div>
    <div class="row"><div class="k">Predare</div><div class="v">Actul de predare, garanțiile și manualele pentru client.</div></div>
  </div>
  <div class="g-card">
    <p><b>Facturile.</b> Planul de pornire e 50% la semnare, 40% la montaj și 10% la contor. Îl poți schimba. Butonul pasului îți spune dinainte ce factură emite.</p>
    <p><b>Lucrări</b> arată toate lucrările pe pași și banii de încasat. <b>Racordări</b> arată dosarele de la operator și de câte zile așteaptă fiecare.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">5</span><h2>Service, după predare</h2></div>
  <p class="g-lede">Pentru fiecare sistem vezi un singur verdict: cât a produs anul acesta față de ofertă.</p>
  <div class="g-card">
    <p><b>Citirile.</b> Vin din portalul invertorului sau le scrii tu, lună de lună.</p>
    <p><b>O lună slabă.</b> Apare separat, sub verdict. Dacă e mult sub estimare, verifică sistemul, chiar dacă anul e bun.</p>
    <p><b>Butonul.</b> Unde e o problemă trimiți echipa de montaj. În rest, trimiți clientului un mesaj cu producția lunii.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">6</span><h2>Cifrele, pe înțelesul clientului</h2></div>
  <p class="g-lede">Ce poți explica atunci când te întreabă.</p>
  <div class="g-card">
    <p><b>În câți ani se recuperează.</b> Oferta arată trei scenarii, nu o singură cifră:</p>
    <div class="nums">
      <div class="num-c" style="--bc:#C4543B"><div class="t">Prudent</div><p>Soare mai slab, uzură mai rapidă, prețuri care nu cresc.</p></div>
      <div class="num-c" style="--bc:var(--amber)"><div class="t">Așteptat</div><p>Mijlocul realist.</p></div>
      <div class="num-c" style="--bc:var(--green)"><div class="t">Optimist</div><p>Soare bun și prețuri în creștere.</p></div>
    </div>
  </div>
  <div class="g-card">
    <p><b>Cât se folosește în casă.</b> Curentul folosit pe loc valorează cât tariful din factură. Surplusul se vinde mai ieftin. Dacă se folosește foarte puțin în casă, de exemplu 8%, sistemul e <b>prea mare</b>.</p>
  </div>
  <div class="g-card">
    <p><b>Bateria în Moldova.</b> De la trecerea la <b>facturare netă</b> (2024), surplusul se cumpără la prețul lunar publicat de operator, în jur de <b>{FEED} lei/kWh</b>, mai mic primăvara și vara. Curentul din rețea costă circa {RETAIL} lei. Diferența, circa <b>{GAP} lei/kWh</b>, e câștigul bateriei la fiecare kWh păstrat, nu tariful întreg.</p>
  </div>
  <div class="g-tip"><p>Alege bateria după consumul de <b>seară</b>. Una prea mare doar scumpește sistemul.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">7</span><h2>Cât costă</h2></div>
  <p class="g-lede">VoltMira Studio este gratuit, cu toate funcțiile. Nu există abonament, taxă pe lucrare sau comision din ce vinzi.</p>
  <div class="plans">
    <div class="plan"><div class="pn">0 lei</div><div class="pd">pe lună</div></div>
    <div class="plan"><div class="pn">0 lei</div><div class="pd">pe lucrare semnată</div></div>
    <div class="plan"><div class="pn">Nelimitat</div><div class="pd">oferte, lucrări și colegi</div></div>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">?</span><h2>Întrebări frecvente</h2></div>
  <details><summary>De ce lungește uneori bateria recuperarea banilor?</summary><p>Bateria costă, iar uneori economia pe care o aduce e mai mică decât costul ei. Mulți clienți o aleg pentru curentul de seară și pentru penele de curent, nu doar pentru bani.</p></details>
  <details><summary>Adresa nu a fost găsită. Ce fac?</summary><p>Încearcă numele localității: pe câțiva kilometri soarele se schimbă foarte puțin. Dacă nici așa nu merge, oferta folosește o medie și îți spune acest lucru.</p></details>
  <details><summary>De ce vede clientul alte cifre decât mine?</summary><p>Ai schimbat oferta după ce ai trimis-o. Apasă <b>Trimite ca versiune nouă</b> și linkul lui arată cifrele noi. O ofertă semnată nu se mai schimbă.</p></details>
  <details><summary>Am făcut un pas greșit la lucrare. Îl pot corecta?</summary><p>Da. Deschide pasul încheiat: schimbi ziua sau apeși <b>Nu e făcut încă</b>. O factură deja emisă rămâne emisă.</p></details>
  <details><summary>Unde schimb sigla și datele firmei?</summary><p>În <b>Setări</b>, la <b>Companie</b>. Apar pe fiecare ofertă, factură și PDF.</p></details>
  <details><summary>Merge fără semnal?</summary><p>Lucrări, Racordări și Service se deschid și fără semnal, dacă le-ai mai deschis pe acel telefon. Pașii înregistrați se trimit când revine semnalul.</p></details>
  <details><summary>Cine vede datele clienților mei?</summary><p>Doar firma ta. Ofertele le poți descărca oricând în CSV.</p></details>
</section>
`,

  ru: `
<div class="g-sun"></div>
<h1>Руководство VoltMira Studio</h1>
<p class="g-sub">От первого звонка до работающей системы, в том порядке, в котором вы работаете.</p>

<section>
  <div class="g-h"><span class="g-n">›</span><h2>Весь путь коротко</h2></div>
  <p class="g-lede">У клиента одна страница, от предложения до сервиса. Всё вводится один раз.</p>
  <div class="step"><span class="sn">1</span><div><h3>Клиент звонит</h3><p>Нажмите <b>Новый расчёт</b> и введите имя, телефон, адрес и месячный счёт. Заявка сохранится, а предложение откроется уже рассчитанным.</p></div></div>
  <div class="step"><span class="sn">2</span><div><h3>Вы проверяете предложение</h3><p>Пять шагов: клиент и дом, потребление, система, цена, предложение.</p></div></div>
  <div class="step"><span class="sn">3</span><div><h3>Вы его отправляете</h3><p>Нажмите <b>Отправить предложение</b> и выберите Viber, WhatsApp, Telegram, e-mail или скопированную ссылку. Вы увидите, когда клиент его откроет.</p></div></div>
  <div class="step"><span class="sn">4</span><div><h3>Клиент подписывает</h3><p>Предложение получает статус <b>Подписана</b>, а его страница становится объектом с семью шагами.</p></div></div>
  <div class="step"><span class="sn">5</span><div><h3>Вы сдаёте объект</h3><p>После сдачи система появляется в разделе <b>Сервис</b>, где вы сравниваете выработку с обещанной.</p></div></div>
</section>

<section>
  <div class="g-h"><span class="g-n">1</span><h2>Заявки</h2></div>
  <p class="g-lede">Люди, которые могут купить, в одном месте.</p>
  <div class="g-card">
    <p><b>Как они появляются</b></p>
    <!--ON:page--><p><b>С вашей страницы расчёта.</b> В <b>Настройках</b>, в разделе <b>Страница расчёта</b>, выберите её адрес и возьмите ссылку и код для своего сайта. Каждый запрос становится заявкой.</p><!--/ON-->
    <p><b>Из окна нового предложения.</b> Заявка сохраняется вместе с предложением.</p>
    <p><b>Добавленные вами.</b> После выставки или сообщения, когда предложение ещё не нужно.</p>
    <p><b>Из отправленного предложения.</b> Когда клиент просит перезвонить, он появляется здесь, а вы получаете письмо.</p>
  </div>
  <div class="g-card">
    <p>Сначала те, кто вас ждёт. Нажмите на заявку, и она откроется рядом со списком: позвоните или напишите, назначьте выезд или выберите день, когда перезвоните.</p>
    <p><b>Сделать оферту</b> открывает предложение с именем, телефоном, e-mail и адресом клиента. Если указан месячный счёт, потребление и мощность уже рассчитаны.</p>
    <div class="row"><div class="k">Новая заявка</div><div class="v">Только что пришла. Таким звоните сегодня.</div></div>
    <div class="row"><div class="k">Ответили</div><div class="v">Вы ответили, сейчас делать ничего не нужно.</div></div>
    <div class="row"><div class="k">Есть оферта</div><div class="v">Дальше вы работаете в самом предложении.</div></div>
    <div class="row"><div class="k">В архиве</div><div class="v">Сейчас не подходит. Отложена, но не удалена.</div></div>
  </div>
  <div class="g-tip"><p>Отмечайте канал, из которого пришла заявка (сайт, Facebook, рекомендация), чтобы видеть, какой приносит работу.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">2</span><h2>Предложение в пять шагов</h2></div>
  <p class="g-lede">Жёлтая кнопка всегда ведёт к следующему шагу.</p>
  <div class="g-card">
    <div class="row"><div class="k">Клиент и дом</div><div class="v">Имя, телефон, e-mail и адрес. По адресу берутся данные о солнце для этого места. Без e-mail счета нельзя отправить по почте.</div></div>
    <div class="row"><div class="k">Потребление</div><div class="v">Сколько кВт·ч дом расходует в год, по счёту. Если написано <b>проверить</b>, значение предположительное: спросите клиента.</div></div>
    <div class="row"><div class="k">Система</div><div class="v">Мощность, панели, инвертор и батарея. Панели можно разместить на крыше.</div></div>
    <div class="row"><div class="k">Цена</div><div class="v">Ваша цена за кВт, батарея и варианты. Здесь же ваша маржа, клиент её не видит.</div></div>
    <div class="row"><div class="k">Предложение</div><div class="v">Как его увидит клиент. Отсюда вы его отправляете.</div></div>
  </div>
  <div class="g-card">
    <p>Цена за кВт указывается один раз, в <b>Настройках</b>, в разделе <b>Цены и расчёты</b>. С неё начинается каждое новое предложение.</p>
    <!--ON:catalog--><p><b>Каталог.</b> На странице <b>Каталог</b> хранятся товары, которые вы устанавливаете, с вашими ценами. Для начала нажмите <b>Загрузить стартовый каталог</b> и исправьте цены.</p><!--/ON--><!--OFF:catalog--><p><b>Оборудование.</b> Страница каталога пока выключена. Оборудование добавляется прямо в предложение.</p><!--/OFF-->
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">3</span><h2>Отправка и что дальше</h2></div>
  <p class="g-lede">Предложение считается отправленным, только когда вы его отправили.</p>
  <div class="g-card">
    <p><b>Отправка.</b> Клиент получает ссылку с вашим логотипом. Он может прочитать предложение на телефоне, скачать его и там же подписать.</p>
    <p><b>Открытия.</b> Вы видите, когда и сколько раз его открыли. Это хороший момент для звонка.</p>
    <p><b>Если вы что-то изменили.</b> Клиент по-прежнему видит отправленную версию. Полоса вверху скажет, что изменилось, а <b>Отправить как новую версию</b> поставит новую версию на ту же ссылку.</p>
    <p><b>Подписано на бумаге.</b> Выберите <b>Отметить подписанной</b>. До подтверждения видно, какой счёт будет выставлен. После подписания цифры не меняются.</p>
    <p><b>Напоминания.</b> Включаются в <b>Настройках</b>, в разделе <b>Уведомления</b>, там же выбираются дни. Они прекращаются сами, когда предложение подписано, проиграно или отклонено.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">4</span><h2>Объект в семь шагов</h2></div>
  <p class="g-lede">Та же страница клиента после подписания. Текущий шаг открыт, и в нём есть всё нужное.</p>
  <div class="g-card">
    <div class="row"><div class="k">Договор</div><div class="v">Предложение подписано.</div></div>
    <div class="row"><div class="k">Аванс</div><div class="v">Отмечается сам, когда вы записываете оплату первого счёта.</div></div>
    <div class="row"><div class="k">Документы на подключение</div><div class="v">Бумаги для оператора. Подайте их сразу после подписания: здесь самое долгое ожидание.</div></div>
    <div class="row"><div class="k">Оборудование</div><div class="v">Список из предложения, который нужно заказать.</div></div>
    <div class="row"><div class="k">Монтаж</div><div class="v">Визит бригады, фотографии и серийные номера.</div></div>
    <div class="row"><div class="k">Счётчик и договор</div><div class="v">Счётчик установлен, договор с поставщиком подписан.</div></div>
    <div class="row"><div class="k">Сдача</div><div class="v">Акт сдачи, гарантии и инструкции для клиента.</div></div>
  </div>
  <div class="g-card">
    <p><b>Счета.</b> Начальный план: 50% при подписании, 40% при монтаже и 10% при установке счётчика. Его можно изменить. Кнопка шага заранее говорит, какой счёт будет выставлен.</p>
    <p><b>Объекты</b> показывают все работы по шагам и деньги к получению. <b>Подключения</b> показывают документы у оператора и сколько дней ждёт каждый комплект.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">5</span><h2>Сервис после сдачи</h2></div>
  <p class="g-lede">Для каждой системы один вывод: сколько она выработала в этом году по сравнению с предложением.</p>
  <div class="g-card">
    <p><b>Показания.</b> Приходят из портала инвертора, или вы вводите их сами месяц за месяцем.</p>
    <p><b>Слабый месяц.</b> Показан отдельно, под выводом. Если он намного ниже оценки, проверьте систему, даже когда год хороший.</p>
    <p><b>Кнопка.</b> Где есть проблема, вы отправляете бригаду. В остальных случаях отправляете клиенту сообщение с выработкой за месяц.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">6</span><h2>Цифры понятно для клиента</h2></div>
  <p class="g-lede">Что можно объяснить, когда спросят.</p>
  <div class="g-card">
    <p><b>За сколько лет окупится.</b> Предложение показывает три сценария, а не одну цифру:</p>
    <div class="nums">
      <div class="num-c" style="--bc:#C4543B"><div class="t">Пессимистичный</div><p>Слабее солнце, быстрее износ, цены не растут.</p></div>
      <div class="num-c" style="--bc:var(--amber)"><div class="t">Ожидаемый</div><p>Реалистичная середина.</p></div>
      <div class="num-c" style="--bc:var(--green)"><div class="t">Оптимистичный</div><p>Хорошее солнце и растущие цены.</p></div>
    </div>
  </div>
  <div class="g-card">
    <p><b>Сколько используется дома.</b> Энергия, использованная сразу, стоит столько, сколько тариф в счёте. Излишек продаётся дешевле. Если дома используется очень мало, например 8%, система <b>слишком большая</b>.</p>
  </div>
  <div class="g-card">
    <p><b>Батарея в Молдове.</b> После перехода на <b>нетто-биллинг</b> (2024) излишек покупают по месячной цене, которую публикует оператор: около <b>{FEED} лея/кВт·ч</b>, весной и летом ниже. Энергия из сети стоит около {RETAIL} лея. Разница, около <b>{GAP} лея/кВт·ч</b>, и есть заработок батареи на каждом сохранённом кВт·ч, а не весь тариф.</p>
  </div>
  <div class="g-tip"><p>Выбирайте батарею по <b>вечернему</b> потреблению. Слишком большая только удорожает систему.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">7</span><h2>Сколько стоит</h2></div>
  <p class="g-lede">VoltMira Studio бесплатна, со всеми функциями. Нет подписки, платы за объект и комиссии с ваших продаж.</p>
  <div class="plans">
    <div class="plan"><div class="pn">0 лей</div><div class="pd">в месяц</div></div>
    <div class="plan"><div class="pn">0 лей</div><div class="pd">за подписанный объект</div></div>
    <div class="plan"><div class="pn">Без ограничений</div><div class="pd">предложения, объекты и коллеги</div></div>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">?</span><h2>Частые вопросы</h2></div>
  <details><summary>Почему батарея иногда удлиняет окупаемость?</summary><p>Батарея стоит денег, и иногда экономия от неё меньше её цены. Многие клиенты берут её ради вечера и на случай отключений, а не только ради денег.</p></details>
  <details><summary>Адрес не найден. Что делать?</summary><p>Попробуйте название населённого пункта: на нескольких километрах солнце почти не меняется. Если и это не поможет, предложение возьмёт среднее значение и сообщит об этом.</p></details>
  <details><summary>Почему клиент видит не те цифры, что я?</summary><p>Вы изменили предложение после отправки. Нажмите <b>Отправить как новую версию</b>, и его ссылка покажет новые цифры. Подписанное предложение больше не меняется.</p></details>
  <details><summary>Я отметил не тот шаг. Можно исправить?</summary><p>Да. Откройте завершённый шаг: измените день или нажмите <b>Ещё не сделано</b>. Уже выставленный счёт остаётся выставленным.</p></details>
  <details><summary>Где изменить логотип и данные компании?</summary><p>В <b>Настройках</b>, в разделе <b>Компания</b>. Они появляются на каждом предложении, счёте и PDF.</p></details>
  <details><summary>Работает ли без связи?</summary><p>Объекты, Подключения и Сервис открываются и без связи, если вы уже открывали их на этом телефоне. Записанные шаги отправятся, когда связь вернётся.</p></details>
  <details><summary>Кто видит данные моих клиентов?</summary><p>Только ваша компания. Предложения можно в любой момент скачать в CSV.</p></details>
</section>
`,
  uk: `
<div class="g-sun"></div>
<h1>Ваш довідник VoltMira</h1>
<p class="g-sub">Як збирати заявки, складати чесний розрахунок і надсилати пропозицію, якій клієнт довіряє. Тримайте вкладку відкритою.</p>

<section>
  <div class="g-h"><span class="g-n">›</span><h2>Увесь процес за п’ять кроків</h2></div>
  <p class="g-lede">Усе інше в посібнику лише деталі одного з цих кроків.</p>
  <div class="step"><span class="sn">1</span><div><h3>Спіймайте заявку</h3><p><!--ON:page-->Відвідувач просить розрахунок на вашій сторінці, або ви додаєте його самі після дзвінка.<!--/ON--><!--OFF:page-->Додайте людину після дзвінка, повідомлення чи виставки.<!--/OFF--> Вона потрапляє у вхідні <b>Заявки</b>.</p></div></div>
  <div class="step"><span class="sn">2</span><div><h3>Перетворіть на розрахунок</h3><p>Натисніть <b>Створити розрахунок</b> на заявці: відкриється новий розрахунок із уже вписаним ім’ям. Задайте розмір системи й річне споживання.</p></div></div>
  <div class="step"><span class="sn">3</span><div><h3>Надішліть відстежувану пропозицію</h3><p>Створіть посилання на пропозицію з вашим логотипом і надішліть у Viber, WhatsApp або поштою. Жодних вкладень.</p></div></div>
  <div class="step"><span class="sn">4</span><div><h3>Бачте, коли відкриють</h3><p>Ви отримуєте сповіщення в момент відкриття: скільки разів і як довго. Зателефонуйте, поки пропозиція в клієнта на екрані.</p></div></div>
  <div class="step"><span class="sn">5</span><div><h3>Вигравайте</h3><p>Клієнт приймає одним дотиком прямо в пропозиції. Розрахунок переходить у <b>Виграно</b>, а робота з’являється в розділі <b>Об’єкти</b>.</p></div></div>
</section>

<section>
  <div class="g-h"><span class="g-n">1</span><h2>Вхідні заявки &amp; звідки вони приходять</h2></div>
  <p class="g-lede">Заявки це люди, які можуть купити. VoltMira тримає їх в одному місці, щоб ніхто не загубився.</p>
  <div class="g-card">
    <p><b>Як з’являються заявки:</b></p>
    <!--ON:page--><p><b>З вашої сторінки розрахунку.</b> У <b>Налаштуваннях</b>, у розділі <b>Сторінка розрахунку</b>, оберіть її адресу й візьміть посилання та код для свого сайту. Кожен запит звідти стає заявкою.</p><!--/ON-->
    <p><b>Вручну.</b> Після дзвінка чи виставки додайте людину самі, щоб не забути передзвонити.</p>
    <p><b>З пропозиції.</b> Коли клієнт просить передзвонити з надісланої пропозиції, він з’являється як гаряча заявка, а ви отримуєте лист.</p>
  </div>
  <div class="g-card">
    <p><b>Робота з вхідними</b>: переводьте заявку між статусами в міру роботи:</p>
    <div class="row"><div class="k">Нові</div><div class="v">Щойно прийшли. Їм телефонуйте сьогодні.</div></div>
    <div class="row"><div class="k">Зв’язалися</div><div class="v">Ви написали; чекаєте на відповідь.</div></div>
    <div class="row"><div class="k">З пропозицією</div><div class="v">Ви зробили розрахунок: заявка й розрахунок пов’язані.</div></div>
    <div class="row"><div class="k">В архіві</div><div class="v">Не підійшов або охолов. Прибрано, але не видалено.</div></div>
  </div>
  <div class="g-tip"><p>Натисніть <b>Змінити</b> на будь-якій заявці, щоб виправити ім’я, телефон і пошту прямо у вхідних, і позначте <b>канал</b>, з якого вона прийшла (сайт, Facebook, Viber, рекомендація, холодний дзвінок), щоб зрозуміти, який із них реально окупається.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">2</span><h2>Складання розрахунку</h2></div>
  <p class="g-lede">Розрахунок це кілька чесних параметрів. Ось що означає кожен.</p>
  <div class="g-card">
    <div class="row"><div class="k">Ринок <small>MD / UA / RO</small></div><div class="v">Молдова й Україна (нетбілінг) або Румунія (щомісячний залік за ціною енергії). Автоматично задає тарифні правила.</div></div>
    <div class="row"><div class="k">Розмір системи <small>кВт</small></div><div class="v">Наскільки велика установка: головний чинник і вартості, і генерації.</div></div>
    <div class="row"><div class="k">Річне споживання <small>кВт·год / рік</small></div><div class="v">Скільки енергії клієнт витрачає за рік: візьміть річний підсумок із рахунку. Визначає, скільки сонячної енергії використовується, а скільки експортується.</div></div>
    <div class="row"><div class="k">Ціна електроенергії <small>за кВт·год</small></div><div class="v">Скільки клієнт платить за кВт·год. Заповнено чинним тарифом оператора (Молдова ≈ {RETAIL} лея); вкажіть реальну ціну з рахунку.</div></div>
    <div class="row"><div class="k">Батарея <small>необов’язково, кВт·год</small></div><div class="v">Додає накопичувач. Введіть корисну ємність, і вартість, і вигода зростають разом із нею. У Молдові окупається (див. нижче).</div></div>
    <div class="row"><div class="k">Специфікація обладнання <small>необов’язково</small></div><div class="v">Виберіть реальні панелі, інвертор і батарею зі свого каталогу або з бібліотеки обладнання, або заповніть систему автоматично під вибрану потужність. Показує різницю між ціною пропозиції та реальною вартістю обладнання.</div></div>
  </div>
  <div class="g-tip"><p>Введіть <b>адресу</b> клієнта, і VoltMira візьме реальну інсоляцію саме для цього даху із супутникових даних: цифри для <i>його</i> будинку, а не середні по країні.</p></div>
</section>

<section>
  <div class="g-h"><span class="g-n">3</span><h2>Каталог обладнання</h2></div>
  <p class="g-lede">Ваша власна бібліотека панелей, інверторів і батарей, щоб вартість розрахунку бралася з реального обладнання, а не з круглої прикидки.</p>
  <div class="g-card">
    <!--ON:catalog--><p><b>Зберіть один раз.</b> На сторінці <b>Каталог</b> додайте товари, які ви реально встановлюєте, із цінами. Уперше тут? Натисніть <b>Завантажити стартовий каталог</b>: готовий набір популярних панелей, інверторів і батарей, потім поставте ціни своїх постачальників.</p><!--/ON--><!--OFF:catalog--><p><b>Просто в розрахунку.</b> Сторінку каталогу поки вимкнено; додавайте обладнання просто в розрахунок.</p><!--/OFF-->
    <p><b>Він задає реальну вартість.</b> Коли ви додаєте обладнання в розрахунок, специфікація замінює приблизну оцінку в €/кВт, тож цифра, яку бачить клієнт, це ваша справжня вартість.</p>
    <p><b>Виглядає солідно.</b> Додайте URL фото до будь-якого товару, і воно покажеться акуратною мініатюрою: зручно, коли клієнт хоче побачити, що саме ставиться на дах.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">4</span><h2>Розуміння цифр</h2></div>
  <p class="g-lede">Саме це вирізняє VoltMira, і саме це ви можете впевнено пояснити.</p>
  <div class="g-card">
    <p><b>Окупність: три чесні сценарії.</b> Замість однієї гарної цифри кожен розрахунок показує три, щоб клієнт вам довіряв:</p>
    <div class="nums">
      <div class="num-c" style="--bc:#C4543B"><div class="t">Песимістичний</div><p>Не пощастило: слабше сонце, швидше зношування, ціни не ростуть.</p></div>
      <div class="num-c" style="--bc:var(--amber)"><div class="t">Очікуваний</div><p>Реалістична середина: те, що ви запропонуєте.</p></div>
      <div class="num-c" style="--bc:var(--green)"><div class="t">Оптимістичний</div><p>Сильне сонце, зростаючі ціни.</p></div>
    </div>
  </div>
  <div class="g-card">
    <p><b>% власного споживання.</b> Частка сонячної енергії, яку будинок реально <i>використовує</i>, а не експортує. Більше це краще: власно спожита енергія коштує повну роздрібну ціну, експорт оплачується за низьким тарифом. Дуже низьке значення (скажімо, 8%) означає, що система <b>завелика</b> для цього будинку; зменште її або додайте батарею.</p>
  </div>
  <div class="g-card">
    <p><b>Батарея &amp; перевага Молдови.</b> Відколи Молдова перейшла на <b>нетбілінг</b> (2024), експортована енергія викуповується за опублікованою оператором середньомісячною ціною: близько <b>{FEED} лея/кВт·год</b> (≈ €{FEED_EUR}), і найнижче навесні та влітку, коли дах віддає найбільше, а енергія, яку ви використовуєте, коштує за роздрібним тарифом, ≈ {RETAIL} лея (€{RETAIL_EUR}). Різниця приблизно <b>{GAP} лея/кВт·год</b>: це й є заробіток батареї на кожній збереженій кВт·год. Не весь тариф, як часто пишуть у пропозиціях, але достатньо, щоб у Молдові батарея справді додавала економії.</p>
    <div class="g-tip"><p>Добирайте батарею під <b>вечір</b>, а не «якомога більшу»: надмірна батарея лише додає витрат.</p></div>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">5</span><h2>Відстежувані пропозиції</h2></div>
  <p class="g-lede">Те, що закриває угоди: ви завжди знаєте, на якому етапі клієнт.</p>
  <div class="g-card">
    <p><b>Надсилання.</b> У редакторі натисніть <b>Надіслати пропозицію</b>: отримаєте посилання з вашим логотипом та ім’ям. Надішліть у Viber, WhatsApp або поштою, нічого завантажувати не потрібно.</p>
    <p><b>Що бачить клієнт.</b> Чиста сторінка з трьома сценаріями окупності, щомісячною економією, вашими припущеннями й кнопкою <b>Прийняти</b>.</p>
    <p><b>Відстеження.</b> Ви отримуєте сповіщення в момент відкриття й бачите, як часто і як довго дивилися: сигнал зателефонувати саме вчасно.</p>
    <p><b>Зафіксовано &amp; чесно.</b> Після надсилання пропозиція фіксує цифри. Зміна розрахунку пізніше ніколи не змінює те, що бачив клієнт.</p>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">6</span><h2>Скільки коштує</h2></div>
  <p class="g-lede">VoltMira Studio безкоштовна для будь-якого монтажника, з усіма функціями й без обмежень на пропозиції, проєкти чи людей. Немає підписки, плати за об’єкт і комісії з ваших продажів.</p>
  <div class="plans">
    <div class="plan hot"><div class="pn">0 лей</div><div class="pd">на місяць</div></div>
    <div class="plan"><div class="pn">0 лей</div><div class="pd">за виграний об’єкт</div></div>
    <div class="plan"><div class="pn">Без обмежень</div><div class="pd">пропозиції, проєкти й колеги</div></div>
  </div>
</section>

<section>
  <div class="g-h"><span class="g-n">?</span><h2>Часті запитання</h2></div>
  <details><summary>Чому батарея іноді подовжує окупність?</summary><p>Батарея додає реальну вартість за кожну кВт·год ємності. У Молдові вона додає й економію, але якщо економія менша за додаткову вартість, окупність трохи розтягується. Це чесно: батареї часто потрібні для вечірнього резерву й незалежності не менше, ніж заради економії. За румунського нетметерингу 1:1 батарея майже не додає економії, тому там завжди подовжує окупність.</p></details>
  <details><summary>Адреса не підтягнула дані про сонце: що робити?</summary><p>Іноді дуже нову або сільську адресу не розпізнано. Спробуйте найближчий орієнтир або назву населеного пункту: інсоляція майже не змінюється на кількох кілометрах. Якщо все одно не завантажується, розрахунок використовує розумне регіональне середнє.</p></details>
  <details><summary>Чи можна змінити логотип і дані компанії?</summary><p>Так, у <b>Налаштуваннях</b>. Ваш логотип, назва, валюта й мова автоматично з’являються на кожній пропозиції та PDF.</p></details>
  <details><summary>Надіслана пропозиція показує не ті цифри, що мій розрахунок зараз.</summary><p>Так задумано: надіслана пропозиція зафіксована, щоб клієнт завжди бачив обіцяне. Якщо ви змінили розрахунок, знову натисніть <b>Надіслати пропозицію</b>, потім <b>Надіслати як нову версію</b>: те саме посилання покаже нову версію. Після того як клієнт прийняв пропозицію, цифри не змінюються.</p></details>
  <details><summary>У чому різниця між заявкою та розрахунком?</summary><p><b>Заявка</b> це людина, яка може купити. <b>Розрахунок</b> це конкретний сонячний розрахунок для неї. Один клік перетворює заявку на розрахунок, і вони лишаються пов’язаними, щоб бачити, звідки прийшла угода.</p></details>
  <details><summary>Чи в безпеці дані моїх клієнтів?</summary><p>Так. Дані зберігаються на серверах у ЄС, кожна компанія бачить лише власні проєкти, і ви будь-коли можете експортувати все в CSV: нічого не заблоковано.</p></details>
</section>
`,
};

// Give each section an anchor and collect its heading for the TOC.
const decode = (h) => h.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ");
function withAnchors(src) {
  const toc = [];
  const html = src
    .replace('<div class="g-sun"></div>', "")
    .replace(/<section>(\s*<div class="g-h"><span class="g-n">([^<]*)<\/span><h2>([\s\S]*?)<\/h2>)/g, (_, head, n, title) => {
      const id = "g-" + (toc.length + 1);
      toc.push({ id, n, title: decode(title) });
      return `<section id="${id}">${head}`;
    });
  return { html, toc };
}

// The prices the guide quotes are the ones the quotes are worked out with today (the tariff rule in force, lib/tariffRules.js). Written into
// the text they stayed at 3.66 lei a kWh after the tariff became 4.58 (2026-12-28).
function withPrices(src, lang) {
  const r = mdTariffFor({ market: "MD" }, null, mdDayKey(Date.now()), FX.MDL);
  if (!r) return src;
  const n = (v, d) => v.toLocaleString({ ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
  const retail = r.retailFlatMdl, feed = r.exportMdlPerKwh;
  const v = { RETAIL: n(retail, 2), RETAIL_EUR: n(retail / FX.MDL, 2), FEED: n(feed, 1), FEED_EUR: n(feed / FX.MDL, 2), GAP: n(retail - feed, 1) };
  return src.replace(/\{(RETAIL|RETAIL_EUR|FEED|FEED_EUR|GAP)\}/g, (_, k) => v[k]);
}

export default async function GuidePage() {
  const co = await currentCompany();
  const lang = normLang(co?.lang);
  // the chapters say what this workspace really has: the catalogue and the public estimate page can each be off
  const { html, toc } = withAnchors(withPrices(bySwitch(HTML[lang] || HTML.en, { catalog: catalogOn(), page: estimatePageOn() }), lang));
  return (
    <div className="dx gx">
      <style dangerouslySetInnerHTML={{ __html: CSS }} />
      <div className="gx-layout">
        <aside className="gx-toc"><GuideToc items={toc} label={t("guide_toc", lang)} /></aside>
        <article className="guide" dangerouslySetInnerHTML={{ __html: html }} />
      </div>
    </div>
  );
}
