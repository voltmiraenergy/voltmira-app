/* VoltMira offer check, concept 2. A clickable prototype: the example offers are invented, and the figures are
   approximations of what the real engine computes (sun data from PVGIS, tariff from the supplier's tables). */
(function () {
"use strict";

/* ------------------------------------------------------------------ words, in three languages */
var T = {
ro: {
  fw_prod:"producția", fw_save:"economia", fw_pay:"amortizarea",
  peek_cap:"Răspunsul, pe o ofertă exemplu",
  md_h:"Soarele de deasupra casei tale, nu o medie pe țară", md_p:"Producția depinde de locul exact, de direcția și de înclinarea acoperișului. De aceea verificăm fiecare ofertă pentru adresa ta, cu datele de soare PVGIS ale Comisiei Europene.", md_cap:"Orheiul Vechi. Foto: Diego Delso, CC BY-SA 4.0, decupată.",
  kite_cap:"Apus în Moldova. Foto: Evghenii Pitica, CC BY-SA 4.0.",
  foot3:"Fotografii: Robert So (Pexels), Matt Bango (StockSnap, CC0), Diego Delso și Evghenii Pitica (Wikimedia Commons, CC BY-SA 4.0), redimensionate și decupate.",
  alt_house:"O casă cu acoperiș de țiglă și panouri solare negre, pe un deal însorit", alt_orhei:"Valea de la Orheiul Vechi, cu stâncile și râul Răut, sub un cer senin",
  nav_disc:"Descoperă", nav_verify:"Verifică o ofertă", nav_how:"Cum verificăm",
  kicker:"Verificare independentă și gratuită",
  h1a:"Ai primit o ofertă solară?", h1b:"Verific-o înainte să semnezi.",
  lead:"Încarcă oferta și spune-ne unde e acoperișul. În trei minute afli dacă producția, economia și prețul țin, și ce să-l întrebi pe instalator.",
  drop_h:"Pune aici oferta", drop_p:"PDF, Excel sau poze cu paginile. Se citește în browserul tău.",
  drop_pick:"Alege fișierul", drop_cam:"Fotografiază oferta", drop_over:"Lasă fișierul aici",
  or:"sau", type_h:"Scrie cifrele de mână", type_p:"Doar prețul și puterea panourilor sunt obligatorii. Durează un minut.",
  f1:"Nu vindem panouri și nu luăm comision de la instalatori.",
  f2:"Date de soare PVGIS pentru adresa ta, cu sursa la fiecare cifră.",
  f3:"Fișierul rămâne la tine. Nu păstrăm nimic fără acordul tău.",
  peek_k:"Verdict",
  peek_v:"Nu semna încă. Două cifre din ofertă nu se adună.",
  peek_q:"{n} întrebări gata de trimis instalatorului", peek_go:"Vezi exemplul",
  how_h:"Trei pași, fără cont", how_p:"Nu-ți cerem nume, telefon sau e-mail. Ne trebuie oferta și acoperișul.",
  s1_h:"Oferta", s1_p:"Încarci fișierul sau scrii cifrele. Tu confirmi ce am citit.", s1_t:"Un minut",
  s2_h:"Casa ta", s2_p:"Adresa, încotro privește acoperișul și cât plătești pe lumină.", s2_t:"Un minut",
  s3_h:"Verdictul", s3_p:"Ce e în regulă, ce trebuie clarificat și întrebările gata de trimis pe WhatsApp.", s3_t:"Pe loc",
  ex_h:"N-ai o ofertă la îndemână?", ex_p:"Deschide un exemplu și vezi cum arată verificarea de la cap la coadă.",
  ex_note:"Ofertele exemplu sunt inventate pentru demonstrație. Nu sunt ale unui instalator real.", ex_go:"Deschide exemplul",
  faq_h:"Întrebări frecvente",
  q1:"Costă ceva?", a1:"Nu. Verificarea e gratuită, iar VoltMira nu primește bani de la instalatori.",
  q2:"Ce se întâmplă cu fișierul meu?", a2:"Fișierul e citit în browserul tău. Înainte să trimitem ceva, îți arătăm exact ce pleacă și poți acoperi numele, adresa sau semnătura.",
  q3:"Îmi spuneți dacă prețul e corect?", a3:"Îți arătăm prețul pe kWp și îl comparăm cu alte oferte pe care le verifici. Un preț de piață cu sursă publică nu există încă în Moldova, așa că nu dăm un verdict pe preț fără el.",
  q4:"Înlocuiește un inginer?", a4:"Nu. E o verificare preliminară a cifrelor ofertei, din date publice. Proiectul tehnic rămâne treaba instalatorului.",
  back:"Înapoi", exit:"Ieși", p1:"1. Oferta", p2:"2. Casa ta", p3:"3. Verdictul",
  rd_h:"Am citit oferta. Uită-te peste cifrele care contează.",
  rd_sum:"{n} panouri de {w} W ({kwp} kWp), invertor de {inv} kW{bat}, {price}, de la {who}.", rd_bat:", baterie de {bat} kWh",
  concept_file:"În acest concept, orice fișier deschide oferta exemplu. Pe site, oferta ta e citită pe bune.",
  rd_act_p:"Le poți corecta oricând, și din rezultat.", rd_go:"Cifrele sunt corecte",
  src_page:"pagina {p}", src_lines:"adunat din rânduri", edit:"Corectează", done:"Gata",
  flag_inv:"Nu apare scris în ofertă. L-am dedus din rânduri, verifică-l.",
  k_price:"Preț total", k_kwp:"Panouri", k_inv:"Invertor", k_bat:"Baterie", k_prod:"Producție promisă pe an", k_save:"Economie promisă pe an", k_pay:"Amortizare promisă",
  ty_h:"Scrie cifrele din ofertă", ty_p:"Le găsești de obicei pe prima pagină. Cu cât scrii mai multe, cu atât verificăm mai mult.",
  ty_price:"Prețul total, cu TVA", ty_kwp:"Puterea panourilor", ty_kwp_h:"Numărul de panouri ori puterea unuia, de exemplu 12 x 550 W = 6,6 kWp.",
  ty_bat:"Baterie", ty_bat_no:"Fără", ty_bat_yes:"Cu baterie", ty_more:"Ce promite oferta (opțional, dar util)",
  ty_prod:"Producție pe an", ty_save:"Economie pe an", ty_pay:"Se amortizează în", ty_seller:"Instalatorul", opt:"(opțional)", years:"ani",
  ty_der:"Asta înseamnă {v} pe fiecare kWp instalat.",
  ty_err:"Scrie prețul și puterea panourilor ca să putem verifica.",
  ty_act_p:"Nimic nu pleacă de pe telefonul tău până nu ceri verificarea.", next:"Mai departe",
  hm_h:"Unde e acoperișul și cât consumi?", hm_p:"Comparăm oferta cu soarele de deasupra casei tale și cu tariful pe care îl plătești. Dacă nu știi un răspuns, lasă-l așa.",
  hm_addr:"Adresa acoperișului", hm_addr_ph:"Strada, numărul, localitatea", hm_loc:"Locația mea",
  hm_found:"Găsit pe hartă: {a}", hm_sup:"Furnizorul de energie:", dk:"Nu știu",
  hm_roof:"Acoperișul", hm_dir:"Încotro privește", hm_tilt:"Cât e de înclinat",
  d_N:"N", d_NE:"NE", d_E:"E", d_SE:"SE", d_S:"S", d_SW:"SV", d_W:"V", d_NW:"NV", d_x:"Nu știu",
  t_10:"Plat, 10°", t_20:"Puțin, 20°", t_35:"Obișnuit, 35°", t_45:"Abrupt, 45°", t_x:"Nu știu",
  hm_use:"Cât curent folosești", hm_bill_m:"Factura pe lună", hm_kwh_m:"kWh pe an",
  hm_bill_u:"MDL pe lună, în medie", hm_bill_h:"Cam {k} kWh pe an, la tariful furnizorului.",
  hm_kwh:"Consum pe an", hm_kwh_h:"E pe factura de la sfârșitul anului, sau adună cele 12 facturi.",
  hm_act_p:"Adresa merge la OpenStreetMap și PVGIS. Nu o păstrăm.", hm_go:"Arată verdictul",
  ld_h:"Verificăm oferta", ld1:"Găsim acoperișul pe hartă", ld2:"Luăm datele de soare PVGIS pentru el", ld3:"Calculăm producția și economia", ld4:"Comparăm cu ce promite oferta",
  v_meta:"Verificat pe 21 decembrie 2026. Instalator: {who}.", v_meta_x:"Verificat pe 21 decembrie 2026.",
  v_bad:"Nu semna încă. Am găsit {n} în ofertă.", v_bad_n1:"o problemă", v_bad_n:"{n} probleme",
  v_ask:"Arată bine, dar clarifică {n} înainte să semnezi.", v_ask_n1:"un lucru", v_ask_n:"{n} lucruri",
  v_ok:"Cifrele ofertei se potrivesc cu datele noastre.",
  v_p_bad:"Cere-i instalatorului să le explice sau să le corecteze, în scris.",
  v_p_ask:"Nimic nu e greșit, dar sunt lucruri pe care oferta nu le spune.",
  v_p_ok:"Mai pune întrebările de rutină și, dacă poți, compar-o cu încă o ofertă.",
  v_p_fine:" {list} se potrivesc cu ce am calculat noi.", v_p_fine1:" {list} se potrivește cu ce am calculat noi.", and:" și ",
  v_demo:"Ofertă inventată pentru demonstrație. În concept, cifrele sunt aproximative.",
  v_ask_btn:"Trimite cele {n} întrebări", v_ask_btn1:"Trimite întrebarea", v_cmp:"Compară cu altă ofertă",
  sc_prod:"Producție", sc_save:"Economie", sc_pay:"Amortizare", sc_price:"Preț",
  s_ok:"Realistă", s_ok_m:"Realistă", s_pru:"Prudentă", s_ask:"De clarificat", s_bad:"Prea optimistă", s_un:"Nu se poate judeca", s_none:"Nu e în ofertă",
  sc_band:"Datele noastre: între {a} și {b}", sc_per:"{v} pe kWp", sc_price_d:"Nu există încă un preț de piață cu sursă publică.",
  pr_h_bad:"Probleme de rezolvat", pr_h_ask:"De clarificat", pr_h_none:"Nicio problemă găsită", pr_none:"Cifrele se adună, iar promisiunile se încadrează în datele noastre.",
  ask_l:"Întreabă: ",
  p_arith1_t:"Un rând din ofertă nu se adună", p_arith1_p:"La rândul 3, cantitatea ori prețul dă 21.500 MDL, dar scrie 2.150 MDL.", p_arith1_q:"La rândul 3, cantitatea ori prețul nu dă totalul rândului. Care cifră e corectă?",
  p_arith2_t:"Totalul nu e suma rândurilor", p_arith2_p:"Rândurile fac 49.747 MDL cu TVA, dar totalul ofertei e 72.967 MDL, cu 32% mai mult.", p_arith2_q:"Rândurile fac 49.747 MDL, dar totalul e 72.967 MDL. Din ce se compune diferența?",
  p_prod_t:"Producția promisă e peste datele de soare", p_prod_p:"Oferta promite {o}, iar pentru acoperișul tău datele dau cel mult {h}.", p_prod_q:"Cum ați calculat producția de {o} pe an? Ce date de soare și ce pierderi ați folosit?",
  p_save_t:"Economia promisă e prea mare", p_save_p:"Oferta promite {o} pe an. La tariful tău ies cel mult {h}.", p_save_q:"Cum ați calculat economia de {o} pe an? Ce tarif și ce consum propriu ați folosit?",
  p_pay_t:"Amortizarea promisă e prea rapidă", p_pay_p:"Oferta spune {o}. Din calculele noastre ies cel puțin {l}.", p_pay_q:"Cum ați ajuns la o amortizare de {o}?",
  p_fit_t:"Sistemul produce mai mult decât consumi", p_fit_p:"Ar produce cam {p}% din consumul tău de {u} pe an. Surplusul e plătit mai ieftin decât îl cumperi.", p_fit_q:"Sistemul produce cam {p}% din consumul meu. Cum e plătit surplusul și n-ar fi mai potrivit un sistem mai mic?",
  p_fit2_t:"Sistemul acoperă puțin din consum", p_fit2_p:"Ar produce cam {p}% din consumul tău de {u} pe an.", p_fit2_q:"Sistemul acoperă doar {p}% din consumul meu. Merită unul mai mare pe acoperișul meu?",
  p_miss_t:"Lipsesc {n} lucruri importante", p_miss_t1:"Lipsește un lucru important", p_miss_p:"Oferta nu spune nimic despre: {list}.", p_miss_q:"Sunt incluse în preț: {list}? Cine se ocupă de ele?",
  p_up_t:"Plătești 80% înainte de montaj", p_up_p:"De obicei prima plată e de 30 la 50%, restul după montaj și racordare.", p_up_q:"Putem plăti mai puțin în avans, iar restul după montaj și racordare?",
  q_model:"Ce marcă și ce model exact au panourile, invertorul și bateria? Trimiteți-mi fișele tehnice.",
  q_cut:"La o pană de curent, ce rămâne pornit, cu ce putere și cât timp, cu bateria plină?",
  q_war:"Ce garanție dați pe montaj și pe invertor, și cine răspunde dacă apare o problemă?",
  q_grid:"Cine face cererea de racordare la rețea și e inclusă în preț?",
  q_h:"Întreabă-l pe instalator", q_p:"Gata scrise. Atinge o întrebare ca s-o scoți din listă.", q_copy:"Copiază", q_copied:"Copiat",
  q_tip:"Un instalator serios răspunde în scris. Când primești răspunsul, verifică oferta nouă și vezi ce s-a schimbat.",
  q_intro:"Bună ziua. Am câteva întrebări despre oferta pentru sistemul solar:", q_subj:"Întrebări despre oferta solară",
  q_why_problem:"Din problemele găsite", q_why_std:"Întrebare de rutină",
  nl_h:"Promisiunile ofertei, față de datele noastre", nl_p:"Banda verde e ce iese din datele de soare pentru acoperișul tău și din tariful tău. Bara e ce promite oferta.",
  nl_prod:"Producție pe an", nl_save:"Economie pe an", nl_pay:"Amortizare", nl_off:"Oferta: {v}", nl_none:"Oferta nu dă această cifră.",
  lg_band:"Intervalul nostru", lg_off:"Ce promite oferta",
  cov_h:"Ce include oferta", cov_p:"Ce scrie de obicei într-o ofertă completă, rând cu rând.",
  c_in:"Inclus", c_miss:"Lipsește", c_ns:"Nu scrie",
  i_mount:"Structura de montaj", i_cab:"Cabluri", i_prot:"Protecții", i_earth:"Împământare", i_mon:"Monitorizare", i_comm:"Punere în funcțiune",
  i_grid:"Cererea de racordare", i_docs:"Fișe tehnice și dosar", i_meter:"Contorul", i_perm:"Autorizații", i_maint:"Mentenanță",
  i_wpan:"Garanție panouri", i_winv:"Garanție invertor", i_wwork:"Garanție montaj", i_pay:"Plata în tranșe", i_valid:"Valabilitatea ofertei",
  ar_h:"Toate verificările", ar_p:"Șapte domenii. Deschide unul ca să vezi ce am verificat și de unde vine cifra.",
  a_doc:"Calitatea documentului", a_prod:"Producție", a_fit:"Potrivirea cu consumul tău", a_money:"Bani și amortizare", a_comp:"Ce include oferta", a_eq:"Echipamentul", a_tech:"Partea tehnică",
  as_ok:"În regulă", as_ask:"De clarificat", as_bad:"Probleme", as_un:"Date insuficiente",
  f_doc_ok:"Prețurile rândurilor se adună la total.", f_kwp:"Panourile din listă fac {kwp} kWp, cât scrie în ofertă.",
  f_prod:"Producția promisă ({o}) față de intervalul pentru acoperișul tău (între {a} și {b}).", f_prod_src:"Sursa: PVGIS, pentru adresa și înclinarea date de tine.",
  f_inv:"Panourile au de {r} ori puterea invertorului, în intervalul obișnuit.",
  f_fit:"În primul an, sistemul ar produce cam {p}% din consumul tău.", f_bat:"Bateria mută o parte din energia de zi spre seară.",
  f_money:"În primul an, sistemul ar valora între {a} și {b}.", f_tariff:"Tariful folosit: {s}, din tabelele publice ale operatorului.",
  f_eq:"Marca și modelul nu sunt scrise pentru toate piesele, deci nu le putem căuta.", f_eq2:"Nu am fișele tehnice ale producătorului.",
  f_tech:"Compatibilitatea panourilor cu invertorul cere fișele tehnice.",
  os_h:"Oferta pe scurt", os_edit:"Corectează cifrele sau casa",
  o_who:"Instalator", o_sys:"Sistem", o_price:"Preț", o_per:"Pe kWp", o_home:"Acoperiș", o_use:"Consum",
  o_sys_v:"{kwp} kWp, invertor {inv} kW{bat}", o_bat_v:", baterie {bat} kWh", o_home_v:"{d}, {t}", o_none:"nescris",
  lim_h:"Ce nu acoperă verificarea", lim1:"Proiectul tehnic detaliat: stringuri, cabluri, protecții, umbre.", lim2:"Dacă operatorul de rețea aprobă racordarea.", lim3:"Dacă prețul e corect pentru piață, fără un preț de referință cu sursă.",
  r_print:"Salvează ca PDF", r_new:"Verifică altă ofertă",
  cp_h:"Două oferte, rând cu rând", cp_p:"Aceleași rânduri pentru fiecare ofertă. Pătratul verde arată unde o ofertă e mai bună.", cp_back:"Înapoi la verdict",
  cp_best:"mai bună", cp_verdict:"Verdict", cp_issues:"Probleme și întrebări",
  cp_sum:"<b>{a}</b> e mai ieftină pe kWp. <b>{b}</b> are mai puține probleme de clarificat. Trimite întrebările amândurora înainte să alegi.",
  cp_sum_same:"<b>{a}</b> e mai ieftină pe kWp și are mai puține probleme de clarificat.",
  ex1_t:"O casă cu baterie", ex1_d:"6,6 kWp hibrid, Chișinău. Două rânduri din ofertă nu se adună.",
  ex2_t:"O ofertă care promite prea mult", ex2_d:"7,2 kWp, fără baterie. Producția promisă e peste datele de soare.",
  ex3_t:"O ofertă curată", ex3_d:"5 kWp, fără baterie. Cifrele se potrivesc, lipsește doar dosarul tehnic.",
  foot1:"VoltMira. Consilier energetic independent. Fără comisioane, fără panouri de vândut.", foot2:"Concept de design, 21 decembrie 2026",
  sup_premier:"Premier Energy", sup_nord:"RED Nord", sup_x:"furnizorul din zona ta",
  addr_demo:"Bulevardul Ștefan cel Mare 1, Chișinău", loc_found:"Chișinău, sectorul Centru",
  kwh_y:"{v} kWh", yrs:"{v} ani", yrs_r:"{a} la {b} ani", per_kwp:"{v} pe kWp"
},
en: {
  fw_prod:"the production", fw_save:"the saving", fw_pay:"the payback",
  peek_cap:"The answer, on an example offer",
  md_h:"The sun above your home, not a national average", md_p:"Production depends on the exact place and on which way and how steeply the roof faces. So we check every offer for your address, with the European Commission's PVGIS sun data.", md_cap:"Orheiul Vechi. Photo: Diego Delso, CC BY-SA 4.0, cropped.",
  kite_cap:"Sunset in Moldova. Photo: Evghenii Pitica, CC BY-SA 4.0.",
  foot3:"Photos: Robert So (Pexels), Matt Bango (StockSnap, CC0), Diego Delso and Evghenii Pitica (Wikimedia Commons, CC BY-SA 4.0), resized and cropped.",
  alt_house:"A house with a clay tile roof and black solar panels, on a sunny hillside", alt_orhei:"The valley at Orheiul Vechi, with its cliffs and the Răut river, under a clear sky",
  nav_disc:"Discover", nav_verify:"Check an offer", nav_how:"How we check",
  kicker:"An independent check, free",
  h1a:"Got a solar offer?", h1b:"Check it before you sign.",
  lead:"Add the offer and tell us where the roof is. In three minutes you know whether the production, the saving and the price hold up, and what to ask the installer.",
  drop_h:"Drop the offer here", drop_p:"A PDF, an Excel file or photos of the pages. It is read in your browser.",
  drop_pick:"Choose the file", drop_cam:"Take a photo of it", drop_over:"Let go of the file here",
  or:"or", type_h:"Type the numbers", type_p:"Only the price and the panel power are required. It takes a minute.",
  f1:"We sell no panels and take no commission from installers.",
  f2:"PVGIS sun data for your address, with the source of every figure.",
  f3:"Your file stays with you. We keep nothing unless you say so.",
  peek_k:"Verdict",
  peek_v:"Do not sign yet. Two figures in the offer do not add up.",
  peek_q:"{n} questions ready to send the installer", peek_go:"See the example",
  how_h:"Three steps, no account", how_p:"We do not ask for your name, phone or e-mail. We need the offer and the roof.",
  s1_h:"The offer", s1_p:"You add the file or type the numbers. You confirm what we read.", s1_t:"A minute",
  s2_h:"Your home", s2_p:"The address, which way the roof faces and what you pay for electricity.", s2_t:"A minute",
  s3_h:"The verdict", s3_p:"What is fine, what needs clearing up, and the questions ready to send on WhatsApp.", s3_t:"Straight away",
  ex_h:"No offer at hand?", ex_p:"Open an example and see the check from start to finish.",
  ex_note:"The example offers are invented for this demonstration. They are not from a real installer.", ex_go:"Open the example",
  faq_h:"Questions people ask",
  q1:"Does it cost anything?", a1:"No. The check is free, and VoltMira takes no money from installers.",
  q2:"What happens to my file?", a2:"It is read in your browser. Before anything is sent, we show you exactly what goes, and you can black out names, the address or a signature.",
  q3:"Will you tell me if the price is fair?", a3:"We show the price per kWp and compare it with other offers you check. There is no market price with a public source in Moldova yet, so we give no verdict on the price without one.",
  q4:"Does it replace an engineer?", a4:"No. It is a first check of the offer's figures, from public data. The technical design stays the installer's job.",
  back:"Back", exit:"Close", p1:"1. The offer", p2:"2. Your home", p3:"3. The verdict",
  rd_h:"We read the offer. Look over the figures that matter.",
  rd_sum:"{n} panels of {w} W ({kwp} kWp), a {inv} kW inverter{bat}, {price}, from {who}.", rd_bat:", a {bat} kWh battery",
  concept_file:"In this concept any file opens the example offer. On the site, your own offer is read.",
  rd_act_p:"You can correct them at any time, from the result too.", rd_go:"The figures are right",
  src_page:"page {p}", src_lines:"added up from the lines", edit:"Correct", done:"Done",
  flag_inv:"It is not written in the offer. We worked it out from the lines, so check it.",
  k_price:"Total price", k_kwp:"Panels", k_inv:"Inverter", k_bat:"Battery", k_prod:"Promised production a year", k_save:"Promised saving a year", k_pay:"Promised payback",
  ty_h:"Type the figures from the offer", ty_p:"They are usually on the first page. The more you type, the more we can check.",
  ty_price:"Total price, with VAT", ty_kwp:"Panel power", ty_kwp_h:"The number of panels times the power of one, for example 12 x 550 W = 6.6 kWp.",
  ty_bat:"Battery", ty_bat_no:"None", ty_bat_yes:"With a battery", ty_more:"What the offer promises (optional, but useful)",
  ty_prod:"Production a year", ty_save:"Saving a year", ty_pay:"Pays for itself in", ty_seller:"The installer", opt:"(optional)", years:"years",
  ty_der:"That is {v} for every kWp installed.",
  ty_err:"Type the price and the panel power so we can check.",
  ty_act_p:"Nothing leaves your phone until you ask for the check.", next:"Continue",
  hm_h:"Where is the roof, and how much do you use?", hm_p:"We compare the offer with the sun above your home and the tariff you pay. If you do not know an answer, leave it as it is.",
  hm_addr:"Address of the roof", hm_addr_ph:"Street, number, town", hm_loc:"My location",
  hm_found:"Found on the map: {a}", hm_sup:"Electricity supplier:", dk:"I do not know",
  hm_roof:"The roof", hm_dir:"Which way it faces", hm_tilt:"How steep it is",
  d_N:"N", d_NE:"NE", d_E:"E", d_SE:"SE", d_S:"S", d_SW:"SW", d_W:"W", d_NW:"NW", d_x:"Not sure",
  t_10:"Flat, 10°", t_20:"Low, 20°", t_35:"Usual, 35°", t_45:"Steep, 45°", t_x:"Not sure",
  hm_use:"How much electricity you use", hm_bill_m:"Monthly bill", hm_kwh_m:"kWh a year",
  hm_bill_u:"MDL a month, on average", hm_bill_h:"About {k} kWh a year, at the supplier's tariff.",
  hm_kwh:"Use per year", hm_kwh_h:"It is on the year-end bill, or add up the twelve bills.",
  hm_act_p:"The address goes to OpenStreetMap and PVGIS. We do not keep it.", hm_go:"Show the verdict",
  ld_h:"Checking the offer", ld1:"Finding the roof on the map", ld2:"Getting PVGIS sun data for it", ld3:"Working out production and saving", ld4:"Comparing with what the offer promises",
  v_meta:"Checked on 21 December 2026. Installer: {who}.", v_meta_x:"Checked on 21 December 2026.",
  v_bad:"Do not sign yet. We found {n} in the offer.", v_bad_n1:"one problem", v_bad_n:"{n} problems",
  v_ask:"It looks good, but clear up {n} before you sign.", v_ask_n1:"one thing", v_ask_n:"{n} things",
  v_ok:"The offer's figures match our data.",
  v_p_bad:"Ask the installer to explain or correct them, in writing.",
  v_p_ask:"Nothing is wrong, but there are things the offer does not say.",
  v_p_ok:"Ask the routine questions and, if you can, compare it with a second offer.",
  v_p_fine:" {list} match what we worked out.", v_p_fine1:" {list} matches what we worked out.", and:" and ",
  v_demo:"An offer invented for the demonstration. In this concept the figures are approximate.",
  v_ask_btn:"Send the {n} questions", v_ask_btn1:"Send the question", v_cmp:"Compare with another offer",
  sc_prod:"Production", sc_save:"Saving", sc_pay:"Payback", sc_price:"Price",
  s_ok:"Realistic", s_ok_m:"Realistic", s_pru:"Cautious", s_ask:"Ask about it", s_bad:"Too optimistic", s_un:"Cannot be judged", s_none:"Not in the offer",
  sc_band:"Our data: {a} to {b}", sc_per:"{v} per kWp", sc_price_d:"There is no market price with a public source yet.",
  pr_h_bad:"Problems to sort out", pr_h_ask:"To clear up", pr_h_none:"No problems found", pr_none:"The figures add up, and the promises fall inside our data.",
  ask_l:"Ask: ",
  p_arith1_t:"One line of the offer does not add up", p_arith1_p:"On line 3, quantity times price gives 21,500 MDL, but it says 2,150 MDL.", p_arith1_q:"On line 3, quantity times price does not give the line total. Which figure is right?",
  p_arith2_t:"The total is not the sum of the lines", p_arith2_p:"The lines come to 49,747 MDL with VAT, but the offer's total is 72,967 MDL, 32% more.", p_arith2_q:"The lines come to 49,747 MDL, but the total is 72,967 MDL. What makes up the difference?",
  p_prod_t:"The promised production is above the sun data", p_prod_p:"The offer promises {o}, and for your roof the data gives at most {h}.", p_prod_q:"How did you work out the production of {o} a year? Which sun data and which losses did you use?",
  p_save_t:"The promised saving is too high", p_save_p:"The offer promises {o} a year. At your tariff it comes to at most {h}.", p_save_q:"How did you work out the saving of {o} a year? Which tariff and how much own use did you assume?",
  p_pay_t:"The promised payback is too fast", p_pay_p:"The offer says {o}. Our working gives at least {l}.", p_pay_q:"How did you arrive at a payback of {o}?",
  p_fit_t:"The system makes more than you use", p_fit_p:"It would make about {p}% of your use of {u} a year. The surplus is paid less than you buy it for.", p_fit_q:"The system makes about {p}% of my use. How is the surplus paid, and would a smaller system suit me better?",
  p_fit2_t:"The system covers little of your use", p_fit2_p:"It would make about {p}% of your use of {u} a year.", p_fit2_q:"The system covers only {p}% of my use. Would a larger one fit my roof?",
  p_miss_t:"{n} important things are missing", p_miss_t1:"One important thing is missing", p_miss_p:"The offer says nothing about: {list}.", p_miss_q:"Are these in the price: {list}? Who takes care of them?",
  p_up_t:"You pay 80% before fitting", p_up_p:"The first payment is usually 30 to 50%, the rest after fitting and grid connection.", p_up_q:"Can we pay less up front, and the rest after fitting and connection?",
  q_model:"Which exact make and model are the panels, the inverter and the battery? Please send the datasheets.",
  q_cut:"In a power cut, what stays on, with how much power and for how long on a full battery?",
  q_war:"What warranty do you give on the fitting and the inverter, and who answers if something goes wrong?",
  q_grid:"Who files the grid connection application, and is it in the price?",
  q_h:"Ask the installer", q_p:"Ready to send. Tap a question to take it off the list.", q_copy:"Copy", q_copied:"Copied",
  q_tip:"A good installer answers in writing. When the answer comes, check the new offer and see what changed.",
  q_intro:"Hello. I have a few questions about your offer for the solar system:", q_subj:"Questions about your solar offer",
  q_why_problem:"From the problems found", q_why_std:"A routine question",
  nl_h:"The offer's promises, against our data", nl_p:"The green band is what the sun data for your roof and your tariff give. The bar is what the offer promises.",
  nl_prod:"Production a year", nl_save:"Saving a year", nl_pay:"Payback", nl_off:"Offer: {v}", nl_none:"The offer does not give this figure.",
  lg_band:"Our range", lg_off:"What the offer promises",
  cov_h:"What the offer includes", cov_p:"What a complete offer usually states, line by line.",
  c_in:"Included", c_miss:"Missing", c_ns:"Not stated",
  i_mount:"Mounting structure", i_cab:"Cabling", i_prot:"Protection", i_earth:"Earthing", i_mon:"Monitoring", i_comm:"Commissioning",
  i_grid:"Grid connection application", i_docs:"Datasheets and file", i_meter:"The meter", i_perm:"Permits", i_maint:"Maintenance",
  i_wpan:"Panel warranty", i_winv:"Inverter warranty", i_wwork:"Workmanship warranty", i_pay:"Payment in stages", i_valid:"How long the offer is valid",
  ar_h:"Every check", ar_p:"Seven areas. Open one to see what we checked and where each figure comes from.",
  a_doc:"Document quality", a_prod:"Production", a_fit:"Fit to your use", a_money:"Money and payback", a_comp:"What the offer includes", a_eq:"Equipment", a_tech:"Technical",
  as_ok:"Fine", as_ask:"To clear up", as_bad:"Problems", as_un:"Not enough data",
  f_doc_ok:"The line prices add up to the total.", f_kwp:"The panels listed come to {kwp} kWp, as the offer states.",
  f_prod:"The promised production ({o}) against the range for your roof ({a} to {b}).", f_prod_src:"Source: PVGIS, for the address and tilt you gave.",
  f_inv:"The panels are {r} times the inverter's power, within the usual range.",
  f_fit:"In its first year the system would make about {p}% of your use.", f_bat:"The battery moves some of the daytime energy to the evening.",
  f_money:"In its first year the system would be worth {a} to {b}.", f_tariff:"Tariff used: {s}, from the operator's published tables.",
  f_eq:"Make and model are not written for every part, so they cannot be looked up.", f_eq2:"We do not have the maker's datasheets.",
  f_tech:"Whether the panels suit the inverter needs the datasheets.",
  os_h:"The offer in short", os_edit:"Correct the figures or your home",
  o_who:"Installer", o_sys:"System", o_price:"Price", o_per:"Per kWp", o_home:"Roof", o_use:"Use",
  o_sys_v:"{kwp} kWp, {inv} kW inverter{bat}", o_bat_v:", {bat} kWh battery", o_home_v:"{d}, {t}", o_none:"not given",
  lim_h:"What the check does not cover", lim1:"The detailed technical design: strings, cables, protection, shade.", lim2:"Whether the grid operator approves the connection.", lim3:"Whether the price is fair for the market, without a sourced reference price.",
  r_print:"Save as PDF", r_new:"Check another offer",
  cp_h:"Two offers, line by line", cp_p:"The same lines for every offer. The green square shows where an offer is better.", cp_back:"Back to the verdict",
  cp_best:"better", cp_verdict:"Verdict", cp_issues:"Problems and questions",
  cp_sum:"<b>{a}</b> is cheaper per kWp. <b>{b}</b> has fewer things to clear up. Send both installers your questions before you choose.",
  cp_sum_same:"<b>{a}</b> is cheaper per kWp and has fewer things to clear up.",
  ex1_t:"A home with a battery", ex1_d:"6.6 kWp hybrid, Chișinău. Two lines of the offer do not add up.",
  ex2_t:"An offer that promises too much", ex2_d:"7.2 kWp, no battery. The promised production is above the sun data.",
  ex3_t:"A clean offer", ex3_d:"5 kWp, no battery. The figures match; only the technical file is missing.",
  foot1:"VoltMira. An independent energy advisor. No commissions, no panels to sell.", foot2:"Design concept, 21 December 2026",
  sup_premier:"Premier Energy", sup_nord:"RED Nord", sup_x:"the supplier in your area",
  addr_demo:"Bulevardul Ștefan cel Mare 1, Chișinău", loc_found:"Chișinău, Centru district",
  kwh_y:"{v} kWh", yrs:"{v} years", yrs_r:"{a} to {b} years", per_kwp:"{v} per kWp"
},
ru: {
  fw_prod:"выработка", fw_save:"экономия", fw_pay:"окупаемость",
  peek_cap:"Ответ на примере предложения",
  md_h:"Солнце над вашим домом, а не среднее по стране", md_p:"Выработка зависит от точного места, направления и наклона крыши. Поэтому мы проверяем каждое предложение для вашего адреса, по данным о солнце PVGIS Европейской комиссии.", md_cap:"Старый Орхей. Фото: Diego Delso, CC BY-SA 4.0, кадрировано.",
  kite_cap:"Закат в Молдове. Фото: Evghenii Pitica, CC BY-SA 4.0.",
  foot3:"Фото: Robert So (Pexels), Matt Bango (StockSnap, CC0), Diego Delso и Evghenii Pitica (Wikimedia Commons, CC BY-SA 4.0), уменьшены и кадрированы.",
  alt_house:"Дом с черепичной крышей и чёрными солнечными панелями на солнечном склоне", alt_orhei:"Долина у Старого Орхея, скалы и река Реут под ясным небом",
  nav_disc:"Подбор системы", nav_verify:"Проверить предложение", nav_how:"Как мы проверяем",
  kicker:"Независимая и бесплатная проверка",
  h1a:"Получили предложение на солнечные панели?", h1b:"Проверьте его до подписания.",
  lead:"Загрузите предложение и укажите, где крыша. За три минуты вы узнаете, сходятся ли выработка, экономия и цена, и что спросить у установщика.",
  drop_h:"Положите сюда предложение", drop_p:"PDF, Excel или фото страниц. Файл читается в вашем браузере.",
  drop_pick:"Выбрать файл", drop_cam:"Сфотографировать", drop_over:"Отпустите файл здесь",
  or:"или", type_h:"Ввести цифры вручную", type_p:"Обязательны только цена и мощность панелей. Это займёт минуту.",
  f1:"Мы не продаём панели и не берём комиссию у установщиков.",
  f2:"Данные о солнце PVGIS для вашего адреса, с источником у каждой цифры.",
  f3:"Файл остаётся у вас. Мы ничего не храним без вашего согласия.",
  peek_k:"Вывод",
  peek_v:"Пока не подписывайте. Две цифры в предложении не сходятся.",
  peek_q:"Вопросы для установщика, готовые к отправке: {n}", peek_go:"Открыть пример",
  how_h:"Три шага, без регистрации", how_p:"Нам не нужны ваше имя, телефон или e-mail. Нужны предложение и крыша.",
  s1_h:"Предложение", s1_p:"Вы загружаете файл или вводите цифры. Вы подтверждаете, что мы прочитали.", s1_t:"Минута",
  s2_h:"Ваш дом", s2_p:"Адрес, куда смотрит крыша и сколько вы платите за электричество.", s2_t:"Минута",
  s3_h:"Вывод", s3_p:"Что в порядке, что уточнить, и вопросы, готовые к отправке в WhatsApp.", s3_t:"Сразу",
  ex_h:"Нет предложения под рукой?", ex_p:"Откройте пример и посмотрите проверку от начала до конца.",
  ex_note:"Примеры придуманы для демонстрации. Это не предложения реальных установщиков.", ex_go:"Открыть пример",
  faq_h:"Частые вопросы",
  q1:"Это платно?", a1:"Нет. Проверка бесплатна, и VoltMira не получает денег от установщиков.",
  q2:"Что будет с моим файлом?", a2:"Он читается в вашем браузере. Прежде чем что-то отправить, мы показываем, что именно уходит, и вы можете закрыть имя, адрес или подпись.",
  q3:"Вы скажете, справедлива ли цена?", a3:"Мы показываем цену за кВт и сравниваем её с другими предложениями, которые вы проверяете. Рыночной цены с публичным источником в Молдове пока нет, поэтому без неё мы не выносим вывод о цене.",
  q4:"Это заменяет инженера?", a4:"Нет. Это предварительная проверка цифр предложения по открытым данным. Технический проект остаётся работой установщика.",
  back:"Назад", exit:"Закрыть", p1:"1. Предложение", p2:"2. Ваш дом", p3:"3. Вывод",
  rd_h:"Мы прочитали предложение. Проверьте важные цифры.",
  rd_sum:"{n} панелей по {w} Вт ({kwp} кВт), инвертор {inv} кВт{bat}, {price}, от {who}.", rd_bat:", батарея {bat} кВт ч",
  concept_file:"В этом концепте любой файл открывает пример. На сайте читается ваше собственное предложение.",
  rd_act_p:"Их можно исправить в любой момент, и из результата тоже.", rd_go:"Цифры верные",
  src_page:"страница {p}", src_lines:"сложено из строк", edit:"Исправить", done:"Готово",
  flag_inv:"В предложении это не написано. Мы вывели это из строк, проверьте.",
  k_price:"Общая цена", k_kwp:"Панели", k_inv:"Инвертор", k_bat:"Батарея", k_prod:"Обещанная выработка в год", k_save:"Обещанная экономия в год", k_pay:"Обещанная окупаемость",
  ty_h:"Введите цифры из предложения", ty_p:"Обычно они на первой странице. Чем больше цифр, тем больше мы проверим.",
  ty_price:"Общая цена, с НДС", ty_kwp:"Мощность панелей", ty_kwp_h:"Число панелей, умноженное на мощность одной, например 12 x 550 Вт = 6,6 кВт.",
  ty_bat:"Батарея", ty_bat_no:"Нет", ty_bat_yes:"С батареей", ty_more:"Что обещает предложение (по желанию, но полезно)",
  ty_prod:"Выработка в год", ty_save:"Экономия в год", ty_pay:"Окупится за", ty_seller:"Установщик", opt:"(по желанию)", years:"лет",
  ty_der:"Это {v} за каждый установленный кВт.",
  ty_err:"Введите цену и мощность панелей, чтобы мы могли проверить.",
  ty_act_p:"Ничего не уходит с вашего телефона, пока вы не запросите проверку.", next:"Дальше",
  hm_h:"Где крыша и сколько вы потребляете?", hm_p:"Мы сравниваем предложение с солнцем над вашим домом и с вашим тарифом. Если не знаете ответа, оставьте как есть.",
  hm_addr:"Адрес крыши", hm_addr_ph:"Улица, номер, населённый пункт", hm_loc:"Моё место",
  hm_found:"Найдено на карте: {a}", hm_sup:"Поставщик электроэнергии:", dk:"Не знаю",
  hm_roof:"Крыша", hm_dir:"Куда смотрит", hm_tilt:"Какой наклон",
  d_N:"С", d_NE:"СВ", d_E:"В", d_SE:"ЮВ", d_S:"Ю", d_SW:"ЮЗ", d_W:"З", d_NW:"СЗ", d_x:"Не знаю",
  t_10:"Плоская, 10°", t_20:"Пологая, 20°", t_35:"Обычная, 35°", t_45:"Крутая, 45°", t_x:"Не знаю",
  hm_use:"Сколько электричества вы используете", hm_bill_m:"Счёт в месяц", hm_kwh_m:"кВт ч в год",
  hm_bill_u:"MDL в месяц, в среднем", hm_bill_h:"Примерно {k} кВт ч в год по тарифу поставщика.",
  hm_kwh:"Потребление в год", hm_kwh_h:"Есть в годовом счёте, или сложите двенадцать счетов.",
  hm_act_p:"Адрес уходит в OpenStreetMap и PVGIS. Мы его не храним.", hm_go:"Показать вывод",
  ld_h:"Проверяем предложение", ld1:"Находим крышу на карте", ld2:"Берём для неё данные о солнце PVGIS", ld3:"Считаем выработку и экономию", ld4:"Сравниваем с обещаниями предложения",
  v_meta:"Проверено 21 декабря 2026. Установщик: {who}.", v_meta_x:"Проверено 21 декабря 2026.",
  v_bad:"Пока не подписывайте. Мы нашли в предложении {n}.", v_bad_n1:"одну проблему", v_bad_n:"проблем: {n}",
  v_ask:"Выглядит хорошо, но уточните {n} до подписания.", v_ask_n1:"один момент", v_ask_n:"несколько моментов ({n})",
  v_ok:"Цифры предложения сходятся с нашими данными.",
  v_p_bad:"Попросите установщика объяснить или исправить их письменно.",
  v_p_ask:"Ошибок нет, но кое о чём предложение молчит.",
  v_p_ok:"Задайте обычные вопросы и, если можете, сравните его со вторым предложением.",
  v_p_fine:" {list} сходятся с нашим расчётом.", v_p_fine1:" {list} сходится с нашим расчётом.", and:" и ",
  v_demo:"Предложение придумано для демонстрации. В концепте цифры приблизительные.",
  v_ask_btn:"Отправить вопросы ({n})", v_ask_btn1:"Отправить вопрос", v_cmp:"Сравнить с другим предложением",
  sc_prod:"Выработка", sc_save:"Экономия", sc_pay:"Окупаемость", sc_price:"Цена",
  s_ok:"Реалистична", s_ok_m:"Реалистична", s_pru:"Осторожная", s_ask:"Уточнить", s_bad:"Слишком оптимистична", s_un:"Нельзя оценить", s_none:"Нет в предложении",
  sc_band:"Наши данные: от {a} до {b}", sc_per:"{v} за кВт", sc_price_d:"Рыночной цены с публичным источником пока нет.",
  pr_h_bad:"Проблемы, которые нужно решить", pr_h_ask:"Что уточнить", pr_h_none:"Проблем не найдено", pr_none:"Цифры сходятся, а обещания укладываются в наши данные.",
  ask_l:"Спросите: ",
  p_arith1_t:"Одна строка предложения не сходится", p_arith1_p:"В строке 3 количество на цену даёт 21 500 MDL, а написано 2 150 MDL.", p_arith1_q:"В строке 3 количество на цену не даёт сумму строки. Какая цифра верна?",
  p_arith2_t:"Итог не равен сумме строк", p_arith2_p:"Строки дают 49 747 MDL с НДС, а итог предложения 72 967 MDL, на 32% больше.", p_arith2_q:"Строки дают 49 747 MDL, а итог 72 967 MDL. Из чего складывается разница?",
  p_prod_t:"Обещанная выработка выше данных о солнце", p_prod_p:"Предложение обещает {o}, а для вашей крыши данные дают не больше {h}.", p_prod_q:"Как вы посчитали выработку {o} в год? Какие данные о солнце и какие потери вы взяли?",
  p_save_t:"Обещанная экономия слишком велика", p_save_p:"Предложение обещает {o} в год. По вашему тарифу выходит не больше {h}.", p_save_q:"Как вы посчитали экономию {o} в год? Какой тариф и какое собственное потребление вы взяли?",
  p_pay_t:"Обещанная окупаемость слишком быстрая", p_pay_p:"В предложении {o}. По нашему расчёту не меньше {l}.", p_pay_q:"Как вы получили окупаемость {o}?",
  p_fit_t:"Система вырабатывает больше, чем вы потребляете", p_fit_p:"Она даст около {p}% вашего потребления {u} в год. Излишек оплачивается дешевле, чем вы покупаете.", p_fit_q:"Система даёт около {p}% моего потребления. Как оплачивается излишек и не подойдёт ли мне система поменьше?",
  p_fit2_t:"Система покрывает мало вашего потребления", p_fit2_p:"Она даст около {p}% вашего потребления {u} в год.", p_fit2_q:"Система покрывает только {p}% моего потребления. Поместится ли на моей крыше система побольше?",
  p_miss_t:"Не хватает важного: {n}", p_miss_t1:"Не хватает одного важного пункта", p_miss_p:"В предложении ничего нет о: {list}.", p_miss_q:"Входят ли в цену: {list}? Кто этим занимается?",
  p_up_t:"80% оплаты до монтажа", p_up_p:"Обычно первый платёж 30 to 50%, остальное после монтажа и подключения.", p_up_q:"Можно заплатить меньше вперёд, а остальное после монтажа и подключения?",
  q_model:"Какие точно марка и модель у панелей, инвертора и батареи? Пришлите, пожалуйста, технические паспорта.",
  q_cut:"При отключении света что останется включённым, с какой мощностью и на сколько хватит полной батареи?",
  q_war:"Какую гарантию вы даёте на монтаж и на инвертор, и кто отвечает, если что-то пойдёт не так?",
  q_grid:"Кто подаёт заявку на подключение к сети, и входит ли она в цену?",
  q_h:"Спросите установщика", q_p:"Готовы к отправке. Нажмите на вопрос, чтобы убрать его из списка.", q_copy:"Копировать", q_copied:"Скопировано",
  q_tip:"Хороший установщик отвечает письменно. Когда придёт ответ, проверьте новое предложение и посмотрите, что изменилось.",
  q_intro:"Здравствуйте. У меня несколько вопросов по вашему предложению на солнечную систему:", q_subj:"Вопросы по предложению на солнечную систему",
  q_why_problem:"Из найденных проблем", q_why_std:"Обычный вопрос",
  nl_h:"Обещания предложения и наши данные", nl_p:"Зелёная полоса это результат по данным о солнце для вашей крыши и по вашему тарифу. Отметка это обещание предложения.",
  nl_prod:"Выработка в год", nl_save:"Экономия в год", nl_pay:"Окупаемость", nl_off:"Предложение: {v}", nl_none:"В предложении нет этой цифры.",
  lg_band:"Наш диапазон", lg_off:"Обещание предложения",
  cov_h:"Что входит в предложение", cov_p:"Что обычно пишут в полном предложении, строка за строкой.",
  c_in:"Входит", c_miss:"Нет", c_ns:"Не указано",
  i_mount:"Крепёжная конструкция", i_cab:"Кабели", i_prot:"Защита", i_earth:"Заземление", i_mon:"Мониторинг", i_comm:"Пуско-наладка",
  i_grid:"Заявка на подключение", i_docs:"Паспорта и документация", i_meter:"Счётчик", i_perm:"Разрешения", i_maint:"Обслуживание",
  i_wpan:"Гарантия на панели", i_winv:"Гарантия на инвертор", i_wwork:"Гарантия на монтаж", i_pay:"Оплата частями", i_valid:"Срок действия предложения",
  ar_h:"Все проверки", ar_p:"Семь областей. Откройте любую, чтобы увидеть, что мы проверили и откуда цифра.",
  a_doc:"Качество документа", a_prod:"Выработка", a_fit:"Соответствие вашему потреблению", a_money:"Деньги и окупаемость", a_comp:"Что входит в предложение", a_eq:"Оборудование", a_tech:"Техническая часть",
  as_ok:"В порядке", as_ask:"Уточнить", as_bad:"Проблемы", as_un:"Мало данных",
  f_doc_ok:"Цены строк складываются в итог.", f_kwp:"Панели в списке дают {kwp} кВт, как написано в предложении.",
  f_prod:"Обещанная выработка ({o}) и диапазон для вашей крыши ({a} до {b}).", f_prod_src:"Источник: PVGIS, для указанного адреса и наклона.",
  f_inv:"Мощность панелей в {r} раза больше инвертора, в обычных пределах.",
  f_fit:"В первый год система даст около {p}% вашего потребления.", f_bat:"Батарея переносит часть дневной энергии на вечер.",
  f_money:"В первый год система принесёт от {a} до {b}.", f_tariff:"Тариф: {s}, из опубликованных таблиц оператора.",
  f_eq:"Марка и модель указаны не для всех частей, поэтому их нельзя найти.", f_eq2:"У нас нет технических паспортов производителя.",
  f_tech:"Совместимость панелей и инвертора требует технических паспортов.",
  os_h:"Предложение кратко", os_edit:"Исправить цифры или данные о доме",
  o_who:"Установщик", o_sys:"Система", o_price:"Цена", o_per:"За кВт", o_home:"Крыша", o_use:"Потребление",
  o_sys_v:"{kwp} кВт, инвертор {inv} кВт{bat}", o_bat_v:", батарея {bat} кВт ч", o_home_v:"{d}, {t}", o_none:"не указано",
  lim_h:"Чего проверка не охватывает", lim1:"Подробный технический проект: стринги, кабели, защита, тень.", lim2:"Одобрит ли оператор сети подключение.", lim3:"Справедлива ли цена для рынка, без эталонной цены с источником.",
  r_print:"Сохранить в PDF", r_new:"Проверить другое предложение",
  cp_h:"Два предложения, строка за строкой", cp_p:"Одни и те же строки для каждого предложения. Зелёный квадрат показывает, где предложение лучше.", cp_back:"Назад к выводу",
  cp_best:"лучше", cp_verdict:"Вывод", cp_issues:"Проблемы и вопросы",
  cp_sum:"<b>{a}</b> дешевле за кВт. У <b>{b}</b> меньше вопросов. Отправьте вопросы обоим установщикам, прежде чем выбирать.",
  cp_sum_same:"<b>{a}</b> дешевле за кВт, и у него меньше вопросов.",
  ex1_t:"Дом с батареей", ex1_d:"Гибрид 6,6 кВт, Кишинёв. Две строки предложения не сходятся.",
  ex2_t:"Предложение, которое обещает слишком много", ex2_d:"7,2 кВт, без батареи. Обещанная выработка выше данных о солнце.",
  ex3_t:"Чистое предложение", ex3_d:"5 кВт, без батареи. Цифры сходятся, не хватает только документации.",
  foot1:"VoltMira. Независимый энергетический советник. Без комиссий, без панелей на продажу.", foot2:"Дизайн-концепт, 21 декабря 2026",
  sup_premier:"Premier Energy", sup_nord:"RED Nord", sup_x:"поставщик в вашем районе",
  addr_demo:"Bulevardul Ștefan cel Mare 1, Chișinău", loc_found:"Кишинёв, сектор Центр",
  kwh_y:"{v} кВт ч", yrs:"{v} лет", yrs_r:"от {a} до {b} лет", per_kwp:"{v} за кВт"
}};
T.ru.p_up_p = "Обычно первый платёж от 30 до 50%, остальное после монтажа и подключения.";

/* ------------------------------------------------------------------ the example offers (invented) */
var ALL_IN = ["mount","cab","prot","earth","mon","comm","wpan","winv","pay","valid"];
var OFFERS = {
  a: { id:"a", who:"SolarTech Exemplu SRL", price:72967, cur:"MDL", kwp:6.6, n:12, w:550, inv:6, bat:10.24, prod:8300, save:24900, pay:4.9,
       arith:true, upfront:false, miss:["grid","docs"], ns:["meter","perm","maint","wwork"], modelKnown:false, readFromFile:true,
       home:{ addr:"addr", dir:"S", tilt:"35", sup:"premier", mode:"kwh", kwh:7000, bill:550 } },
  b: { id:"b", who:"Soare Plus Exemplu SRL", price:64800, cur:"MDL", kwp:7.2, n:16, w:450, inv:7, bat:0, prod:10500, save:33000, pay:2.0,
       arith:false, upfront:true, miss:[], ns:["wwork","winv","perm","maint","docs"], modelKnown:false, readFromFile:true,
       home:{ addr:"addr", dir:"S", tilt:"35", sup:"premier", mode:"kwh", kwh:5000, bill:550 } },
  c: { id:"c", who:"Lumina Sud Exemplu SRL", price:52000, cur:"MDL", kwp:5, n:10, w:500, inv:5, bat:0, prod:6000, save:15500, pay:3.4,
       arith:false, upfront:false, miss:["docs"], ns:["maint"], modelKnown:true, readFromFile:true,
       home:{ addr:"addr", dir:"S", tilt:"35", sup:"premier", mode:"kwh", kwh:6000, bill:550 } }
};
var EXAMPLES = [ {o:"a", img:"/landing/v15/photo/bldg-700.webp"}, {o:"b", img:"/landing/v15/photo/field-1200.webp"}, {o:"c", img:"/landing/v15/photo/solar-1000.webp"} ];

/* ------------------------------------------------------------------ state */
var lang = "ro";
var state = { offer:null, home:null, from:"start", hist:[], qOff:{}, cmpWith:null };
var $ = function (id) { return document.getElementById(id); };
function t(k, o) { var s = (T[lang][k] != null ? T[lang][k] : T.en[k]); if (s == null) return k; if (o) s = s.replace(/\{(\w+)\}/g, function (m, x) { return o[x] != null ? o[x] : m; }); return s; }
function nf(v, d) { return new Intl.NumberFormat(lang === "ro" ? "ro-RO" : lang === "ru" ? "ru-RU" : "en-GB", { maximumFractionDigits: d == null ? 0 : d, minimumFractionDigits: 0 }).format(v); }
function money(v, cur) { return nf(Math.round(v)) + " " + (cur || "MDL"); }
function r100(v) { return Math.round(v / 100) * 100; }
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
function parseNum(s) { if (!s) return NaN; s = String(s).replace(/[\s\u00a0\u202f]/g, ""); if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) return parseFloat(s.replace(/,/g, "")); if (/,\d{1,2}$/.test(s) && s.indexOf(".") > -1) s = s.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ""); else s = s.replace(",", "."); return parseFloat(s); }

