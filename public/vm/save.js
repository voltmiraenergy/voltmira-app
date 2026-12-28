/* public/vm/save.js: "Save this analysis", for the two public tools (Discover on the homepage, Verify). A plain ES module with no build step and no
   dependency, so both static pages load it the same way: <script type="module" src="/vm/save.js">. It exposes window.VoltMiraSave.
   What it does and does not do:
   - It shows nothing unless the server says saving works in this environment (GET /api/my/session: available and canSave) AND the result carries a
     signature (the engine's answer has `attest`). A page where saving cannot work never offers it.
   - The analysis stays in this page's memory until the person presses Save. Nothing is written to localStorage, sessionStorage, IndexedDB or a URL.
   - Not signed in: the same account form as My VoltMira's sign-in page (2026-12-24): "Intră în cont" with an e-mail and a password, or "Cont nou",
     confirmed once by an e-mailed link. Signed in on this page: the analysis is saved at once by the page showing it. A new account (or a new password
     chosen from the e-mailed link) signs in whichever browser opens the link: when that is this one, the page notices the session and saves. No account
     is needed to get a result.
   - What is sent is the engine's own result and its signature, which the server checks; it cannot be edited on the way. The browser never gets a token
     (the session cookie is HttpOnly) and never talks to the database.
   Everything from the server goes in with textContent. */
