import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { startCode, readStartCode, parseAlertUpdate, leadAlertText, alertBotToken, ALERT_LINK_TTL_MS } from "./leadAlertTg.js";
import { leadEmailOn, sendLeadAlert, leadAlertEmail, viaLabelOf, alertChats } from "./leadAlert.js";
import { ot } from "./opsText.js";
import { t } from "./i18n.js";

const SECRET = "test-server-secret";
const ID = "3f2a9c1e-7b4d-4e8a-9c2b-1d5e6f7a8b9c";
const NOW = Date.UTC(2026, 11, 23, 10, 0, 0);

// ---------- the Telegram start code ----------

test("a start code fits Telegram's start parameter and reads back to the same profile", () => {
  const code = startCode(ID, NOW, SECRET);
  assert.match(code, /^[A-Za-z0-9_-]{1,64}$/);
  assert.equal(code.length, 55);
  assert.deepEqual(readStartCode(code, NOW, SECRET), { profileId: ID });
  // an id in capitals is the same person
  assert.deepEqual(readStartCode(startCode(ID.toUpperCase(), NOW, SECRET), NOW, SECRET), { profileId: ID });
});

test("a start code lasts an hour, then says it expired", () => {
  const code = startCode(ID, NOW, SECRET);
  assert.deepEqual(readStartCode(code, NOW + ALERT_LINK_TTL_MS - 1000, SECRET), { profileId: ID });
  assert.deepEqual(readStartCode(code, NOW + ALERT_LINK_TTL_MS + 1000, SECRET), { expired: true });
});

test("a forged, altered or malformed start code is refused", () => {
  const code = startCode(ID, NOW, SECRET);
  const flip = (s, i) => s.slice(0, i) + (s[i] === "a" ? "b" : "a") + s.slice(i + 1);
  assert.equal(readStartCode(flip(code, 3), NOW, SECRET), null, "another profile id");
  assert.equal(readStartCode(flip(code, 34), NOW, SECRET), null, "a longer expiry");
  assert.equal(readStartCode(flip(code, 50), NOW, SECRET), null, "a changed signature");
  assert.equal(readStartCode(code, NOW, "another-secret"), null, "signed by another server");
  assert.equal(readStartCode(code, NOW, ""), null, "no server secret");
  for (const bad of ["", null, undefined, "abc", code + "x", code.slice(0, -1), "/start " + code]) {
    assert.equal(readStartCode(bad, NOW, SECRET), null, String(bad));
  }
  assert.equal(startCode(ID, NOW, ""), null, "no code without a server secret");
  assert.equal(startCode("not-a-uuid", NOW, SECRET), null);
  assert.equal(startCode("", NOW, SECRET), null);
});

test("the alerts bot token is taken only when it looks like a real one", () => {
  assert.equal(alertBotToken({}), "");
  assert.equal(alertBotToken({ TELEGRAM_ALERT_BOT_TOKEN: "nope" }), "");
  const tok = "123456789:" + "A".repeat(35);
  assert.equal(alertBotToken({ TELEGRAM_ALERT_BOT_TOKEN: `  ${tok} ` }), tok);
});

// ---------- what the webhook reads from an update ----------

const msg = (text, extra = {}) => ({
  update_id: 1,
  message: { chat: { id: 4242, type: "private" }, from: { id: 7, is_bot: false, language_code: "ro", username: "ion_s" }, text, ...extra },
});

test("an update with /start and a code is a connection; without a code it is still a start", () => {
  assert.deepEqual(parseAlertUpdate(msg("/start abcDEF_12-3")), { kind: "start", chatId: "4242", code: "abcDEF_12-3", username: "ion_s", lang: "ro" });
  assert.deepEqual(parseAlertUpdate(msg("/start")), { kind: "start", chatId: "4242", code: "", username: "ion_s", lang: "ro" });
  assert.equal(parseAlertUpdate(msg("/start@VoltMiraAlertsBot XYZ")).code, "XYZ");
  assert.equal(parseAlertUpdate(msg("  /start   XYZ  ")).code, "XYZ");
});