/* ------------------------------------------------------------------ the arithmetic (an approximation of the engine) */
var DIR_F = { S:1, SE:.96, SW:.96, E:.85, W:.85, NE:.7, NW:.7, N:.6, x:.95 };
var TILT_F = { "10":.9, "20":.96, "35":1, "45":.98, x:.98 };
var EUR = 19.6; /* MDL for one euro, roughly, for the concept */
function useOf(h) { return h.mode === "kwh" ? h.kwh : Math.round(h.bill * 12 / 2.9); }
function compute(o, h) {
  var f = DIR_F[h.dir] * TILT_F[h.tilt];
  var lo = o.kwp * 1124 * f, hi = o.kwp * 1320 * f, mid = (lo + hi) / 2;
  var saveLo = mid * 2.6, saveHi = mid * 3.26;
  var priceMdl = o.cur === "EUR" ? o.price * EUR : o.price;
  var payLo = priceMdl / saveHi, payHi = priceMdl / saveLo;
  var use = useOf(h), cover = Math.round(mid / use * 100);
  var r = { lo:lo, hi:hi, mid:mid, saveLo:saveLo, saveHi:saveHi, payLo:payLo, payHi:payHi, use:use, cover:cover, perKwp:o.price / o.kwp, probs:[], qs:[] };
  r.sProd = !o.prod ? "un" : o.prod > hi * 1.05 ? "bad" : o.prod > hi ? "ask" : o.prod >= lo ? "ok" : "pru";
  r.sSave = !o.save ? "un" : o.save > saveHi * 1.05 ? "bad" : o.save > saveHi ? "ask" : o.save >= saveLo ? "ok" : "pru";
  r.sPay = !o.pay ? "un" : o.pay < payLo * 0.9 ? "bad" : o.pay < payLo ? "ask" : o.pay <= payHi ? "ok" : "pru";
  r.sFit = cover > 115 ? "ask" : cover < 60 ? "ask" : "ok";
  var P = function (sev, key, vars) { var tk = (vars && vars.n === 1 && T.en[key + "_t1"]) ? key + "_t1" : key + "_t"; r.probs.push({ sev:sev, t:t(tk, vars), p:t(key + "_p", vars), q:t(key + "_q", vars) }); };
  if (o.arith) { P("bad", "p_arith1"); P("bad", "p_arith2"); }
  if (r.sProd === "bad" || r.sProd === "ask") P(r.sProd, "p_prod", { o:t("kwh_y", { v:nf(o.prod) }), h:t("kwh_y", { v:nf(r100(hi)) }) });
  if (r.sSave === "bad" || r.sSave === "ask") P(r.sSave, "p_save", { o:money(o.save, o.cur), h:money(r100(saveHi)) });
  if (r.sPay === "bad" || r.sPay === "ask") P(r.sPay, "p_pay", { o:t("yrs", { v:nf(o.pay, 1) }), l:t("yrs", { v:nf(payLo, 1) }) });
  if (o.upfront) P("ask", "p_up");
  if (cover > 115) P("ask", "p_fit", { p:cover, u:t("kwh_y", { v:nf(use) }) });
  else if (cover < 60) P("ask", "p_fit2", { p:cover, u:t("kwh_y", { v:nf(use) }) });
  if (o.miss.length) { var l = o.miss.map(function (k) { return t("i_" + k).toLowerCase(); }).join(", "); P("ask", "p_miss", { n:o.miss.length, list:l }); }
  r.probs.forEach(function (p) { r.qs.push({ q:p.q, why:"problem" }); });
  if (!o.modelKnown) r.qs.push({ q:t("q_model"), why:"std" });
  if (o.bat) r.qs.push({ q:t("q_cut"), why:"std" });
  if (o.ns.indexOf("wwork") > -1) r.qs.push({ q:t("q_war"), why:"std" });
  if (o.miss.indexOf("grid") === -1 && o.ns.indexOf("perm") > -1 && r.qs.length < 8) r.qs.push({ q:t("q_grid"), why:"std" });
  r.nBad = r.probs.filter(function (p) { return p.sev === "bad"; }).length;
  r.nAsk = r.probs.filter(function (p) { return p.sev === "ask"; }).length;
  r.level = r.nBad ? "bad" : r.nAsk ? "ask" : "ok";
  return r;
}

