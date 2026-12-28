# Consumer database: My VoltMira

Status on 2026-11-06: **written and tested against a real Postgres in WebAssembly (PGlite), never run on Supabase.** No staging
project exists yet, so nothing here has touched any hosted database. Until it is run and verified on a staging project, no
database-backed acceptance criterion of My VoltMira can be called passed.

## The rule

Run `001_my_voltmira.sql` **only in the consumer staging project** (`docs/ENVIRONMENTS.md`). Never in the live installer project
(reference `grtx...`). The migration creates four tables and two functions of its own, drops and alters nothing else, deletes nothing,
and is safe to run twice. It needs Postgres 15 or later (Supabase's default).

The application enforces the same rule from its side: `lib/consumerDb.js` refuses any project that is, or may be, the live one, and
My VoltMira is switched off (sign-in and saving answer "unavailable", the homepage hides its section) until a valid staging project is
configured.

## What it creates

| Object | Purpose |
|---|---|
| `consumer_profiles` | one row per person: their language. The e-mail address stays in Supabase Auth. |
| `properties` | what a person owns and wants analysed. At most 25 per person (trigger). |
| `analyses` | a saved, confirmed analysis. The snapshot is immutable: only the title and the property link can change. At most 300 per person. |
| `reports` | metadata of a professional report. Read-only for the person; nothing can create one yet (no payment exists). |
| `delete_my_data()` | the caller's properties and analyses (security invoker; the account stays). |
| `delete_my_account()` | the caller's sign-in (security definer, owner `postgres`); every row goes with it by `on delete cascade`. |

`002_my_home.sql` (2026-12-20) adds the home after the check, four tables with the same rules (owner-only row level security, column-level
update grants, composite keys to the owner's own property or analysis, row caps, `on delete cascade`, so `delete_my_data()` and
`delete_my_account()` carry them with no change):

| Object | Purpose |
|---|---|
| `home_bills` | one electricity bill per property and month: kWh, amount, currency (MDL, RON, EUR). At most 1,200 per person. |
| `home_readings` | one production reading per property and month, in kWh. At most 1,200 per person. |
| `home_items` | the home energy file: type, maker, model, serial, quantity, install, warranty and service dates, installer and contact, a note. No documents. At most 300 per person. |
| `question_states` | where each installer question of a saved check stands (asked, answered, settled) with the person's note of the answer. At most 3,000 per person. |

Authorization is the database's, not the app's: every row has `owner_id = auth.uid()`; the `anon` role has no privileges; the
`authenticated` role has column-level grants (it cannot change `owner_id`, nor an analysis's results); the property and the older
version an analysis points at must belong to the same person (composite keys include the owner). The application talks to the database
**as the signed-in person** with that person's own token. It never holds a service-role key.

## Environment variables

| Variable | Needed | Note |
|---|---|---|
| `CONSUMER_SUPABASE_URL` | yes | the staging project's URL |
| `CONSUMER_SUPABASE_ANON_KEY` | yes | the staging project's anon (public) key |
| `ANALYSIS_SIGNING_SECRET` | yes | random 32-byte hex. Signs engine results so a browser cannot save an invented one. Rotating it only stops saves of results shown before the change |
| `PRODUCTION_SUPABASE_REF` | recommended | the live project's reference, so the guard can refuse it by name |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | before launch | without them the sign-in limiter counts per server instance only, which is weak |
| service-role key | **no** | My VoltMira does not use it. Do not add it to the app's environment for this feature |
| `MY_TEST_INBOX_URL` | **local only** | `http://127.0.0.1:54399/inbox`, the page of the local sign-in look-alike (`scripts/my-fake-supabase.mjs`) that lists the codes it "e-mailed". The sign-in page then shows a "Local test mode" notice. Ignored unless the consumer database is that look-alike, so it does nothing against a staging or production project. Never set it on a deployment |
| `MY_GOOGLE` | optional | `on` shows "Continue with Google" on the sign-in page. Switch it on only after step 8 below is done on the same project, or the button ends on a Supabase error |
| `MY_CAPTCHA` | before launch | `on` puts Cloudflare Turnstile on the sign-in card (the site key is `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, the installers' one). Switch it on only after step 6 below, or every sign-in fails |
| `MY_EMAIL_CODE` | no | `on` brings back the e-mailed sign-in codes of the first version (`/api/my/auth/start` and `/verify`). Off since 2026-12-24: sign-in is the e-mail and a password, and the sign-in page has no code step |

Set these **before the deployment is built**: the static homepage decides at build time whether to show My VoltMira (on Vercel the
variables are the same at build and run time; change them, then redeploy).

## Supabase Auth settings (yours to do, on the staging project)

Since 2026-12-24 My VoltMira signs in with an e-mail address and a password, like the installers' sign-in. A new account confirms its
address once, by a link in an e-mail; after that it is the address and the password. No phone number. Dashboard names vary a little
between versions.

1. **Providers.** Keep Email on, with **"Confirm email" on** (the user's choice: one link, once, so a mistyped address is caught and nobody
   can open an account on someone else's address; with it on, Supabase answers a sign-up for a taken address exactly like a new one and
   sends nothing, so the page reveals no accounts). Set **"Minimum password length" to 8**, the rule the page states. Google is the only
   other provider allowed, and only together with `MY_GOOGLE=on` (step 8). Turn every other provider off (no other OAuth, no phone).
   Turn anonymous sign-ins off. Leave "Allow new users to sign up" on.
2. **E-mail templates.** Two templates matter. The application sends `emailRedirectTo` / `redirectTo` as
   `<origin>/my/auth/confirm?next=<path>`, and the confirm page posts the token only when the person presses its button (mail scanners
   open links), so each link is `{{ .RedirectTo }}` followed by the token and its type:

   "Confirm signup":
   ```html
   <h2>Confirm your My VoltMira account</h2>
   <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup">Open my account</a></p>
   <p>If you did not create an account, ignore this message.</p>
   ```

   "Reset password":
   ```html
   <h2>Choose a new My VoltMira password</h2>
   <p><a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Choose a new password</a></p>
   <p>If you did not ask for this, ignore this message: your password stays as it is.</p>
   ```

   A recovery link always lands on `/my/password`, whatever `next` says. The "Magic Link" template matters only with `MY_EMAIL_CODE=on`;
   it then shows the code `{{ .Token }}` and the link with `type=email`. A shorter expiry (10 to 15 minutes) is better than the default
   hour.
3. **URL configuration.** Add the exact confirm address of each origin to the redirect allow-list, for example
   `https://voltmira.com/my/auth/confirm` and the staging or preview origin's. The link carries `?next=`, so **check on staging that
   the e-mailed link lands on `/my/auth/confirm?next=...`, not on the Site URL**; if Supabase falls back to the Site URL, widen the
   entry the way its documentation describes for query strings. The application also validates `next` against a strict allow-list of
   its own paths, so an open redirect through it is not possible whatever the project allows.
4. **Sending e-mail.** Supabase's built-in sender is for trying things out and is limited to a few messages an hour. Configure custom
   SMTP before any real person signs in. **Whichever service you pick must also be named in the privacy page's provider table**
   (`app/(legal)/privacy/page.jsx`): it sees every sign-in address and message.
5. **Rate limits.** Keep Supabase's own e-mail, sign-in and verification limits on. The application adds its own, per IP and per
   address in each 10 minutes: sign-in 10 and 6, sign-up 6 and 3, "forgot password" and "send the link again" 6 and 3, a new password
   10 per person; counted in memory or Upstash and never in the live database.
6. **CAPTCHA.** The sign-in card sends a Cloudflare Turnstile token with every sign-in, sign-up, resend and "forgot password" once
   `MY_CAPTCHA=on`. Supabase checks it: in Authentication, Attack Protection, turn on CAPTCHA protection with Turnstile and paste the
   **secret** of the same widget whose site key is `NEXT_PUBLIC_TURNSTILE_SITE_KEY` (the installers' project uses the same widget). Then
   set `MY_CAPTCHA=on` and redeploy. In that order: with the protection on and the switch off, every sign-in fails. Until then, anyone
   holding the public anon key can call Supabase's sign-up endpoint directly; such an account can only ever read and write its own rows
   (and the row caps apply), and Supabase's Auth rate limits are the control.
7. **Sessions.** The cookie lasts 30 days and is renewed while the workspace is in use. Supabase's access token lifetime (default one
   hour) and refresh-token rotation can stay at their defaults.
8. **Google (optional).** In Google Cloud, create an OAuth client of type Web application whose authorized redirect URI is
   `https://<project-ref>.supabase.co/auth/v1/callback`. In Supabase, Authentication, Providers, Google: turn it on and paste the
   client ID and secret. In URL configuration add `<origin>/api/my/auth/callback**` for each origin: the application sends
   `redirectTo` as `<origin>/api/my/auth/callback?next=<path>`, and the `**` lets the query string through. Then set `MY_GOOGLE=on`
   and redeploy. The flow is PKCE: the verifier sits in the HttpOnly cookie `vm-my-auth-code-verifier` for at most 10 minutes, so a
   code carried to another browser cannot finish, and a code works once. Google passes the account's name and picture to Supabase
   Auth with the address; My VoltMira reads only the address. Supabase links a Google sign-in to an existing e-mail account with the
   same verified address. **Tested only against the local look-alike's simulated Google** (`lib/my/google.test.js`, e2e journey 1):
   do one real round trip on staging, including the same-address link and the Cancel button, before switching it on live.

## Run the migration

1. Open the **staging** project's SQL editor.
2. Paste the whole of `001_my_voltmira.sql` and run it. It is one transaction: it completes or leaves nothing behind.
3. Run it a second time: it must complete without error (it is idempotent).
4. Then paste the whole of `002_my_home.sql` and run it, also twice. It touches only its own four tables, their policies and triggers.
   Until it has run, the property page says the home sections wait for the database update, and everything else works as before.

## Verify on staging (not done yet)

The PGlite suite (`lib/my/rls.test.js`, 22 checks) is strong evidence, because it is a real Postgres with the same policies, but
Supabase adds its own roles, PostgREST, JWT handling and Auth. Repeat the essentials there. Create two people, A and B, by signing in
twice through the app (two addresses you control), then:

**1. Structure, in the SQL editor** (each query's expected result is in the comment):

```sql
-- RLS on for all four: expect four rows, rls_on = true
select c.relname, c.relrowsecurity as rls_on
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('consumer_profiles','properties','analyses','reports')
order by 1;

-- policies: expect profiles x4, properties x4, analyses x4, reports x1 (select only), all "to authenticated"
select tablename, policyname, cmd, roles from pg_policies
where schemaname = 'public' and tablename in ('consumer_profiles','properties','analyses','reports')
order by 1, 2;

-- anon and public hold nothing on these tables: expect ZERO rows
select grantee, table_name, privilege_type from information_schema.role_table_grants
where table_schema = 'public' and table_name in ('consumer_profiles','properties','analyses','reports') and grantee in ('anon','public');

-- the account-deletion function: expect prosecdef = true, owner postgres, and no EXECUTE for anon or public in the ACL
select proname, prosecdef, proowner::regrole as owner, proacl from pg_proc
where pronamespace = 'public'::regnamespace and proname in ('delete_my_account','delete_my_data');
```

**2. Isolation over the real API** (use each person's access token; the browser never holds one in this app, so take them from a test
script or the Auth API, never from a shared document):

- B reads `properties` and `analyses` (`GET /rest/v1/...`): expect `[]`; with `?id=eq.<A's id>`: still `[]`.
- B sends `PATCH` and `DELETE` for A's row ids: expect no row changed (empty result with `Prefer: return=representation`).
- B inserts a property with `owner_id` set to A's id: expect a refusal.
- A sends `PATCH` of `owner_id` on a property, or of `results` on an analysis: expect `permission denied for table`/column.
- The anon key with no person's token reads any of the four tables: expect a permission error.
- A calls `rpc/delete_my_data`: A's rows are gone, B's are untouched. A calls `rpc/delete_my_account`: A disappears from
  Authentication, B does not.
- Insert 26 properties as one person: the 26th is refused (`limit_reached`).

**3. The whole product.** Run the walkthrough in `docs/features/my-voltmira.md` against the staging project with real e-mail delivery,
including: the code works, the link works from a phone, a link opened a second time is refused, a stale code is refused, and a link
from an e-mail scanner (which opens the link before the person does) does not consume the code (the confirm page asks for one click).

Record the date, the project reference (not a key) and the result of each item in `docs/features/my-voltmira.md` when done.

## Reaching production

Not before the staging checks pass and the privacy page lists the real mail provider. A production consumer project is a separate third
project: never the installer project, even for My VoltMira. The migration is run there by hand after review, not as part of a deploy.