test("other messages are answered in the person's language; groups, bots and empty updates are ignored", () => {
  assert.deepEqual(parseAlertUpdate(msg("salut")), { kind: "other", chatId: "4242", lang: "ro" });
  const ru = msg("привет"); ru.message.from.language_code = "ru-RU";
  assert.equal(parseAlertUpdate(ru).lang, "ru");
  const de = msg("hallo"); de.message.from.language_code = "de";
  assert.equal(parseAlertUpdate(de).lang, "en");
  const group = msg("/start X"); group.message.chat.type = "group";
  assert.equal(parseAlertUpdate(group), null);
  const bot = msg("/start X"); bot.message.from.is_bot = true;
  assert.equal(parseAlertUpdate(bot), null);
  assert.equal(parseAlertUpdate({ update_id: 2 }), null);
  assert.equal(parseAlertUpdate(null), null);
  // a photo with no text is just another message
  assert.equal(parseAlertUpdate(msg(undefined, { photo: [{}] })).kind, "other");
});

test("blocking the bot in a private chat is read as a disconnection; other member changes are ignored", () => {
  const cm = (status, type = "private") => ({ update_id: 3, my_chat_member: { chat: { id: 99, type }, new_chat_member: { status } } });
  assert.deepEqual(parseAlertUpdate(cm("kicked")), { kind: "blocked", chatId: "99" });
  assert.equal(parseAlertUpdate(cm("member")), null);
  assert.equal(parseAlertUpdate(cm("kicked", "group")), null);
});

// ---------- the message and the email ----------

const LEAD = { name: "Maria Rusu", phone: "+373 69 123 456", email: "maria@example.md", address: "Ialoveni, str. Livezilor 4", bill: "1 400 MDL", message: "Vreau panouri\npe garaj" };

test("the Telegram message has one fact a line, no empty facts, and the link last", () => {
  const text = leadAlertText({ lang: "ro", lead: LEAD, viaLabel: viaLabelOf("website", "ro"), extra: [["Estimarea arătată", "6 kW"], ["Gol", ""]], url: "https://app.example/leads" });
  const lines = text.split("\n");
  assert.equal(lines[0], ot("tgm_new", "ro", { name: "Maria Rusu" }));
  assert.equal(lines[1], `${ot("ml_phone", "ro")}: +373 69 123 456`);
  assert.ok(lines.includes(`${ot("ml_addr", "ro")}: Ialoveni, str. Livezilor 4`));
  assert.ok(lines.includes("Estimarea arătată: 6 kW"));
  assert.ok(!text.includes("Gol"), "a fact without a value is left out");
  assert.ok(lines.includes(`${ot("ml_via", "ro")}: ${ot("via_website", "ro")}`));
  // the visitor's message stays on one line, so it cannot pass for facts of its own
  assert.ok(lines.includes(`${ot("ml_msg", "ro")}: Vreau panouri pe garaj`));
  assert.equal(lines.at(-2), "");
  assert.equal(lines.at(-1), ot("tgm_open", "ro", { url: "https://app.example/leads" }));
  assert.ok(!/undefined|null/.test(text));
});

test("a lead with only a phone still gives a full message", () => {
  const text = leadAlertText({ lang: "en", lead: { phone: "069000000" }, url: "https://x/leads" });
  assert.equal(text, [ot("tgm_new", "en", { name: ot("ml_none", "en") }), `${ot("ml_phone", "en")}: 069000000`, "", ot("tgm_open", "en", { url: "https://x/leads" })].join("\n"));
});