/* ------------------------------------------------------------------ screens */
var SCREENS = ["sRead", "sType", "sHome", "sLoad", "sResult", "sCompare"];
var STEP = { sRead:1, sType:1, sHome:2, sLoad:2, sResult:3, sCompare:3 };
function show(id, push) {
  if (push !== false && state.cur && state.cur !== id && state.cur !== "sLoad") state.hist.push(state.cur);
  state.cur = id;
  $("start").hidden = true; $("flow").hidden = false;
  SCREENS.forEach(function (s) { $(s).hidden = s !== id; });
  var n = STEP[id];
  [].forEach.call(document.querySelectorAll("#prog span"), function (sp) { var k = +sp.dataset.step; sp.className = k < n ? "done" : k === n ? "on" : ""; });
  window.scrollTo(0, 0);
  var h = $(id).querySelector("[tabindex='-1']"); if (h) h.focus({ preventScroll:true });
}
function goStart() { state.hist = []; state.cur = null; $("flow").hidden = true; $("start").hidden = false; window.scrollTo(0, 0); }
$("fBack").onclick = function () { var p = state.hist.pop(); if (p) show(p, false); else goStart(); };
$("fExit").onclick = goStart; $("home").onclick = function (e) { e.preventDefault(); goStart(); };

/* ------------------------------------------------------------------ the first screen */
function startOffer(id) {
  var o = JSON.parse(JSON.stringify(OFFERS[id]));
  state.offer = o; state.home = JSON.parse(JSON.stringify(o.home)); state.qOff = {}; state.hist = []; state.cur = null;
  renderRead(); show("sRead");
}
function fileChosen() { startOffer("a"); }
$("fileIn").onchange = fileChosen; $("camIn").onchange = fileChosen;
var drop = $("drop");
["dragenter", "dragover"].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.add("over"); }); });
["dragleave", "drop"].forEach(function (e) { drop.addEventListener(e, function (ev) { ev.preventDefault(); drop.classList.remove("over"); if (e === "drop") fileChosen(); }); });
$("typeGo").onclick = function () {
  state.offer = { id:"typed", who:"", price:0, cur:"MDL", kwp:0, n:0, w:0, inv:0, bat:0, prod:0, save:0, pay:0, arith:false, upfront:false, miss:[], ns:["wwork","perm","maint","docs","grid","meter"], modelKnown:false, readFromFile:false };
  state.home = { addr:"", dir:"S", tilt:"35", sup:"premier", mode:"bill", kwh:0, bill:550 };
  state.qOff = {}; state.hist = []; state.cur = null;
  fillType(); show("sType");
};
$("peekGo").onclick = function () { startOffer("a"); };

