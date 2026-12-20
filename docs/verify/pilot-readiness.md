# Pilot readiness: a free pilot, no payments (A7, 2026-12-15)

This is the plan for putting the offer check in front of real people before anything else is built. Everything stays free: no price is
shown, nothing is invoiced, and whether to charge is a separate decision for the owner after the pilot (audit, section 5, "Payments").

The pilot answers questions the code cannot:

- Do people understand a result in 30 seconds?
- Do they trust it, and what would make them trust it more?
- What do they do next? Do they send the questions to the installer?
- Where do they give up between opening /verify and acting on a result?
- Is anything in a result wrong about their offer?
- In what form do they hold their offers?

It does not claim accuracy, sell anything, offer an engineer's review or store a document.

## Two rounds

| Round | Who | What they use | Needs |
|---|---|---|---|
| 1. Observed sessions | 8 to 10 people holding a real offer, ro and ru, homes first | the new /verify (branch `verify-engine`) with the figures typed in; no account, no PDF | only the session consent (`docs/validation/pilot-session-script.md`), and the new version where the person can reach it (below) |
| 2. The pilot | 10 to 20 more people | automatic reading, the PDF report, saving to My VoltMira, the counts | gates G1, G5 and G6 passed, G3 disclosed, the privacy text reviewed (below) |

Round 1 is research with the free tool. Typed entry does not depend on the reader, and the person keeps their offer; it gives the
first answers about understanding and trust weeks before the gates can pass.

**Where Round 1 runs: in person, on your laptop (decided 2026-12-15).** voltmira.com still serves the older version: checked
2026-12-15, its methodology page says "Four questions", and its /verify has none of the seven areas. The work on `verify-engine` is
local and has never been pushed. The laptop is the only way to reach it that needs no push and no deploy.

Before each meeting, in the `voltmira-app` folder:

1. `npm run build`, then `npm start`. Open http://localhost:3000/verify (Romanian) or http://localhost:3000/ru/verify.
2. Type any invented offer and press the button once: the label should appear in a few seconds. Then reload the page so the
   person starts from an empty form.
3. Stay on /verify and /methodology and the pages linked from them. Never open /demo, /login or Studio: your `.env.local` points
   at the live installer database.
4. The laptop needs the internet: the address goes to OpenStreetMap and the roof to PVGIS while the check runs. When PVGIS is slow,
   a grey note says the sun for the other possible roofs could not be fetched, and the result covers one roof. That is still a
   complete result. If the person is puzzled by the note, log it under `stuck_points`.
5. Let the person use the laptop. Do not open the server to their phone over Wi-Fi: anyone on that network could then reach the
   whole app, /demo included.

**Checked on this build, 2026-12-15:** `npm run build` and `npm start` with your `.env.local` (the Upstash variables blanked for
my run only). Typed entry in Romanian at phone width and in Russian at laptop width. Each gave a result in about 5 seconds, with:

- the four blocks at the top and the seven areas;
- "Report a mistake" going to voltmiraenergy@gmail.com, with no address and no price in the e-mail it prepares;
- no report button and no automatic reading;
- no English words, no key shown in place of words, no sideways scrolling;
- no browser or security-policy error;
- /methodology opening in both languages.

On your laptop the visitor limits count in the Upstash database named in `.env.local` (8 checks a minute and 80 a day from one
machine), which is plenty for sessions.

Later, if you want them:

- **A preview with a Vercel shareable link,** for video calls. This needs the branch pushed (your step), and nothing else from
  part A for typed entry.
- **Publishing the branch to voltmira.com.** A release decision of its own, and yours. With nothing switched on, the reader stays
  off in production, the report stays off without `REPORT_PDF`, and My VoltMira stays off without a consumer project.

Each Round 1 person is also asked, separately and only at the end, whether they will give their offer for the reader's test set.
That is how the 8 offers for G1 can be found. The invitation messages are in `docs/validation/pilot-session-script.md`, "Inviting
people (Round 1)".

Round 2 ends at 20 people or after 8 weeks, whichever comes first.

**What stops it at once:**

