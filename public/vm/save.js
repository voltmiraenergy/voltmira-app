/* public/vm/save.js: "Save this analysis", for the two public tools (Discover on the homepage, Verify). A plain ES module with no build step and no
   dependency, so both static pages load it the same way: <script type="module" src="/vm/save.js">. It exposes window.VoltMiraSave.
   What it does and does not do:
   - It shows nothing unless the server says saving works in this environment (GET /api/my/session: available and canSave) AND the result carries a
     signature (the engine's answer has `attest`). A page where saving cannot work never offers it.
   - The analysis stays in this page's memory until the person presses Save. Nothing is written to localStorage, sessionStorage, IndexedDB or a URL.
   - Not signed in: an e-mail address, a code, and the analysis is saved by the same page that is showing it, right after the code is accepted. If the
     person opens the e-mailed link in this browser instead, the page notices the new session and saves. No account is needed to get a result.
   - What is sent is the engine's own result and its signature, which the server checks; it cannot be edited on the way. The browser never gets a token
     (the session cookie is HttpOnly) and never talks to the database.
   Everything from the server goes in with textContent. */
const STR = {
  ro: {
    title: "Salvează această analiză", lead: "Păstrează rezultatele și revino la ele oricând din contul tău VoltMira.",
    saves_h: "Ce se salvează", saves_1: "Datele pe care le-ai confirmat și rezultatul, așa cum le-a calculat VoltMira, cu ipotezele și sursele lui.",
    saves_2: "Fragmente scurte din ofertă, lângă fiecare valoare (nu fișierul).", saves_3: "Fișierul original nu se salvează.", saves_4: "Poți șterge analiza oricând din cont.",
    privacy: "Politica de confidențialitate", btn_save: "Salvează analiza", btn_save_as: "Salvează în contul {email}",
    property_l: "Leag-o de o proprietate (opțional)", property_none: "Fără proprietate", email_l: "Adresa ta de e-mail", send: "Trimite codul",
    how: "Îți trimitem un cod pe e-mail. Nu ai nevoie de parolă.", code_l: "Codul din e-mail", verify_save: "Intră în cont și salvează",
    sent: "Am trimis un cod la {email}. Dacă deschizi linkul din e-mail pe acest dispozitiv, salvăm automat.", working: "Se lucrează",
    saved: "Analiza este salvată în contul tău.", saved_again: "Această analiză era deja salvată.", open: "Deschide în My VoltMira",
    e_email: "Introdu o adresă de e-mail validă.", e_code_format: "Codul are cel puțin 6 cifre. Verifică e-mailul.", e_code: "Codul nu este valid sau a expirat. Cere un cod nou.",
    e_send: "Nu am putut trimite e-mailul. Încearcă din nou peste câteva minute.", e_rate: "Prea multe încercări. Așteaptă puțin și încearcă din nou.", e_network: "Nu s-a putut contacta serverul. Verifică conexiunea.",
    e_expired: "Rezultatul este prea vechi ca să fie salvat. Rulează din nou analiza.", e_bad: "Nu am putut verifica acest rezultat. Rulează din nou analiza.", e_limit: "Ai atins limita de analize salvate.",
    e_unavailable: "Salvarea nu este disponibilă momentan.", e_generic: "Ceva nu a mers. Încearcă din nou.", e_rate_email: "Am trimis deja un cod acum câteva momente. Așteaptă un minut.",
    using_property: "Folosim proprietatea ta salvată: {name}.",
  },
  en: {
    title: "Save this analysis", lead: "Keep the results and come back to them any time from your VoltMira account.",
    saves_h: "What is saved", saves_1: "The data you confirmed and the result, as VoltMira calculated it, with its assumptions and sources.",
    saves_2: "Short excerpts of the proposal next to each value (not the file).", saves_3: "The original file is not saved.", saves_4: "You can delete the analysis at any time from your account.",
    privacy: "Privacy policy", btn_save: "Save the analysis", btn_save_as: "Save to the account {email}",
    property_l: "Link it to a property (optional)", property_none: "No property", email_l: "Your email address", send: "Send the code",
    how: "We email you a code. No password needed.", code_l: "Code from the email", verify_save: "Sign in and save",
    sent: "We sent a code to {email}. If you open the link in the email on this device, we save automatically.", working: "Working",
    saved: "The analysis is saved in your account.", saved_again: "This analysis was already saved.", open: "Open in My VoltMira",
    e_email: "Enter a valid email address.", e_code_format: "The code has at least 6 digits. Check your email.", e_code: "This code is not valid or has expired. Request a new one.",
    e_send: "We could not send the email. Try again in a few minutes.", e_rate: "Too many attempts. Wait a moment and try again.", e_network: "Could not reach the server. Check your connection.",
    e_expired: "This result is too old to be saved. Run the analysis again.", e_bad: "We could not verify this result. Run the analysis again.", e_limit: "You have reached the limit of saved analyses.",
    e_unavailable: "Saving is not available right now.", e_generic: "Something went wrong. Please try again.", e_rate_email: "We sent a code a moment ago. Wait a minute.",
    using_property: "Using your saved property: {name}.",
  },
  ru: {
    title: "Сохранить этот анализ", lead: "Сохраните результаты и возвращайтесь к ним в любое время из вашего аккаунта VoltMira.",
    saves_h: "Что сохраняется", saves_1: "Подтверждённые вами данные и результат в том виде, как их рассчитал VoltMira, с допущениями и источниками.",
    saves_2: "Короткие фрагменты предложения рядом с каждым значением (не сам файл).", saves_3: "Исходный файл не сохраняется.", saves_4: "Вы можете удалить анализ в любой момент в аккаунте.",
    privacy: "Политика конфиденциальности", btn_save: "Сохранить анализ", btn_save_as: "Сохранить в аккаунт {email}",
    property_l: "Привязать к объекту (по желанию)", property_none: "Без объекта", email_l: "Ваш адрес электронной почты", send: "Отправить код",
    how: "Мы отправим вам код по почте. Пароль не нужен.", code_l: "Код из письма", verify_save: "Войти и сохранить",
    sent: "Мы отправили код на {email}. Если откроете ссылку из письма на этом устройстве, мы сохраним автоматически.", working: "Выполняется",
    saved: "Анализ сохранён в вашем аккаунте.", saved_again: "Этот анализ уже был сохранён.", open: "Открыть в My VoltMira",
    e_email: "Введите корректный адрес электронной почты.", e_code_format: "В коде не менее 6 цифр. Проверьте письмо.", e_code: "Код недействителен или истёк. Запросите новый.",
    e_send: "Не удалось отправить письмо. Повторите через несколько минут.", e_rate: "Слишком много попыток. Подождите и повторите.", e_network: "Не удалось связаться с сервером. Проверьте соединение.",
    e_expired: "Этот результат слишком старый, чтобы его сохранить. Запустите анализ заново.", e_bad: "Не удалось проверить этот результат. Запустите анализ заново.", e_limit: "Достигнут лимит сохранённых анализов.",
    e_unavailable: "Сохранение сейчас недоступно.", e_generic: "Что-то пошло не так. Попробуйте ещё раз.", e_rate_email: "Код уже отправлен совсем недавно. Подождите минуту.",
    using_property: "Используем ваш сохранённый объект: {name}.",
  },
};
const code = (document.documentElement.lang || "ro").slice(0, 2);
const L = STR[code] || STR.en;   // Ukrainian visitors get English: the workspace is not offered in Ukrainian
const t = (k, p) => String(L[k] || k).replace(/\{(\w+)\}/g, (_, n) => (p && p[n] != null ? p[n] : ""));
const PRIVACY = "/privacy";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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
  link.href = "/vm/save.css?v=1";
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

  function emailView() {
    body.textContent = "";
    const first = el("button", "vms-btn vms-amber", body, t("btn_save"));
    first.type = "button";
    first.addEventListener("click", () => {
      body.textContent = "";
      const form = el("form", "vms-form", body);
      form.noValidate = true;
      const lab = el("label", "vms-field", form);
      el("span", "", lab, t("email_l"));
      const email = el("input", "vms-inp", lab);
      email.type = "email"; email.name = "email"; email.autocomplete = "email"; email.inputMode = "email"; email.spellcheck = false;
      const go = el("button", "vms-btn vms-amber", form, t("send")); go.type = "submit";
      el("p", "vms-fine", form, t("how"));
      email.focus();
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        clearMsg();
        const addr = email.value.trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) { fail(t("e_email")); email.focus(); return; }
        go.disabled = true; go.textContent = t("working");
        const r = await call("POST", "/api/my/auth/start", { email: addr });
        if (!r.ok) {
          go.disabled = false; go.textContent = t("send");
          const e2 = r.body && r.body.error;
          fail(e2 === "bad_email" ? t("e_email") : e2 === "send_failed" ? t("e_send") : errText(r));
          return;
        }
        codeView(addr);
      });
    });
  }

  function codeView(addr) {
    body.textContent = "";
    el("p", "vms-sent", body, t("sent", { email: addr }));
    const form = el("form", "vms-form", body);
    form.noValidate = true;
    const lab = el("label", "vms-field", form);
    el("span", "", lab, t("code_l"));
    const input = el("input", "vms-inp vms-code", lab);
    input.name = "code"; input.inputMode = "numeric"; input.autocomplete = "one-time-code"; input.maxLength = 14; input.placeholder = "000000";
    const go = el("button", "vms-btn vms-green", form, t("verify_save")); go.type = "submit";
    input.focus();
    let done = false;
    // the e-mailed link opened in THIS browser signs it in: notice, and save
    const timer = setInterval(async () => {
      if (done) return;
      dropSession();
      const cur = await getSession();
      if (cur && cur.signedIn && !done) { done = true; clearInterval(timer); signedInThenSave(); }
    }, 4000);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearMsg();
      const digits = input.value.replace(/[\s-]/g, "");
      if (!/^\d{6,10}$/.test(digits)) { fail(t("e_code_format")); input.focus(); return; }
      go.disabled = true; go.textContent = t("working");
      const r = await call("POST", "/api/my/auth/verify", { email: addr, code: digits });
      if (r.ok) { done = true; clearInterval(timer); dropSession(); signedInThenSave(); return; }
      go.disabled = false; go.textContent = t("verify_save");
      const e2 = r.body && r.body.error;
      fail(e2 === "invalid_code" ? t("e_code") : e2 === "bad_code" ? t("e_code_format") : errText(r));
    });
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