function renderPeek() {
  var o = OFFERS.a, r = compute(o, o.home);
  var rows = [["sc_prod", r.sProd], ["sc_save", r.sSave], ["sc_pay", r.sPay], ["sc_price", "un"]];
  document.querySelector("[data-t='peek_q']").textContent = t("peek_q", { n:r.qs.length });
  $("peekRows").innerHTML = rows.map(function (x) {
    var s = stWord(x[1]);
    return '<div class="mini-row st-' + stCls(x[1]) + '"><span class="sq"></span><b>' + esc(t(x[0])) + '</b><span class="s">' + esc(s) + "</span></div>";
  }).join("");
}
function renderExamples() {
  $("exGrid").innerHTML = EXAMPLES.map(function (e, i) {
    var r = compute(OFFERS[e.o], OFFERS[e.o].home);
    var word = r.level === "bad" ? t("as_bad") : r.level === "ask" ? t("as_ask") : t("as_ok");
    return '<button type="button" class="ex-card" data-o="' + e.o + '"><span class="ex-img"><img src="' + e.img + '" alt="" loading="lazy" decoding="async"></span><span class="ex-st st-' + r.level + '"><span class="sq"></span><span class="s">' + esc(word) + "</span></span><b>" + esc(t("ex" + (i + 1) + "_t")) + '</b><span class="d">' + esc(t("ex" + (i + 1) + "_d")) + '</span><span class="go">' + esc(t("ex_go")) + "</span></button>";
  }).join("");
  [].forEach.call(document.querySelectorAll(".ex-card"), function (b) { b.onclick = function () { startOffer(b.dataset.o); }; });
}
function stCls(s) { return s === "pru" ? "ok" : s; }
function stWord(s) { return s === "ok" ? t("s_ok") : s === "pru" ? t("s_pru") : s === "ask" ? t("s_ask") : s === "bad" ? t("s_bad") : t("s_un"); }