test("the owner's email carries the facts, escapes what the visitor typed, and replies to a real address only", () => {
  const m = leadAlertEmail({ lang: "ro", lead: { ...LEAD, name: "<b>Maria</b>" }, viaLabel: viaLabelOf("estimate", "ro"), appUrl: "https://app.example" });
  assert.equal(m.subject, ot("ml_subject", "ro", { client: "<b>Maria</b>" }));
  assert.ok(m.html.includes("+373 69 123 456"));
  assert.ok(m.html.includes(ot("via_estimate", "ro")));
  assert.ok(m.html.includes("https://app.example/leads"));
  assert.ok(!m.html.includes("<b>Maria</b>") && m.html.includes("&lt;b&gt;Maria&lt;/b&gt;"));
  assert.equal(m.replyTo, "maria@example.md");
  assert.equal(leadAlertEmail({ lang: "en", lead: { email: "Bad <x@y.zz>" } }).replyTo, undefined);
  assert.equal(leadAlertEmail({ lang: "en", lead: {} }).replyTo, undefined);
  // a page with its own words keeps them
  const own = leadAlertEmail({ lang: "en", lead: LEAD, words: { subject: "S", kicker: "K", heading: "H", lead: "L" } });
  assert.equal(own.subject, "S");
  assert.ok(own.html.includes(">H<") || own.html.includes("H</"));
});

test("every channel a lead can come through has its words, and an unknown one has none", () => {
  for (const v of ["website", "website_chat", "telegram", "estimate", "referral", "facebook", "instagram"]) {
    for (const lang of ["en", "ro", "ru"]) assert.ok(viaLabelOf(v, lang), `${v} ${lang}`);
  }
  assert.equal(viaLabelOf("pigeon", "en"), "");
  assert.equal(viaLabelOf("", "en"), "");
  assert.equal(viaLabelOf(undefined, "en"), "");
});

