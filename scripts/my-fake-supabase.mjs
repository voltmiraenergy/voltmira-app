// scripts/my-fake-supabase.mjs: run My VoltMira on your machine WITHOUT a Supabase project, against a simulation of its two services.
//
//   node scripts/my-fake-supabase.mjs                  starts it on http://127.0.0.1:54399; the sign-in codes it "e-mails" appear on a page,
//                                                      http://127.0.0.1:54399/inbox, and are printed here
//   (or, in one command, both together: npm run dev:my, scripts/dev-my.mjs)
//   then, in another terminal, start the app pointed at it:
//   CONSUMER_SUPABASE_URL=http://127.0.0.1:54399 CONSUMER_SUPABASE_ANON_KEY=anon-test-key MY_TEST_INBOX_URL=http://127.0.0.1:54399/inbox npm run dev
//
// WHAT THIS IS. A development tool. The database behind it is a real Postgres (PGlite, in memory) running the real migration with row level security,
// so the application's queries and the policies are the real ones. NOTHING IS E-MAILED to a real address: the "delivery" is the inbox page above (and
// this terminal), which is why the sign-in page, given MY_TEST_INBOX_URL, shows a "local test mode" notice with a link to it. Nothing is stored anywhere: stop the script
// and everything is gone. WHAT IT IS NOT: Supabase. It proves nothing about Supabase Auth's e-mails, rate limits or templates, or about a real project's
// settings. The environment guard (lib/consumerDb.js) accepts it only because its address is local; it is never started by the application. The
// site links to My VoltMira everywhere (since 2026-12-21); where no such project is configured, its sign-in page and workspace say it is not open.
import { startFakeSupabase } from "../lib/my/testing/fakeSupabase.js";

const port = Number(process.env.PORT || 54399);
const fake = await startFakeSupabase({ port, anonKey: "anon-test-key" });
console.log(`\nSimulated Supabase for My VoltMira, on ${fake.url}`);
console.log("Start the app with:");
console.log(`  CONSUMER_SUPABASE_URL=${fake.url} CONSUMER_SUPABASE_ANON_KEY=anon-test-key MY_TEST_INBOX_URL=${fake.url}/inbox npm run dev`);
console.log(`\nNo real e-mail is sent. Read the sign-in codes in the test inbox: ${fake.url}/inbox`);
console.log("They are also printed below as the app asks for them.\n");

let seen = 0;
setInterval(() => {
  for (; seen < fake.outbox.length; seen++) {
    const m = fake.outbox[seen];
    // the link the project's e-mail template builds: the redirect address the app gave, then the token (docs: supabase/consumer/README.md)
    // the kind of e-mail (since 2026-12-24: "signup" confirms a new account, "recovery" leads to a new password, "otp" is a sign-in code)
    // and the type its link carries, as the project's e-mail templates write it (supabase/consumer/README.md)
    const type = m.type || "email";
    let link = `/my/auth/confirm?next=%2Fmy&token_hash=${m.tokenHash}&type=${type}`;
    try { const u = new URL(m.redirectTo); link = `${u.pathname}${u.search}&token_hash=${m.tokenHash}&type=${type}`; } catch { /* the default above */ }
    console.log(`[mail] to ${m.email}   kind ${m.kind || "otp"}   code ${m.code}   link ${link}`);
  }
}, 400);
process.on("SIGINT", async () => { await fake.close(); process.exit(0); });