/* ------------------------------------------------------------------ 1a. what we read */
function renderRead() {
  var o = state.offer;
  $("rdSum").textContent = t("rd_sum", { n:o.n, w:o.w, kwp:nf(o.kwp, 2), inv:nf(o.inv, 1), bat:o.bat ? t("rd_bat", { bat:nf(o.bat, 2) }) : "", price:money(o.price, o.cur), who:o.who });
  var q = { a:{ price:"Total cu TVA: 72.967,20 lei", kwp:"Sistem fotovoltaic on-grid cu stocare, 6,6 kWp", bat:"Baterie litiu LFP 10,24 kWh", prod:"Productie estimata: 8.300 kWh/an.", save:"Economie estimata: 24.900 lei/an.", pay:"Recuperare investitie: 4,9 ani." },
            b:{ price:"Pret total: 64.800 lei (TVA inclus)", kwp:"16 module x 450 W = 7,2 kWp", inv:"Invertor on-grid 7 kW", prod:"Productie anuala: 10.500 kWh", save:"Economisiti 33.000 lei pe an", pay:"Amortizare in 2 ani" },
            c:{ price:"Total: 52.000 lei cu TVA", kwp:"10 x 500 W, 5 kWp", inv:"Invertor 5 kW", prod:"Productie estimata 6.000 kWh/an", save:"Economie aprox. 15.500 lei/an", pay:"Recuperare 3,4 ani" } }[o.id] || {};
  var tiles = [
    { k:"price", v:money(o.price, o.cur), src:t("src_page", { p:1 }) },
    { k:"kwp", v:nf(o.kwp, 2) + " kWp", src:t("src_page", { p:1 }) },
    { k:"inv", v:nf(o.inv, 1) + " kW", src:q.inv ? t("src_page", { p:1 }) : t("src_lines"), flag:!q.inv }
  ];
  if (o.bat) tiles.push({ k:"bat", v:nf(o.bat, 2) + " kWh", src:t("src_page", { p:1 }) });
  tiles.push({ k:"prod", v:t("kwh_y", { v:nf(o.prod) }), src:t("src_page", { p:1 }) },
             { k:"save", v:money(o.save, o.cur), src:t("src_page", { p:1 }) },
             { k:"pay", v:t("yrs", { v:nf(o.pay, 1) }), src:t("src_page", { p:1 }) });
  $("tiles").innerHTML = tiles.map(function (x) {
    return '<div class="tile' + (x.flag ? " flag" : "") + '" data-k="' + x.k + '"><span class="tile-k">' + esc(t("k_" + x.k)) + '</span><span class="tile-v num">' + esc(x.v) + "</span>" +
      (q[x.k] ? '<span class="tile-q">' + esc(q[x.k]) + "</span>" : "") +
      (x.flag ? '<span class="tile-flag">' + esc(t("flag_inv")) + "</span>" : "") +
      '<span class="tile-src"><span>' + esc(x.src) + '</span><button type="button" class="edit">' + esc(t("edit")) + "</button></span></div>";
  }).join("");
  [].forEach.call(document.querySelectorAll("#tiles .edit"), function (b) {
    b.onclick = function () {
      var tile = b.closest(".tile"), k = tile.dataset.k, v = tile.querySelector(".tile-v");
      if (b.dataset.on) { var n = parseNum(v.querySelector("input").value); if (!isNaN(n)) state.offer[k] = n; tile.classList.remove("flag"); var f = tile.querySelector(".tile-flag"); if (f) f.remove(); renderRead(); return; }
      b.dataset.on = 1; b.textContent = t("done");
      v.innerHTML = '<input class="num" inputmode="decimal" value="' + esc(String(state.offer[k]).replace(".", lang === "en" ? "." : ",")) + '">';
      v.querySelector("input").focus();
    };
  });
}
$("rdGo").onclick = function () { fillHome(); show("sHome"); };