test("the activity line exists for every channel leadCapture logs", () => {
  const src = readFileSync(new URL("./leadCapture.js", import.meta.url), "utf8");
  const keys = [...src.matchAll(/key: "(act_lead_[a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length >= 6);
  for (const k of keys) for (const lang of ["en", "ro", "ru"]) {
    const s = t(k, lang, { b: "X" });
    assert.ok(s && s !== k && s.includes("X"), `${k} ${lang}`);
  }
});

// ---------- the email switch ----------

test("the new-lead email follows its own switch, or the call-request switch before the migration", () => {
  assert.equal(leadEmailOn(null), false);
  assert.equal(leadEmailOn({}), true);
  assert.equal(leadEmailOn({ notify_leads: false, notify_calls: true }), false);
  assert.equal(leadEmailOn({ notify_leads: true, notify_calls: false }), true);
  assert.equal(leadEmailOn({ notify_calls: false }), false);
  assert.equal(leadEmailOn({ notify_calls: null }), true);
});

// ---------- the whole alert, with a fake database ----------

/** A small stand-in for the Supabase client: the queries sendLeadAlert makes, answered from `d`. */
function fakeDb(d) {
  const log = { deletes: [], tables: [] };
  const answer = (q) => {
    const f = Object.fromEntries(q.filters.map(([, k, v]) => [k, v]));
    if (q.table === "companies") {
      if (d.companyErr) { const e = d.companyErr(q.cols); if (e) return { data: null, error: { message: e } }; }
      return { data: d.company || null, error: null };
    }
    if (q.table === "profiles" && f.role === "owner") return { data: d.owner || null, error: null };
    if (q.table === "profiles") return { data: (d.members || []).filter((m) => (f.id || []).includes(m.id)), error: null };
    if (q.table === "lead_alert_chats" && q.op === "delete") { log.deletes.push(f); return { error: null }; }
    if (q.table === "lead_alert_chats") return d.chatsErr ? { data: null, error: { message: d.chatsErr } } : { data: d.chats || [], error: null };
    return { data: null, error: { message: "unexpected table " + q.table } };
  };
  const db = {
    from(table) {
      if (d.throws) throw new Error("db down");
      log.tables.push(table);
      const q = { table, op: "select", cols: "", filters: [] };
      const b = {
        select(c) { q.cols = c; return b; },
        eq(k, v) { q.filters.push(["eq", k, v]); return b; },
        in(k, v) { q.filters.push(["in", k, v]); return b; },
        not(k, op, v) { q.filters.push(["not", k + ":" + op, v]); return b; },
        limit() { return b; },
        delete() { q.op = "delete"; return b; },
        maybeSingle() { return Promise.resolve(answer(q)); },
        then(ok, bad) { return Promise.resolve(answer(q)).then(ok, bad); },
      };
      return b;
    },
  };
  return { db, log };
}

const CO = { id: "c1", name: "Soare SRL", short_name: "Soare", lang: "ro", notify_leads: true, notify_calls: true };
const TOKEN = "123456789:" + "B".repeat(35);

function ioFor(over = {}) {
  const sent = { mails: [], tg: [] };
  const io = {
    emailConfigured: () => true,
    sendEmail: async (m) => { sent.mails.push(m); return { sent: true }; },
    tgToken: TOKEN,
    tgSend: async (chatId, text) => { sent.tg.push({ chatId, text }); },
    appUrl: "https://app.example",
    ...over,
  };
  return { io, sent };
}

const quiet = async (fn) => {
  const was = console.error;
  console.error = () => {};
  try { return await fn(); } finally { console.error = was; }
};

test("a new lead emails the owner and messages every connected team member still in the workspace", async () => {
  const { db } = fakeDb({
    company: CO, owner: { email: "owner@soare.md" },
    chats: [{ profile_id: "p1", chat_id: 111 }, { profile_id: "p2", chat_id: "222" }, { profile_id: "left", chat_id: 333 }, { profile_id: "p1", chat_id: 111 }],
    members: [{ id: "p1" }, { id: "p2" }],
  });
  const { io, sent } = ioFor();
  const r = await sendLeadAlert(db, { companyId: "c1", via: "website", lead: LEAD, extra: (lang) => [[lang === "ro" ? "Când" : "When", "luna aceasta"]] }, io);
  assert.deepEqual(r, { email: "sent", telegram: 2 });
  assert.equal(sent.mails.length, 1);
  assert.equal(sent.mails[0].to, "owner@soare.md");
  assert.equal(sent.mails[0].replyTo, "maria@example.md");
  assert.equal(sent.mails[0].subject, ot("ml_subject", "ro", { client: "Maria Rusu" }));
  assert.ok(sent.mails[0].html.includes("luna aceasta"), "the page's own facts, in the workspace's language");
  assert.deepEqual(sent.tg.map((x) => x.chatId).sort(), ["111", "222"], "once per chat, nobody who left");
  assert.ok(sent.tg[0].text.includes("Când: luna aceasta"));
  assert.ok(sent.tg[0].text.endsWith(ot("tgm_open", "ro", { url: "https://app.example/leads" })));
});

test("a person who blocked the bot is disconnected; any other Telegram failure is not", async () => {
  const { db, log } = fakeDb({
    company: CO, owner: { email: "owner@soare.md" },
    chats: [{ profile_id: "p1", chat_id: 111 }, { profile_id: "p2", chat_id: 222 }, { profile_id: "p3", chat_id: 333 }],
    members: [{ id: "p1" }, { id: "p2" }, { id: "p3" }],
  });
  const { io } = ioFor({
    tgSend: async (chatId) => {
      if (chatId === "222") throw new Error("Forbidden: bot was blocked by the user");
      if (chatId === "333") throw new Error("Telegram didn't answer. Try again in a minute.");
    },
  });
  const r = await quiet(() => sendLeadAlert(db, { companyId: "c1", via: "telegram", lead: LEAD }, io));
  assert.equal(r.telegram, 1);
  assert.deepEqual(log.deletes, [{ company_id: "c1", chat_id: "222" }]);
});

test("the email is skipped when switched off, when the page sends its own, or with no email service", async () => {
  const chatsless = { members: [], chats: [] };
  for (const [label, d, a, over] of [
    ["switched off", { company: { ...CO, notify_leads: false }, owner: { email: "o@x.md" }, ...chatsless }, {}, {}],
    ["page sends its own", { company: CO, owner: { email: "o@x.md" }, ...chatsless }, { email: false }, {}],
    ["no email service", { company: CO, owner: { email: "o@x.md" }, ...chatsless }, {}, { emailConfigured: () => false }],
  ]) {
    const { db } = fakeDb(d);
    const { io, sent } = ioFor(over);
    const r = await sendLeadAlert(db, { companyId: "c1", via: "referral", lead: LEAD, ...a }, io);
    assert.equal(r.email, "off", label);
    assert.equal(sent.mails.length, 0, label);
  }
});

test("no owner address, a refused send and a slow service are each reported, never thrown", async () => {
  const base = { company: CO, chats: [], members: [] };
  let { db } = fakeDb({ ...base, owner: null });
  assert.equal((await sendLeadAlert(db, { companyId: "c1", lead: LEAD }, ioFor().io)).email, "no_owner");

  ({ db } = fakeDb({ ...base, owner: { email: "o@x.md" } }));
  assert.equal((await sendLeadAlert(db, { companyId: "c1", lead: LEAD }, ioFor({ sendEmail: async () => ({ sent: false, error: "resend_500" }) }).io)).email, "failed");

  ({ db } = fakeDb({ ...base, owner: { email: "o@x.md" } }));
  assert.equal((await sendLeadAlert(db, { companyId: "c1", lead: LEAD }, ioFor({ sendEmail: async () => { throw new Error("boom"); } }).io)).email, "failed");

  ({ db } = fakeDb({ ...base, owner: { email: "o@x.md" }, chats: [{ profile_id: "p1", chat_id: 1 }], members: [{ id: "p1" }] }));
  const never = () => new Promise(() => {});
  const t0 = Date.now();
  const r = await sendLeadAlert(db, { companyId: "c1", lead: LEAD }, ioFor({ sendEmail: never, tgSend: never, timeoutMs: 50 }).io);
  assert.deepEqual(r, { email: "timeout", telegram: 0 });
  assert.ok(Date.now() - t0 < 2000, "gives up on a slow service");
});

test("before add-lead-alerts.sql runs: the email follows the call-request switch and Telegram is quietly absent", async () => {
  const { db, log } = fakeDb({
    company: { id: "c1", name: "Soare SRL", short_name: "", lang: "en", notify_calls: false },
    companyErr: (cols) => (cols.includes("notify_leads") ? "column companies.notify_leads does not exist" : null),
    owner: { email: "o@x.md" }, chatsErr: 'relation "lead_alert_chats" does not exist',
  });
  const { io, sent } = ioFor();
  const r = await sendLeadAlert(db, { companyId: "c1", via: "estimate", lead: LEAD }, io);
  assert.deepEqual(r, { email: "off", telegram: 0 });
  assert.equal(sent.mails.length + sent.tg.length, 0);
  assert.ok(log.tables.filter((x) => x === "companies").length === 2, "asked again without the new column");
});

test("no workspace, no bot token or a broken database: nothing is sent and nothing throws", async () => {
  let { db } = fakeDb({ company: null });
  assert.deepEqual(await sendLeadAlert(db, { companyId: "nope", lead: LEAD }, ioFor().io), { email: "off", telegram: 0 });

  const run = fakeDb({ company: CO, owner: { email: "o@x.md" }, chats: [{ profile_id: "p1", chat_id: 1 }], members: [{ id: "p1" }] });
  const { io, sent } = ioFor({ tgToken: "" });
  const r = await sendLeadAlert(run.db, { companyId: "c1", lead: LEAD }, io);
  assert.deepEqual(r, { email: "sent", telegram: 0 });
  assert.equal(sent.tg.length, 0);
  assert.ok(!run.log.tables.includes("lead_alert_chats"), "no bot, no chat lookup");

  ({ db } = fakeDb({ throws: true }));
  assert.deepEqual(await quiet(() => sendLeadAlert(db, { companyId: "c1", lead: LEAD }, ioFor().io)), { email: "off", telegram: 0 });
});

test("chats are listed only for people still in the workspace, and none before the migration", async () => {
  const ok = fakeDb({ chats: [{ profile_id: "a", chat_id: 5 }, { profile_id: "b", chat_id: 6 }], members: [{ id: "b" }] });
  assert.deepEqual(await alertChats(ok.db, "c1"), ["6"]);
  const none = fakeDb({ chatsErr: "relation does not exist" });
  assert.deepEqual(await alertChats(none.db, "c1"), []);
});
