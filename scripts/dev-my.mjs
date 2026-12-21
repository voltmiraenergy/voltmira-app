// scripts/dev-my.mjs: `npm run dev:my`, the app on your machine WITH My VoltMira sign-in working, in one command (2026-12-21, the user:
// "add back the My Voltmira please and the user login for it").
//
// It starts the local stand-in for the homeowners' Supabase project (scripts/my-fake-supabase.mjs, lib/my/testing/fakeSupabase.js: a real
// Postgres in memory with the real migration and row security) and then `npm run dev` pointed at it. A plain `npm run dev` has no homeowners'
// project configured, so /my/login there says accounts are not open.
//
// NOTHING IS E-MAILED. The sign-in codes appear on the test inbox page (http://127.0.0.1:54399/inbox, linked from the sign-in page) and in
// this terminal. Nothing is stored: stop it and the accounts are gone. It never touches the installers' database or any hosted project.
import { spawn } from "node:child_process";
import { startFakeSupabase } from "../lib/my/testing/fakeSupabase.js";

const port = Number(process.env.MY_FAKE_PORT || 54399);
const fake = await startFakeSupabase({ port, anonKey: "anon-test-key" });
console.log(`\nMy VoltMira, local test mode: accounts live in memory on ${fake.url} (gone when you stop this).`);
console.log(`No real e-mail is sent. Sign-in codes: ${fake.url}/inbox (and below).\n`);

let seen = 0;
const mail = setInterval(() => {
  for (; seen < fake.outbox.length; seen++) {
    const m = fake.outbox[seen];
    console.log(`[mail] to ${m.email}   code ${m.code}`);
  }
}, 400);

const env = {
  ...process.env,
  CONSUMER_SUPABASE_URL: fake.url,
  CONSUMER_SUPABASE_ANON_KEY: "anon-test-key",
  MY_TEST_INBOX_URL: `${fake.url}/inbox`,
};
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