/* ------------------------------------------------------------------ 1b. type the figures */
function seg(id, val, cb) {
  var g = $(id);
  [].forEach.call(g.querySelectorAll("button"), function (b) {
    b.setAttribute("aria-pressed", b.dataset.v === String(val) ? "true" : "false");
    b.onclick = function () { [].forEach.call(g.querySelectorAll("button"), function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); }); cb(b.dataset.v); };
  });
}
function fillType() {
  var o = state.offer;
  ["tyPrice", "tyKwp", "tyBat", "tyProd", "tySave", "tyPay", "tySeller"].forEach(function (i) { $(i).value = ""; $(i).removeAttribute("aria-invalid"); });
  if (o.price) $("tyPrice").value = nf(o.price); if (o.kwp) $("tyKwp").value = nf(o.kwp, 2);
  seg("tyCur", o.cur, function (v) { state.offer.cur = v; $("tyCurU").textContent = v; $("tySaveU").textContent = v; derive(); });
  seg("tyBatYN", o.bat ? 1 : 0, function (v) { $("tyBatF").hidden = v === "0"; if (v === "1") $("tyBat").focus(); });
  $("tyBatF").hidden = !o.bat; $("tyErr").textContent = ""; derive();
}
function derive() {
  var p = parseNum($("tyPrice").value), k = parseNum($("tyKwp").value);
  if (p > 0 && k > 0) { $("tyDer").hidden = false; $("tyDerT").textContent = t("ty_der", { v:money(p / k, state.offer.cur) }); } else $("tyDer").hidden = true;
}
["tyPrice", "tyKwp"].forEach(function (i) { $(i).addEventListener("input", derive); });
$("tyForm").onsubmit = function (e) {
  e.preventDefault();
  var o = state.offer, p = parseNum($("tyPrice").value), k = parseNum($("tyKwp").value);
  $("tyPrice").setAttribute("aria-invalid", !(p > 0)); $("tyKwp").setAttribute("aria-invalid", !(k > 0));
  if (!(p > 0 && k > 0)) { $("tyErr").textContent = t("ty_err"); return; }
  o.price = p; o.kwp = k; o.inv = Math.round(k * 0.9 * 10) / 10; o.n = Math.round(k * 1000 / 550); o.w = 550;
  o.bat = $("tyBatF").hidden ? 0 : (parseNum($("tyBat").value) || 0);
  o.prod = parseNum($("tyProd").value) || 0; o.save = parseNum($("tySave").value) || 0; o.pay = parseNum($("tyPay").value) || 0;
  o.who = $("tySeller").value.trim();
  fillHome(); show("sHome");
};

