// scripts/dev-my.mjs: `npm run dev:my`, the app on your machine WITH My VoltMira sign-in working, in one command (2026-12-21, the user:
// "add back the My Voltmira please and the user login for it").
//
// It starts the local stand-in for the homeowners' Supabase project (scripts/my-fake-supabase.mjs, lib/my/testing/fakeSupabase.js: a real
// Postgres in memory with the real migration and row security) and then `npm run dev` pointed at it. A plain `npm run dev` has no homeowners'
// project configured, so /my/login there says accounts are not open.
//
// NOTHING IS E-MAILED. The sign-in codes appear on the test inbox page (http://127.0.0.1:54399/inbox, linked from the sign-in page) and in
// this terminal. Nothing is stored: stop it and the accounts are gone. It never touches the installers' database or any hosted project.
//
// `npm run dev:all` (--all, 2026-12-23, the user: "turn everything on ... without the cned map"): the same, with every switch on except the
// ones in lib/devAll.js that stay off. Studio itself still uses the installers' database from .env.local, which is the live one.
import { spawn } from "node:child_process";
import { startFakeSupabase } from "../lib/my/testing/fakeSupabase.js";
import { devAllEnv, DEV_ALL_ON, DEV_ALL_OFF } from "../lib/devAll.js";

const ALL = process.argv.includes("--all");

const port = Number(process.env.MY_FAKE_PORT || 54399);
const fake = await startFakeSupabase({ port, anonKey: "anon-test-key" });
console.log(`\nMy VoltMira, local test mode: accounts live in memory on ${fake.url} (gone when you stop this).`);
console.log(`No real e-mail is sent. The account e-mails (confirming a new account, a new password): ${fake.url}/inbox (and below).\n`);

let seen = 0;
const mail = setInterval(() => {
  for (; seen < fake.outbox.length; seen++) {
    const m = fake.outbox[seen];
    // the link the project's e-mail template builds, as scripts/my-fake-supabase.mjs prints it (the browser journeys read both)
    // the kind of e-mail (since 2026-12-24: "signup" confirms a new account, "recovery" leads to a new password, "otp" is a sign-in code)
    // and the type its link carries, as the project's e-mail templates write it (supabase/consumer/README.md)
    const type = m.type || "email";
    let link = `/my/auth/confirm?next=%2Fmy&token_hash=${m.tokenHash}&type=${type}`;
    try { const u = new URL(m.redirectTo); link = `${u.pathname}${u.search}&token_hash=${m.tokenHash}&type=${type}`; } catch { /* the default above */ }
    console.log(`[mail] to ${m.email}   kind ${m.kind || "otp"}   code ${m.code}   link ${link}`);
  }
}, 400);

const base = {
  ...process.env,
  CONSUMER_SUPABASE_URL: fake.url,
  CONSUMER_SUPABASE_ANON_KEY: "anon-test-key",
  MY_TEST_INBOX_URL: `${fake.url}/inbox`,
};
const env = ALL ? devAllEnv(base) : base;
if (ALL) {
  const list = (o) => Object.entries(o).map(([k, v]) => (v === "on" || v === "off" ? k : `${k}=${v}`)).join(", ");
  console.log(`Everything on (npm run dev:all): ${list(DEV_ALL_ON)}.`);
  console.log(`Kept off: ${list(DEV_ALL_OFF)}.`);
  console.log("Careful: Studio here uses the installers' database from .env.local, the LIVE one. A lead sent through the website form,");
  console.log("stock taken at an installation, anything you save in Studio is real. Studio's AI tools call Anthropic with the key in");
  console.log(".env.local when you use them. My VoltMira accounts stay in memory, as with dev:my.\n");
}
// one command string through the shell (npm is npm.cmd on Windows), with no separate arguments to join
const app = spawn("npm run dev", { env, stdio: "inherit", shell: true });

async function stop(code = 0) {
  clearInterval(mail);
  try { app.kill(); } catch { /* already gone */ }
  await fake.close().catch(() => {});
  process.exit(code);
}
app.on("exit", (code) => stop(code ?? 0));
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