const STR = {
  ro: {
    title: "Salvează această analiză", lead: "Păstrează rezultatele și revino la ele oricând din contul tău VoltMira.",
    saves_h: "Ce se salvează", saves_1: "Datele pe care le-ai confirmat și rezultatul, așa cum le-a calculat VoltMira, cu ipotezele și sursele lui.",
    saves_2: "Fragmente scurte din ofertă, lângă fiecare valoare (nu fișierul).", saves_3: "Fișierul original nu se salvează.", saves_4: "Poți șterge analiza oricând din cont.",
    privacy: "Politica de confidențialitate", btn_save: "Salvează analiza", btn_save_as: "Salvează în contul {email}",
    property_l: "Leag-o de o proprietate (opțional)", property_none: "Fără proprietate", email_l: "Adresa ta de e-mail", working: "Se lucrează",
    tab_in: "Intră în cont", tab_up: "Cont nou", pw_l: "Parola", pw_show: "Arată", pw_hide: "Ascunde", pw_show_l: "Arată parola", pw_hide_l: "Ascunde parola",
    pw_rule: "Cel puțin 8 caractere. Mai lungă e mai sigură.", in_save: "Intră în cont și salvează", up_send: "Creează contul", how: "Contul e gratuit. Doar tu îți vezi analizele.",
    forgot: "Ai uitat parola?", forgot_need: "Scrie mai întâi adresa ta de e-mail, apoi apasă din nou pe „Ai uitat parola?”.",
    forgot_sent: "Dacă există un cont pentru {email}, i-am trimis un link pentru o parolă nouă. Deschide-l în acest browser și analiza se salvează aici.",
    up_sent: "Ți-am trimis un link la {email}. Apasă-l în acest browser și analiza se salvează aici, automat. Dacă îl deschizi în alt browser, revino și intră în cont.",
    resend: "Trimite linkul din nou", resent: "Am trimis linkul din nou.", open_login: "Deschide My VoltMira",
    saved: "Analiza este salvată în contul tău.", saved_again: "Această analiză era deja salvată.", open: "Deschide în My VoltMira",
    e_email: "Introdu o adresă de e-mail validă.", e_invalid: "E-mailul sau parola nu se potrivesc.", e_pw_empty: "Scrie parola.",
    e_pw_short: "Parola are nevoie de cel puțin 8 caractere.", e_pw_long: "Parola e prea lungă: cel mult 72 de caractere.", e_weak: "Alege o parolă mai greu de ghicit.",
    e_not_confirmed: "Adresa nu este confirmată încă. Deschide linkul din e-mailul nostru, sau cere-l din nou.",
    e_exists: "Există deja un cont pentru această adresă. Intră în cont, sau alege o parolă nouă.",
    e_captcha: "Aici intrarea cere o verificare. Intră în cont pe pagina My VoltMira, care se deschide alături, apoi revino: analiza se salvează aici.",
    e_send: "Nu am putut trimite e-mailul. Încearcă din nou peste câteva minute.", e_rate: "Prea multe încercări. Așteaptă puțin și încearcă din nou.", e_network: "Nu s-a putut contacta serverul. Verifică conexiunea.",
    e_expired: "Rezultatul este prea vechi ca să fie salvat. Rulează din nou analiza.", e_bad: "Nu am putut verifica acest rezultat. Rulează din nou analiza.", e_limit: "Ai atins limita de analize salvate.",
    e_unavailable: "Salvarea nu este disponibilă momentan.", e_generic: "Ceva nu a mers. Încearcă din nou.", e_rate_email: "Am trimis deja un e-mail acum câteva momente. Așteaptă un minut.",
    using_property: "Folosim proprietatea ta salvată: {name}.",
  },
  en: {
    title: "Save this analysis", lead: "Keep the results and come back to them any time from your VoltMira account.",
    saves_h: "What is saved", saves_1: "The data you confirmed and the result, as VoltMira calculated it, with its assumptions and sources.",
    saves_2: "Short excerpts of the proposal next to each value (not the file).", saves_3: "The original file is not saved.", saves_4: "You can delete the analysis at any time from your account.",
    privacy: "Privacy policy", btn_save: "Save the analysis", btn_save_as: "Save to the account {email}",
    property_l: "Link it to a property (optional)", property_none: "No property", email_l: "Your email address", working: "Working",
    tab_in: "Sign in", tab_up: "New account", pw_l: "Password", pw_show: "Show", pw_hide: "Hide", pw_show_l: "Show the password", pw_hide_l: "Hide the password",
    pw_rule: "At least 8 characters. Longer is safer.", in_save: "Sign in and save", up_send: "Create account", how: "The account is free. Only you see your analyses.",
    forgot: "Forgot your password?", forgot_need: "Type your email address first, then press \"Forgot your password?\" again.",
    forgot_sent: "If there is an account for {email}, we sent it a link to choose a new password. Open it in this browser and the analysis is saved here.",
    up_sent: "We sent a link to {email}. Press it in this browser and the analysis is saved here, automatically. If you open it in another browser, come back and sign in.",
    resend: "Send the link again", resent: "We sent the link again.", open_login: "Open My VoltMira",
    saved: "The analysis is saved in your account.", saved_again: "This analysis was already saved.", open: "Open in My VoltMira",
    e_email: "Enter a valid email address.", e_invalid: "The email or the password is not right.", e_pw_empty: "Type your password.",
    e_pw_short: "The password needs at least 8 characters.", e_pw_long: "The password is too long: 72 characters at most.", e_weak: "Choose a password that is harder to guess.",
    e_not_confirmed: "This address is not confirmed yet. Open the link in our email, or ask for it again.",
    e_exists: "There is already an account for this address. Sign in, or choose a new password.",
    e_captcha: "Signing in here needs a check. Sign in on the My VoltMira page, which opens alongside, then come back: the analysis is saved here.",
    e_send: "We could not send the email. Try again in a few minutes.", e_rate: "Too many attempts. Wait a moment and try again.", e_network: "Could not reach the server. Check your connection.",
    e_expired: "This result is too old to be saved. Run the analysis again.", e_bad: "We could not verify this result. Run the analysis again.", e_limit: "You have reached the limit of saved analyses.",
    e_unavailable: "Saving is not available right now.", e_generic: "Something went wrong. Please try again.", e_rate_email: "We sent an email a moment ago. Wait a minute.",
    using_property: "Using your saved property: {name}.",
  },
  ru: {
    title: "Сохранить этот анализ", lead: "Сохраните результаты и возвращайтесь к ним в любое время из вашего аккаунта VoltMira.",
    saves_h: "Что сохраняется", saves_1: "Подтверждённые вами данные и результат в том виде, как их рассчитал VoltMira, с допущениями и источниками.",
    saves_2: "Короткие фрагменты предложения рядом с каждым значением (не сам файл).", saves_3: "Исходный файл не сохраняется.", saves_4: "Вы можете удалить анализ в любой момент в аккаунте.",
    privacy: "Политика конфиденциальности", btn_save: "Сохранить анализ", btn_save_as: "Сохранить в аккаунт {email}",
    property_l: "Привязать к объекту (по желанию)", property_none: "Без объекта", email_l: "Ваш адрес электронной почты", working: "Выполняется",
    tab_in: "Вход", tab_up: "Новый аккаунт", pw_l: "Пароль", pw_show: "Показать", pw_hide: "Скрыть", pw_show_l: "Показать пароль", pw_hide_l: "Скрыть пароль",
    pw_rule: "Не менее 8 символов. Чем длиннее, тем надёжнее.", in_save: "Войти и сохранить", up_send: "Создать аккаунт", how: "Аккаунт бесплатный. Ваши анализы видите только вы.",
    forgot: "Забыли пароль?", forgot_need: "Сначала введите адрес e-mail, затем снова нажмите «Забыли пароль?».",
    forgot_sent: "Если для {email} есть аккаунт, мы отправили на него ссылку для нового пароля. Откройте её в этом браузере, и анализ сохранится здесь.",
    up_sent: "Мы отправили ссылку на {email}. Нажмите её в этом браузере, и анализ сохранится здесь автоматически. Если откроете её в другом браузере, вернитесь и войдите.",
    resend: "Отправить ссылку ещё раз", resent: "Мы отправили ссылку ещё раз.", open_login: "Открыть My VoltMira",
    saved: "Анализ сохранён в вашем аккаунте.", saved_again: "Этот анализ уже был сохранён.", open: "Открыть в My VoltMira",
    e_email: "Введите корректный адрес электронной почты.", e_invalid: "Неверный e-mail или пароль.", e_pw_empty: "Введите пароль.",
    e_pw_short: "Пароль должен содержать не менее 8 символов.", e_pw_long: "Пароль слишком длинный: не более 72 символов.", e_weak: "Выберите пароль, который сложнее угадать.",
    e_not_confirmed: "Адрес ещё не подтверждён. Откройте ссылку из нашего письма или запросите её снова.",
    e_exists: "Для этого адреса уже есть аккаунт. Войдите или выберите новый пароль.",
    e_captcha: "Для входа здесь нужна проверка. Войдите на странице My VoltMira, которая откроется рядом, затем вернитесь: анализ сохранится здесь.",
    e_send: "Не удалось отправить письмо. Повторите через несколько минут.", e_rate: "Слишком много попыток. Подождите и повторите.", e_network: "Не удалось связаться с сервером. Проверьте соединение.",
    e_expired: "Этот результат слишком старый, чтобы его сохранить. Запустите анализ заново.", e_bad: "Не удалось проверить этот результат. Запустите анализ заново.", e_limit: "Достигнут лимит сохранённых анализов.",
    e_unavailable: "Сохранение сейчас недоступно.", e_generic: "Что-то пошло не так. Попробуйте ещё раз.", e_rate_email: "Мы только что отправили письмо. Подождите минуту.",
    using_property: "Используем ваш сохранённый объект: {name}.",
  },
};
const code = (document.documentElement.lang || "ro").slice(0, 2);
const L = STR[code] || STR.en;   // Ukrainian visitors get English: the workspace is not offered in Ukrainian
const t = (k, p) => String(L[k] || k).replace(/\{(\w+)\}/g, (_, n) => (p && p[n] != null ? p[n] : ""));
const PRIVACY = "/privacy";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
// the account rules of lib/my/passwordStrength.js (this file has no build step, so they are repeated; lib/my/pages.test.js keeps them equal)
const PW_MIN = 8;
const PW_MAX_BYTES = 72;
const NEXT = "/my";   // where the e-mailed link goes on to, in the browser that opens it