/* ------------------------------------------------------------------ 2. your home */
var DIRS = ["NW", "N", "NE", "W", "x", "E", "SW", "S", "SE"];
var TILTS = [["10", 4], ["20", 11], ["35", 20], ["45", 26], ["x", null]];
function fillHome() {
  var h = state.home;
  $("hmAddr").value = h.addr === "addr" ? t("addr_demo") : h.addr;
  $("hmAddr").placeholder = t("hm_addr_ph");
  showFound();
  seg("hmSup", h.sup, function (v) { state.home.sup = v; billHint(); });
  $("hmDir").innerHTML = DIRS.map(function (d) { return '<button type="button" class="' + (d === "x" ? "c" : "") + '" data-v="' + d + '" aria-pressed="' + (h.dir === d) + '">' + esc(t("d_" + d)) + "</button>"; }).join("");
  seg("hmDir", h.dir, function (v) { state.home.dir = v; });
  $("hmTilt").innerHTML = TILTS.map(function (x) {
    var svg = x[1] == null ? '<svg width="56" height="30" viewBox="0 0 56 30" aria-hidden="true"><text x="28" y="21" text-anchor="middle" font-size="18" font-weight="700" fill="#8E9A91">?</text></svg>' :
      '<svg width="56" height="30" viewBox="0 0 56 30" aria-hidden="true"><line x1="4" y1="27" x2="52" y2="27" stroke="#CED3C9" stroke-width="2"/><line x1="8" y1="27" x2="' + (8 + 40) + '" y2="' + (27 - x[1]) + '" stroke="#1E6B4E" stroke-width="4" stroke-linecap="round"/></svg>';
    return '<button type="button" data-v="' + x[0] + '" aria-pressed="' + (h.tilt === x[0]) + '">' + svg + "<span>" + esc(t("t_" + x[0])) + "</span></button>";
  }).join("");
  seg("hmTilt", h.tilt, function (v) { state.home.tilt = v; });
  seg("hmUseMode", h.mode, function (v) { state.home.mode = v; $("hmBillF").hidden = v !== "bill"; $("hmKwhF").hidden = v !== "kwh"; if (v === "kwh" && !$("hmKwh").value) $("hmKwh").value = nf(useOf({ mode:"bill", bill:state.home.bill })); });
  $("hmBillF").hidden = h.mode !== "bill"; $("hmKwhF").hidden = h.mode !== "kwh";
  $("hmBill").value = h.bill; $("hmKwh").value = h.kwh ? nf(h.kwh) : "";
  billHint();
}
function showFound() {
  var a = $("hmAddr").value.trim();
  if (a.length > 5) { $("hmFound").hidden = false; $("hmFoundT").textContent = t("hm_found", { a:a }); } else $("hmFound").hidden = true;
}
function billHint() {
  var b = +$("hmBill").value; state.home.bill = b;
  $("hmBillV").textContent = nf(b); $("hmBillU").textContent = t("hm_bill_u");
  $("hmBillH").textContent = t("hm_bill_h", { k:nf(r100(useOf({ mode:"bill", bill:b }))) });
}
$("hmBill").addEventListener("input", billHint);
$("hmAddr").addEventListener("input", showFound);
$("hmLoc").onclick = function () { $("hmAddr").value = t("loc_found"); showFound(); };
$("hmGo").onclick = function () {
  var h = state.home;
  h.addr = $("hmAddr").value.trim() || t("loc_found");
  if (h.mode === "kwh") { var k = parseNum($("hmKwh").value); h.kwh = k > 0 ? k : useOf({ mode:"bill", bill:h.bill }); }
  runLoad();
};
function runLoad() {
  show("sLoad");
  var li = document.querySelectorAll("#ldList li"), i = 0;
  [].forEach.call(li, function (x) { x.className = ""; }); $("ldBar").style.width = "0";
  (function step() {
    if (i > 0) li[i - 1].className = "done";
    if (i < li.length) { li[i].className = "on"; $("ldBar").style.width = ((i + 1) / li.length * 100) + "%"; i++; setTimeout(step, 520); }
    else setTimeout(function () { renderResult(); show("sResult"); }, 260);
  })();
}

/* ------------------------------------------------------------------ 3. the verdict */
function numberLine(label, st, lo, hi, mid, off, fmt) {
  if (!off) return '<div><div class="nl-top"><b>' + esc(label) + '</b><span class="s" style="color:var(--muted)">' + esc(t("s_none")) + '</span></div><p class="nl-d">' + esc(t("nl_none")) + "</p></div>";
  var min = Math.min(lo, off) , max = Math.max(hi, off), pad = (max - min) * 0.25 || 1;
  min = Math.max(0, min - pad); max = max + pad;
  var pc = function (v) { return ((v - min) / (max - min) * 100).toFixed(2) + "%"; };
  return '<div class="st-' + stCls(st) + '"><div class="nl-top"><b>' + esc(label) + '</b><span class="s">' + esc(stWord(st)) + "</span></div>" +
    '<div class="nl" aria-hidden="true"><div class="nl-track"></div><div class="nl-band" style="left:' + pc(lo) + ";width:calc(" + pc(hi) + " - " + pc(lo) + ')"></div><div class="nl-mid" style="left:' + pc(mid) + '"></div>' +
    '<div class="nl-off ' + stCls(st) + '" style="left:' + pc(off) + '"><span>' + esc(t("nl_off", { v:fmt(off) })) + "</span></div></div>" +
    '<div class="nl-ax"><span>' + esc(fmt(min)) + "</span><span>" + esc(fmt(max)) + "</span></div>" +
    '<p class="nl-d">' + esc(t("sc_band", { a:fmt(lo), b:fmt(hi) })) + "</p></div>";
}
function renderResult() {
  var o = state.offer, h = state.home, r = compute(o, h);
  state.r = r;
  var cur = o.cur;
  var kwh = function (v) { return t("kwh_y", { v:nf(r100(v)) }); };
  var mon = function (v) { return money(r100(v), cur); };
  var yr = function (v) { return t("yrs", { v:nf(v, 1) }); };

  /* the verdict band */
  $("vMeta").textContent = o.who ? t("v_meta", { who:o.who }) : t("v_meta_x");
  var lvl = r.level, sq = $("vSq");
  sq.style.background = lvl === "bad" ? "var(--red)" : lvl === "ask" ? "var(--amber)" : "var(--green-2)";
  if (lvl === "bad") $("vH").textContent = t("v_bad", { n:r.nBad === 1 ? t("v_bad_n1") : t("v_bad_n", { n:r.nBad }) });
  else if (lvl === "ask") $("vH").textContent = t("v_ask", { n:r.nAsk === 1 ? t("v_ask_n1") : t("v_ask_n", { n:r.nAsk }) });
  else $("vH").textContent = t("v_ok");
  var fine = [];
  if (r.sProd === "ok") fine.push(t("fw_prod"));
  if (r.sSave === "ok") fine.push(t("fw_save"));
  if (r.sPay === "ok") fine.push(t("fw_pay"));
  var fineLine = "";
  if (fine.length && lvl !== "ok") { var lst = fine.length > 1 ? fine.slice(0, -1).join(", ") + t("and") + fine[fine.length - 1] : fine[0]; lst = lst.charAt(0).toUpperCase() + lst.slice(1); fineLine = t(fine.length > 1 ? "v_p_fine" : "v_p_fine1", { list:lst }); }
  $("vP").textContent = (lvl === "bad" ? t("v_p_bad") : lvl === "ask" ? t("v_p_ask") : t("v_p_ok")) + fineLine;
  $("vDemo").hidden = o.id === "typed";
  if (o.id === "typed") $("vDemo").hidden = false, $("vDemo").textContent = t("v_demo").split(". ").slice(1).join(". ") || t("v_demo");
  else $("vDemo").textContent = t("v_demo");

  /* the four tiles */
  var sc = [
    { k:"sc_prod", st:r.sProd, v:o.prod ? kwh(o.prod) : t("s_none"), d:t("sc_band", { a:kwh(r.lo), b:kwh(r.hi) }) },
    { k:"sc_save", st:r.sSave, v:o.save ? mon(o.save) : t("s_none"), d:t("sc_band", { a:mon(r.saveLo), b:mon(r.saveHi) }) },
    { k:"sc_pay", st:r.sPay, v:o.pay ? yr(o.pay) : t("s_none"), d:t("sc_band", { a:nf(r.payLo, 1), b:yr(r.payHi) }) },
    { k:"sc_price", st:"un", v:money(o.price, cur), d:t("sc_per", { v:money(r.perKwp, cur) }) + ". " + t("sc_price_d") }
  ];
  $("score").innerHTML = sc.map(function (x) {
    var none = x.v === t("s_none");
    return '<div class="sc st-' + (none ? "un" : stCls(x.st)) + '"><span class="sc-k"><span class="sq"></span>' + esc(t(x.k)) + '</span><span class="sc-v num">' + esc(none ? "" : x.v) + '</span><span class="s">' + esc(none ? t("s_none") : stWord(x.st)) + '</span><span class="sc-d">' + esc(x.d) + "</span></div>";
  }).join("");

  /* problems */
  var pb = r.probs, bad = pb.filter(function (p) { return p.sev === "bad"; }), ask = pb.filter(function (p) { return p.sev !== "bad"; });
  var html = "";
  var list = function (arr) { return '<ul class="probs">' + arr.map(function (p) { return '<li class="prob' + (p.sev === "bad" ? "" : " ask") + '"><b>' + esc(p.t) + "</b><p>" + esc(p.p) + '</p><p class="ask-l"><em>' + esc(t("ask_l")) + "</em>" + esc(p.q) + "</p></li>"; }).join("") + "</ul>"; };
  if (bad.length) html += '<h3 class="sec-h"><span>' + esc(t("pr_h_bad")) + '</span><span class="cnt bad">' + bad.length + "</span></h3>" + list(bad);
  if (ask.length) html += '<h3 class="sec-h"' + (bad.length ? ' style="margin-top:22px"' : "") + "><span>" + esc(t("pr_h_ask")) + '</span><span class="cnt ask">' + ask.length + "</span></h3>" + list(ask);
  if (!pb.length) html = '<h3 class="sec-h">' + esc(t("pr_h_none")) + '</h3><p class="sec-p" style="margin:0">' + esc(t("pr_none")) + "</p>";
  $("probBox").innerHTML = html;

  /* number lines */
  var priceMdl = cur === "EUR" ? o.price * EUR : o.price;
  $("lines").innerHTML =
    numberLine(t("nl_prod"), r.sProd, r.lo, r.hi, r.mid, o.prod, kwh) +
    numberLine(t("nl_save"), r.sSave, r.saveLo, r.saveHi, (r.saveLo + r.saveHi) / 2, o.save, mon) +
    numberLine(t("nl_pay"), r.sPay, r.payLo, r.payHi, priceMdl / ((r.saveLo + r.saveHi) / 2), o.pay, yr);

  /* coverage */
  var items = ["mount", "cab", "prot", "earth", "mon", "comm", "grid", "meter", "perm", "docs", "maint", "wpan", "winv", "wwork", "pay", "valid"];
  $("cov").innerHTML = items.map(function (k) {
    var st = o.miss.indexOf(k) > -1 ? "bad" : o.ns.indexOf(k) > -1 ? "ask" : "ok";
    var w = st === "bad" ? t("c_miss") : st === "ask" ? t("c_ns") : t("c_in");
    return '<li class="st-' + st + '"><span><span class="sq ' + (st === "ask" ? "un" : st) + '"></span>' + esc(t("i_" + k)) + '</span><span class="s">' + esc(w) + "</span></li>";
  }).join("");

  /* the seven areas */
  var worst = function (arr) { return arr.indexOf("bad") > -1 ? "bad" : arr.indexOf("ask") > -1 ? "ask" : arr.indexOf("un") > -1 ? "un" : "ok"; };
  var F = function (st, s) { return '<p class="f st-' + st + '"><span class="sq"></span><span>' + esc(s) + "</span></p>"; };
  var areas = [
    { k:"a_doc", st:o.arith ? "bad" : "ok", body:(o.arith ? F("bad", t("p_arith1_p")) + F("bad", t("p_arith2_p")) : F("ok", t("f_doc_ok"))) + F("ok", t("f_kwp", { kwp:nf(o.kwp, 2) })) },
    { k:"a_prod", st:stCls(r.sProd), body:(o.prod ? F(stCls(r.sProd), t("f_prod", { o:kwh(o.prod), a:kwh(r.lo), b:kwh(r.hi) })) : F("un", t("nl_none"))) + F("ok", t("f_inv", { r:nf(o.kwp / (o.inv || o.kwp), 1) })) + "<p>" + esc(t("f_prod_src")) + "</p>" },
    { k:"a_fit", st:r.sFit, body:F(r.sFit, t("f_fit", { p:r.cover })) + (o.bat ? F("ok", t("f_bat")) : "") },
    { k:"a_money", st:worst([stCls(r.sSave), stCls(r.sPay)]), body:F("ok", t("f_money", { a:mon(r.saveLo), b:mon(r.saveHi) })) + F("un", t("f_tariff", { s:h.sup === "nord" ? "RED Nord" : "Premier Energy" })) + F("un", t("sc_price_d")) },
    { k:"a_comp", st:o.miss.length ? "ask" : o.upfront ? "ask" : "ok", body:(o.miss.length ? F("ask", t("p_miss_p", { list:o.miss.map(function (k) { return t("i_" + k).toLowerCase(); }).join(", ") })) : "") + (o.upfront ? F("ask", t("p_up_t")) : "") + F("ok", t("c_in") + ": " + ALL_IN.filter(function (k) { return o.ns.indexOf(k) < 0 && o.miss.indexOf(k) < 0; }).map(function (k) { return t("i_" + k).toLowerCase(); }).join(", ")) },
    { k:"a_eq", st:o.modelKnown ? "un" : "ask", body:(o.modelKnown ? "" : F("ask", t("f_eq"))) + F("un", t("f_eq2")) },
    { k:"a_tech", st:"un", body:F("un", t("f_tech")) }
  ];
  $("areas").innerHTML = areas.map(function (a) {
    var w = a.st === "bad" ? t("as_bad") : a.st === "ask" ? t("as_ask") : a.st === "un" ? t("as_un") : t("as_ok");
    return '<details><summary class="st-' + a.st + '"><span class="sq"></span><b>' + esc(t(a.k)) + '</b><span class="s">' + esc(w) + '</span></summary><div class="body">' + a.body + "</div></details>";
  }).join("");

  /* questions */
  renderQs();

  /* the offer in short */
  var dirW = t("d_" + h.dir), tiltW = t("t_" + h.tilt);
  var rows = [
    ["o_who", o.who || t("o_none")],
    ["o_sys", t("o_sys_v", { kwp:nf(o.kwp, 2), inv:nf(o.inv, 1), bat:o.bat ? t("o_bat_v", { bat:nf(o.bat, 2) }) : "" })],
    ["o_price", money(o.price, cur)], ["o_per", money(r.perKwp, cur)],
    ["o_home", t("o_home_v", { d:dirW, t:tiltW })], ["o_use", t("kwh_y", { v:nf(r100(r.use)) })]
  ];
  $("osum").innerHTML = rows.map(function (x) { return "<div><dt>" + esc(t(x[0])) + "</dt><dd>" + esc(x[1]) + "</dd></div>"; }).join("");
}
function activeQs() { return state.r.qs.filter(function (q, i) { return !state.qOff[i]; }); }
function renderQs() {
  var r = state.r;
  $("qs").innerHTML = r.qs.map(function (q, i) {
    return '<li class="' + (state.qOff[i] ? "off" : "") + '"><label><input type="checkbox" data-i="' + i + '"' + (state.qOff[i] ? "" : " checked") + "><span>" + esc(q.q) + "</span><small>" + esc(q.why === "problem" ? t("q_why_problem") : t("q_why_std")) + "</small></label></li>";
  }).join("");
  [].forEach.call(document.querySelectorAll("#qs input"), function (c) { c.onchange = function () { state.qOff[c.dataset.i] = !c.checked; renderQs(); }; });
  var a = activeQs(), body = t("q_intro") + "\n" + a.map(function (q, i) { return (i + 1) + ". " + q.q; }).join("\n");
  $("qCnt").textContent = a.length;
  $("vAskT").textContent = a.length === 1 ? t("v_ask_btn1") : t("v_ask_btn", { n:a.length });
  $("qWa").href = "https://wa.me/?text=" + encodeURIComponent(body);
  $("qMail").href = "mailto:?subject=" + encodeURIComponent(t("q_subj")) + "&body=" + encodeURIComponent(body);
  $("qCopy").textContent = t("q_copy");
  $("qCopy").onclick = function () {
    var done = function () { $("qCopy").innerHTML = '<span class="copied">' + esc(t("q_copied")) + "</span>"; setTimeout(function () { $("qCopy").textContent = t("q_copy"); }, 1800); };
    if (navigator.clipboard) navigator.clipboard.writeText(body).then(done, done); else done();
  };
}
$("osEdit").onclick = function () { if (state.offer.readFromFile) { renderRead(); show("sRead"); } else { fillType(); restoreType(); show("sType"); } };
function restoreType() { var o = state.offer; $("tyPrice").value = nf(o.price); $("tyKwp").value = nf(o.kwp, 2); if (o.prod) $("tyProd").value = nf(o.prod); if (o.save) $("tySave").value = nf(o.save); if (o.pay) $("tyPay").value = nf(o.pay, 1); $("tySeller").value = o.who; if (o.bat) { $("tyBat").value = nf(o.bat, 2); } derive(); }
$("rPrint").onclick = function () { window.print(); };
$("rNew").onclick = goStart;