- A result says something wrong about a person's offer, and they or you find it. Stop and log it. Handle it as a reported mistake
  (the methodology page, `#corrections`). Fix it and add the regression case before the next session.
- An installer complains about a check of their offer. Stop and take legal advice.

## The gates for Round 2

Status as of 2026-12-15. The gates themselves are in `docs/verify/10-of-10-product-audit.md`, section 5.

| Gate | What has to happen | Who | Status |
|---|---|---|---|
| G1 reader pilot | 8 real anonymised offers (4 PDF, 2 Excel, 2 photo or scan) with truth files; `node scripts/eval-offers.mjs` reports "Gate: PASSED" (`docs/verify/reader-evaluation.md`) | you collect the offers and write the truth files; I mark the reader validated once the report passes | not run: no real offers yet |
| G5 report | The PDF report renders on Vercel, with the Upstash limits on (the staging checklist, part B, step 9) | you deploy a preview; I can read the PDFs | untested on Vercel since the report was rebuilt |
| G6 accounts | A staging consumer Supabase project with isolation and deletion verified there, and real e-mail sign-in (part A, and part B, steps 6 to 8) | you | no staging project |
| G3 money rules | Passes when ANRE's rules are confirmed in writing. Until then it must be disclosed, and it is: money findings stay at "Requires clarification", and the methodology page says why | you, with counsel or ANRE | disclosed |
| Privacy | Counsel reads the privacy page, the pilot consent wording, and the counting paragraph in `docs/verify/funnel-counts.md` if the counts are to run | you, with counsel | not reviewed |

## Staging checklist

Staging is a copy of the consumer side, used before real people touch it. The installer side has no staging. A preview deployment
still talks to the live installer project, so never open /demo, /login or Studio on a preview: /demo creates real workspaces in the
live database.

### Part A: set up (your accounts; never paste a key into a chat or a file in the repository)

1. **Consumer Supabase project for staging.** Follow `docs/ENVIRONMENTS.md`, "Creating the staging project":
   - region EU, Stockholm;
   - name `voltmira-consumer-staging`.

   Pass: the project exists, and it is not the live installer project.
2. **Sign-in settings.** Follow `supabase/consumer/README.md`, "Supabase Auth settings":
   - passwordless e-mail only;
   - the two e-mail templates;
   - the redirect allow-list, including your preview domain;
   - the rate limits.

   Connect a real mail sender (SMTP). Supabase's built-in mailer is for testing only and sends very few messages. The privacy page
   must name that mail provider before production.

   Pass: a code arrives at an address you own.
3. **Tables.** Run `supabase/consumer/001_my_voltmira.sql` in the staging project's SQL editor, then run it a second time.
   Pass: the second run finishes without an error.
4. **Separate Upstash database for staging.** It holds the visitor limits and, later, the counts, so staging traffic never mixes
   with production. Pass: you have its URL and token.
5. **Preview variables in Vercel.** Project, Settings, Environment Variables, scope **Preview** only:

   | Variable | Value |
   |---|---|
   | `CONSUMER_SUPABASE_URL`, `CONSUMER_SUPABASE_ANON_KEY` | the staging project's |
   | `PRODUCTION_SUPABASE_REF` | the live installer project's reference (the second lock) |
   | `ANALYSIS_SIGNING_SECRET` | a new random value (`openssl rand -hex 32`), not the production one |
   | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | the staging Upstash database |
   | `REPORT_PDF` | `on` |
   | `OFFER_READ`, `ANTHROPIC_API_KEY` | `on` and the key, for Round 2 only |
   | `OFFER_READ_PILOT` | `on` only if you run the reader before G1 passes. The review screen then keeps saying it is untested |
   | `BILL_READ` | empty: bill PDFs are still parsed beside the keys (audit, section 4, item 4) |
   | `FUNNEL_COUNT` | empty until the privacy paragraph is published, then `on` for step 12 |
   | `MY_TEST_INBOX_URL`, `CONSUMER_SUPABASE_SERVICE_ROLE_KEY` | never set |

6. **Deploy a preview.** Push the branch to GitHub; Vercel builds the preview. This is your deploy, not mine.
   Pass: the preview URL opens /verify.