async function call(method, url, body) {
  try {
    const res = await fetch(url, { method, credentials: "same-origin", headers: body === undefined ? { Accept: "application/json" } : { Accept: "application/json", "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
    let json = null;
    try { json = await res.json(); } catch { /* no body */ }
    return { ok: res.ok, status: res.status, body: json };
  } catch {
    return { ok: false, status: 0, body: null, network: true };
  }
}

function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}

let session = null;
const getSession = () => (session ||= call("GET", "/api/my/session").then((r) => (r.ok && r.body ? r.body : { available: false })));
const dropSession = () => { session = null; };
let cssLoaded = false;
function loadCss() {
  if (cssLoaded) return;
  cssLoaded = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "/vm/save.css?v=4";
  document.head.appendChild(link);
}

/** The property chosen on the way in (?property=<uuid>), if the address carries one. */
const wantedProperty = () => { const p = new URLSearchParams(location.search).get("property"); return p && UUID.test(p) ? p.toLowerCase() : null; };

const errText = (r) => {
  const e = r.body && r.body.error;
  if (r.network) return t("e_network");
  if (r.status === 429) return e === "rate_email" ? t("e_rate_email") : t("e_rate");
  if (r.status === 410 || e === "expired") return t("e_expired");
  if (e === "bad_attestation" || e === "bad_request") return t("e_bad");
  if (r.status === 409 && e === "limit_reached") return t("e_limit");
  if (r.status === 503) return t("e_unavailable");
  return t("e_generic");
};

/**
 * Offer to save one analysis. `container`: an element of the page. `payload`: { kind: "discover"|"verify", attest, result } exactly as the
 * engine's answer gave them (`result` is the answer without its `attest`). Safe to call again for a new result: the old panel is replaced.
 */
async function mount(container, payload) {
  if (!container || !payload || !payload.attest || !payload.result) return;
  const s = await getSession();
  if (!s || !s.available || !s.canSave) { container.hidden = true; return; }
  loadCss();
  container.hidden = false;
  container.textContent = "";
  container.classList.add("vms");
  const root = el("section", "vms-box", container);
  root.setAttribute("aria-labelledby", "vms-h");
  el("h3", "vms-h", root, t("title")).id = "vms-h";
  el("p", "vms-lead", root, t("lead"));

  const sec = el("details", "vms-what", root);
  el("summary", "", sec, t("saves_h"));
  const ul = el("ul", "", sec);
  el("li", "", ul, t("saves_1"));
  if (payload.kind === "verify") el("li", "", ul, t("saves_2"));
  el("li", "", ul, t("saves_3"));
  el("li", "", ul, t("saves_4"));
  const pl = el("p", "vms-fine", sec); const a = el("a", "", pl, t("privacy")); a.href = PRIVACY;

  const body = el("div", "vms-body", root);
  const live = el("p", "vms-msg", root); live.setAttribute("role", "status");
  const fail = (text) => { live.textContent = text; live.classList.add("vms-err"); };
  const clearMsg = () => { live.textContent = ""; live.classList.remove("vms-err"); };

  let propertyId = null;
  let choice = null;       // the <select> of properties, when the person has any

  async function save(btn) {
    clearMsg();
    if (btn) { btn.disabled = true; btn.dataset.label = btn.textContent; btn.textContent = t("working"); }
    const r = await call("POST", "/api/my/analyses", { attest: payload.attest, result: payload.result, ...(choice && choice.value ? { propertyId: choice.value } : propertyId ? { propertyId } : {}) });
    if (r.ok && r.body && r.body.url) {
      body.textContent = "";
      const ok = el("div", "vms-done", body);
      el("p", "vms-ok", ok, r.body.duplicate ? t("saved_again") : t("saved")).setAttribute("role", "status");
      const open = el("a", "vms-btn vms-amber", ok, t("open")); open.href = r.body.url;
      open.focus();
      return;
    }
    if (btn) { btn.disabled = false; btn.textContent = btn.dataset.label; }
    fail(errText(r));
  }

  async function propertyPicker(parent) {
    const r = await call("GET", "/api/my/properties");
    const rows = r.ok && r.body && Array.isArray(r.body.properties) ? r.body.properties : [];
    if (!rows.length) return;
    const want = wantedProperty();
    const lab = el("label", "vms-field", parent);
    el("span", "", lab, t("property_l"));
    choice = el("select", "vms-inp", lab);
    el("option", "", choice, t("property_none")).value = "";
    for (const p of rows) { const o = el("option", "", choice, p.name); o.value = p.id; if (want && p.id === want) o.selected = true; }
  }

  function signedInView(email) {
    body.textContent = "";
    propertyPicker(body).then(() => {
      const btn = el("button", "vms-btn vms-green", body, email ? t("btn_save_as", { email }) : t("btn_save"));
      btn.type = "button";
      btn.addEventListener("click", () => save(btn));
    });
  }

  // Not signed in: "Salvează analiza" opens the account form, as on My VoltMira's sign-in page.
  let watching = null;
  // a session that appears in this browser (the e-mailed link pressed in another tab, a password chosen there): saved at once
  function watchForSession() {
    if (watching) return;
    watching = setInterval(async () => {
      if (!root.isConnected) { clearInterval(watching); watching = null; return; }   // a newer result replaced this panel
      dropSession();
      const cur = await getSession();
      if (cur && cur.signedIn && watching) { clearInterval(watching); watching = null; signedInThenSave(); }
    }, 4000);
  }
  const note = (text) => { live.textContent = text; live.classList.remove("vms-err"); };
  const busy = (btn, on, label) => { btn.disabled = on; btn.textContent = on ? t("working") : label; };

  function emailView() {
    body.textContent = "";
    const first = el("button", "vms-btn vms-amber", body, t("btn_save"));
    first.type = "button";
    first.addEventListener("click", () => accountForm("signin"));
  }

  // the confirmation e-mail again (an account not confirmed yet), at most once a minute from here
  function resendButton(parent, addr) {
    const b = el("button", "vms-btn vms-ghost", parent, t("resend"));
    b.type = "button";
    b.addEventListener("click", async () => {
      clearMsg();
      busy(b, true, t("resend"));
      const r = await call("POST", "/api/my/auth/resend", { email: addr, next: NEXT });
      busy(b, false, t("resend"));
      if (r.ok) { note(t("resent")); b.disabled = true; setTimeout(() => { b.disabled = false; }, 60000); watchForSession(); return; }
      fail((r.body && r.body.error) === "captcha" ? t("e_captcha") : errText(r));
    });
    return b;
  }

  // the sign-in needs a CAPTCHA here (MY_CAPTCHA on): this panel draws none, so the person signs in on My VoltMira's page beside this one
  function captchaFallback(parent) {
    fail(t("e_captcha"));
    const a = el("a", "vms-btn vms-ghost", parent, t("open_login"));
    a.href = `/my/login?lang=${code}`; a.target = "_blank"; a.rel = "noopener";
    watchForSession();
  }

  function accountForm(mode, keep = "") {
    body.textContent = "";
    clearMsg();
    const isUp = mode === "signup";
    const tabs = el("div", "vms-tabs", body);
    const tIn = el("button", "vms-tab", tabs, t("tab_in")); tIn.type = "button"; tIn.setAttribute("aria-pressed", String(!isUp));
    const tUp = el("button", "vms-tab", tabs, t("tab_up")); tUp.type = "button"; tUp.setAttribute("aria-pressed", String(isUp));
    const form = el("form", "vms-form", body);
    form.noValidate = true;
    const ef = el("div", "vms-field", form);
    const elab = el("label", "", ef, t("email_l")); elab.htmlFor = "vms-email";
    const email = el("input", "vms-inp", ef);
    email.id = "vms-email"; email.type = "email"; email.name = "email"; email.autocomplete = isUp ? "email" : "username"; email.inputMode = "email";
    email.spellcheck = false; email.setAttribute("autocapitalize", "none"); email.value = keep;
    const pf = el("div", "vms-field", form);
    const plab = el("label", "", pf, t("pw_l")); plab.htmlFor = "vms-pw";
    const wrap = el("div", "vms-pw", pf);
    const pw = el("input", "vms-inp", wrap);
    pw.id = "vms-pw"; pw.type = "password"; pw.name = "password"; pw.autocomplete = isUp ? "new-password" : "current-password";
    pw.spellcheck = false; pw.setAttribute("autocapitalize", "none");
    const eye = el("button", "vms-pw-t", wrap, t("pw_show"));
    eye.type = "button"; eye.setAttribute("aria-pressed", "false"); eye.setAttribute("aria-label", t("pw_show_l")); eye.setAttribute("aria-controls", "vms-pw");
    eye.addEventListener("click", () => {
      const show = pw.type === "password";
      pw.type = show ? "text" : "password";
      eye.textContent = show ? t("pw_hide") : t("pw_show");
      eye.setAttribute("aria-pressed", String(show));
      eye.setAttribute("aria-label", show ? t("pw_hide_l") : t("pw_show_l"));
    });
    if (isUp) el("p", "vms-fine vms-rule", pf, t("pw_rule"));
    else { const fg = el("button", "vms-link", pf, t("forgot")); fg.type = "button"; fg.addEventListener("click", forgot); }
    const label = isUp ? t("up_send") : t("in_save");
    const go = el("button", "vms-btn " + (isUp ? "vms-amber" : "vms-green"), form, label); go.type = "submit";
    const extra = el("div", "vms-row", form);
    el("p", "vms-fine", form, t("how"));
    tIn.addEventListener("click", () => { if (isUp) accountForm("signin", email.value.trim()); });
    tUp.addEventListener("click", () => { if (!isUp) accountForm("signup", email.value.trim()); });
    (keep ? pw : email).focus();

    async function forgot() {
      clearMsg(); extra.textContent = "";
      const addr = email.value.trim();
      if (!EMAIL.test(addr)) { fail(t("forgot_need")); email.focus(); return; }
      const r = await call("POST", "/api/my/auth/forgot", { email: addr });
      if (r.ok) { note(t("forgot_sent", { email: addr })); watchForSession(); return; }
      if ((r.body && r.body.error) === "captcha") { captchaFallback(extra); return; }
      fail(errText(r));
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg(); extra.textContent = "";
      const addr = email.value.trim();
      const pass = pw.value;
      if (!EMAIL.test(addr)) { fail(t("e_email")); email.focus(); return; }
      if (!pass) { fail(t("e_pw_empty")); pw.focus(); return; }
      if (isUp && [...pass].length < PW_MIN) { fail(t("e_pw_short")); pw.focus(); return; }
      if (new TextEncoder().encode(pass).length > PW_MAX_BYTES) { fail(t("e_pw_long")); pw.focus(); return; }
      busy(go, true, label);
      const r = await call("POST", isUp ? "/api/my/auth/signup" : "/api/my/auth/signin", { email: addr, password: pass, next: NEXT });
      const err = r.body && r.body.error;
      if (r.ok && r.body && (r.body.signedIn || !isUp)) { dropSession(); signedInThenSave(); return; }
      if (r.ok) { sentView(addr); return; }
      busy(go, false, label);
      if (err === "invalid") { pw.value = ""; fail(t("e_invalid")); pw.focus(); return; }
      if (err === "not_confirmed") { fail(t("e_not_confirmed")); resendButton(extra, addr); watchForSession(); return; }
      if (err === "bad_password") { fail(t("e_pw_short")); pw.focus(); return; }
      if (err === "weak_password") { fail(t("e_weak")); pw.focus(); return; }
      if (err === "exists") { fail(t("e_exists")); return; }
      if (err === "bad_email") { fail(t("e_email")); email.focus(); return; }
      if (err === "captcha") { captchaFallback(extra); return; }
      if (err === "send_failed") { fail(t("e_send")); return; }
      fail(errText(r));
    });
  }

  // after "Creează contul": the link is on its way; pressing it in this browser saves here (watchForSession)
  function sentView(addr) {
    body.textContent = "";
    el("p", "vms-sent", body, t("up_sent", { email: addr }));
    const row = el("div", "vms-row", body);
    resendButton(row, addr);
    const back = el("button", "vms-btn vms-ghost", row, t("tab_in"));
    back.type = "button";
    back.addEventListener("click", () => accountForm("signin", addr));
    watchForSession();
  }

  async function signedInThenSave() {
    // the sign-in just happened on this page: save at once, with the property the person came with (if any), and show the result of saving
    body.textContent = "";
    const want = wantedProperty();
    if (want) propertyId = want;
    await save(null);
  }

  if (s.signedIn) signedInView(s.email || "");
  else emailView();
}

/**
 * ?property=<uuid> on the address: a property the person picked in My VoltMira to run the analysis for. Asks for its details as the signed-in person
 * and hands them to `fill(property)`, which the page uses to fill its own fields. Nothing but an opaque id ever travels in the address.
 */
async function prefill(fill) {
  const id = wantedProperty();
  if (!id) return null;
  const s = await getSession();
  if (!s || !s.signedIn) return null;
  const r = await call("GET", `/api/my/properties/${id}`);
  if (!r.ok || !r.body || !r.body.property) return null;
  try { fill(r.body.property); } catch { /* a page that cannot use it ignores it */ }
  return r.body.property;
}

window.VoltMiraSave = Object.freeze({ mount, prefill, text: t });