/* ------------------------------------------------------------------ compare */
$("vCmp").onclick = function () {
  var other = state.offer.id === "b" ? "c" : "b";
  renderCompare(state.offer, state.home, OFFERS[other]); show("sCompare");
};
$("cpBack").onclick = function () { var p = state.hist.pop(); show(p || "sResult", false); };
function renderCompare(o1, h, o2) {
  var r1 = compute(o1, h), r2 = compute(o2, h);
  var A = o1.who || "A", B = o2.who;
  var lvlW = function (r) { return r.level === "bad" ? t("as_bad") : r.level === "ask" ? t("as_ask") : t("as_ok"); };
  var cell = function (txt, best, st) { return "<td><span class=\"w" + (st ? " st-" + st : "") + "\">" + (st ? '<span class="sq"></span>' : "") + "<span>" + esc(txt) + "</span>" + (best ? '<span class="best"><span class="sq ok"></span>' + esc(t("cp_best")) + "</span>" : "") + "</span></td>"; };
  var rows = [
    [t("cp_verdict"), lvlW(r1), lvlW(r2), null, r1.level, r2.level],
    [t("o_price"), money(o1.price, o1.cur), money(o2.price, o2.cur), o1.price < o2.price ? 1 : 2],
    [t("o_per"), money(r1.perKwp, o1.cur), money(r2.perKwp, o2.cur), r1.perKwp < r2.perKwp ? 1 : 2],
    [t("o_sys"), t("o_sys_v", { kwp:nf(o1.kwp, 2), inv:nf(o1.inv, 1), bat:o1.bat ? t("o_bat_v", { bat:nf(o1.bat, 2) }) : "" }), t("o_sys_v", { kwp:nf(o2.kwp, 2), inv:nf(o2.inv, 1), bat:o2.bat ? t("o_bat_v", { bat:nf(o2.bat, 2) }) : "" })],
    [t("sc_prod"), t("kwh_y", { v:nf(o1.prod) }) + ", " + stWord(r1.sProd).toLowerCase(), t("kwh_y", { v:nf(o2.prod) }) + ", " + stWord(r2.sProd).toLowerCase(), null, stCls(r1.sProd), stCls(r2.sProd)],
    [t("sc_pay"), t("yrs", { v:nf(o1.pay, 1) }) + ", " + stWord(r1.sPay).toLowerCase(), t("yrs", { v:nf(o2.pay, 1) }) + ", " + stWord(r2.sPay).toLowerCase(), null, stCls(r1.sPay), stCls(r2.sPay)],
    [t("cp_issues"), String(r1.probs.length), String(r2.probs.length), r1.probs.length < r2.probs.length ? 1 : r2.probs.length < r1.probs.length ? 2 : 0]
  ];
  $("cmpT").innerHTML = '<thead><tr><th></th><th>' + esc(A) + "<small>" + esc(t("o_sys_v", { kwp:nf(o1.kwp, 2), inv:nf(o1.inv, 1), bat:"" })) + "</small></th><th>" + esc(B) + "<small>" + esc(t("o_sys_v", { kwp:nf(o2.kwp, 2), inv:nf(o2.inv, 1), bat:"" })) + "</small></th></tr></thead><tbody>" +
    rows.map(function (x) { return "<tr><th>" + esc(x[0]) + "</th>" + cell(x[1], x[3] === 1, x[4]) + cell(x[2], x[3] === 2, x[5]) + "</tr>"; }).join("") + "</tbody>";
  var cheap = r1.perKwp <= r2.perKwp ? A : B, fewer = r1.probs.length <= r2.probs.length ? A : B;
  $("cmpSum").innerHTML = cheap === fewer ? t("cp_sum_same", { a:esc(cheap) }) : t("cp_sum", { a:esc(cheap), b:esc(fewer) });
}

/* ------------------------------------------------------------------ language */
function applyLang(l) {
  lang = l; document.documentElement.lang = l;
  [].forEach.call(document.querySelectorAll("[data-t]"), function (el) { el.textContent = t(el.dataset.t); });
  [].forEach.call(document.querySelectorAll("[data-alt]"), function (el) { el.alt = t(el.dataset.alt); });
  [].forEach.call(document.querySelectorAll(".langs button"), function (b) { b.setAttribute("aria-pressed", b.dataset.lang === l ? "true" : "false"); });
  document.title = "VoltMira, " + t("nav_verify").toLowerCase();
  renderPeek(); renderExamples();
  if (state.offer) {
    if (state.cur === "sRead") renderRead();
    if (state.cur === "sHome") fillHome();
    if (state.cur === "sType") derive();
    if (state.cur === "sResult") renderResult();
    if (state.cur === "sCompare") $("vCmp").onclick();
  }
}
[].forEach.call(document.querySelectorAll(".langs button"), function (b) { b.onclick = function () { applyLang(b.dataset.lang); }; });
applyLang(/^#?(en|ru)$/.test(location.hash) ? location.hash.replace("#", "") : "ro");
})();