### Part B: check the preview (about two hours, on a computer and a phone)

7. **The lock on the live project.** On your own machine, with the staging values in `.env.local`, run `node --test lib/consumerDb.test.js`
   and sign in to My VoltMira locally. Then point `CONSUMER_SUPABASE_URL` at the live project once: sign-in must refuse it.
   Pass: staging works; the live project is refused.
8. **Isolation and deletion on staging.** All of `supabase/consumer/README.md`, "Verify on staging":
   - the four structure queries;
   - the isolation checks between two people;
   - delete-my-data and delete-my-account;
   - the 26th property refused;
   - real e-mail. The code works. The link works from a phone. A link opened twice is refused. A stale code is refused. A mail
     scanner's visit does not use up the code.

   Record the date, the project reference (never a key) and each result in `docs/features/my-voltmira.md`.
   Pass: every item as expected.
9. **The report on Vercel (G5).** On the preview:
   - run the demo offer on /verify in Romanian, download the report and open it;
   - do the same in Russian.

   Pass:
   - the PDF opens;
   - the text is sharp, not faint (the old variable-font fault);
   - Romanian letters with diacritics and Cyrillic both show;
   - the versions line is in the last part (method and sources);
   - a fifth download within one minute is refused with the "too many" message (`REPORT_LIMITS`: 4 a minute per visitor).
10. **The whole path as a person would take it.** On a phone, in Romanian, then on a computer, in Russian:
    - open /verify;
    - type an offer;
    - read the result;
    - open a finding's evidence;
    - copy the questions;
    - press "Report a mistake" and see the e-mail it prepares;
    - save to My VoltMira;
    - sign out and back in;
    - find the saved check;
    - delete the account.

    Pass: nothing breaks, nothing shows English on ro or ru, and signing in again with the same address shows an empty account.
11. **Error reports carry no offer.** Optional: only if Sentry is configured for the preview. Send one bad request to `/api/offer-assess`.
    Pass: the Sentry event has no request body or query string (`lib/sentryScrub.js`).
12. **The counts**, only once the privacy paragraph is published (until then the code keeps them off whatever the switch says).
    Set `FUNNEL_COUNT=on` in the Preview scope, redeploy, run two checks, then
    `node --env-file=<a file with the staging Upstash values> scripts/funnel-counts.mjs` on your machine.
    Pass: the two checks are counted, and the database holds only the keys `docs/verify/funnel-counts.md` lists.

I can run the scripted sweeps against the preview too (`BASE=<preview URL>`), if you turn on Vercel's "Protection Bypass for
Automation" for the preview. I would add its header to the scripts (they do not send it today) and read the value from an
environment variable, never from a file in the repository. Without it, part B is by hand.

### Part C: production for Round 2 (after the gates)

- Production gets its **own** consumer project: a third project, never staging and never the installer project. Run the migration
  there by hand after review (`supabase/consumer/README.md`, "Reaching production").
- Its variables mirror part A with production values, in Vercel's **Production** scope only.
- The privacy page names the mail provider and, if the counts run, carries the counting paragraph.
- Nothing about payments changes. Every paid switch stays off, and Paddle has since been removed from the code (December 2026).

## What you do, in order

1. Round 1 runs in person on your laptop (decided 2026-12-15; "Where Round 1 runs", above).
2. Round 1: invite 8 to 10 people holding an offer (the messages are in the session script); run
   `docs/validation/pilot-session-script.md`; one row each in
   `docs/validation/free-pilot-log.csv`. Ask each, at the end, whether they will give their offer for the test set
   (`docs/validation/offer-collection.md`).
3. In parallel: staging, part A and part B.
4. With 8 donated offers: truth files, then the reader gate (G1).
5. Counsel: the privacy page, the session consent, the counting paragraph.
6. The counts are built and locked (`docs/verify/funnel-counts.md`). They start only after the paragraph is published, the
   lock in the code is opened in that same change, and you set `FUNNEL_COUNT=on`.
7. Round 2 on production, the same script and log, then the summary: the numbers at the end of
   `docs/validation/pilot-session-script.md`.
