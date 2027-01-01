# Launch sheet

One page to check before every deploy: each switch the code reads, what it does when it is not set, and what people see while it is off. A page must never promise something a switch turns off.

Last checked: 2026-12-20. Updated 2026-12-23: the Catalog is on by default, `NEXT_PUBLIC_VOLTMIRA_AI` has its row, and "Everything on" below lists what to set for the next deploy.

- "Live today" is filled in only where it was read from the live site with a plain public request. Everything else says "check in Vercel": open Vercel, the project, Settings, Environment Variables, Production, and write the value here.
- Every switch is off unless its value is exactly `on`. A missing variable means off. One exception since 2026-12-23: `CATALOG_PAGE` is on unless its value is exactly `off`.

## Homeowner side

| Switch | Live today | When it is off, people see |
|---|---|---|
| My VoltMira accounts (`CONSUMER_SUPABASE_URL` + `CONSUMER_SUPABASE_ANON_KEY` + `ANALYSIS_SIGNING_SECRET`) | Off (read 2026-12-20: `/api/my/session` says `available: false`) | No sign-in button, no account card, no "save in My VoltMira". The homepage, FAQ and methodology show their account-free wording instead, such as "Do I need an account? No." (the `MY_ON` / `MY_OFF` blocks). `/my/login` answers that accounts are not open yet |
| `MY_GOOGLE` | Check in Vercel | No "Continue with Google" button. It only shows when accounts are on as well |
| `OFFER_READ` | Off (read 2026-12-20: `/api/offer-read` says `enabled: false`) | Verify asks the homeowner to type the offer's figures; no upload of the offer document. In production it also needs `ANTHROPIC_API_KEY`, the shared rate limiter (Upstash) and either a passed accuracy check or `OFFER_READ_PILOT=on` |
| `BILL_READ` | Off (read 2026-12-20: `/api/bill-read` says `enabled: false`) | No reading of a bill photo; figures are typed. Same key and limiter needs as `OFFER_READ` |
| `REPORT_PDF` | Check in Vercel | No "Download the report" PDF button on a saved check. Needs the signing secret too |
| `FUNNEL_COUNT` | Check in Vercel (counting is locked in the code anyway) | Nothing visible. Counting also needs `PRIVACY_COVERS_COUNTS = true` in `lib/funnelCount.js` (false today, so the privacy page must gain its paragraph first) and Upstash |
| `CNED_DATA` | Should be off | No CNED register data on `/energy`, the market page, quotes or the report. Stays off until CNED agrees in writing |

## Installer side (VoltMira Studio)

| Switch | Live today | When it is off, installers and their clients see |
|---|---|---|
| `GRID_QUEUE` | Not set (new, 2027-01-01) | No list of approved and waiting projects in a plant's grid section, and no count of them in the letter to the operator. Without the switch it shows in Vercel's previews and on the laptop, never on the live site. The data is Moldelectrica's two public lists, without applicants' names; its site states no terms for reuse, so ask Moldelectrica or decide before turning it on |
| `OFFER_FINANCING` | Check in Vercel | No bank loan section on the client's offer, its PDF or the loan route; the monthly loan payment is 0 |
| `OFFER_SUPPORT` | Check in Vercel | No support programme section on the client's offer |
| `ESTIMATE_PAGE` | Check in Vercel | No public estimate page for the installer |
| `OFFER_NEARBY` | Check in Vercel | No "nearby systems' production" on the offer |
| `OFFER_TRACKING` | Check in Vercel | No reading time per section of the offer |
| `CATALOG_PAGE` | On by default from the next deploy (2026-12-23, the user: "bring back the catalog page"); off only with `CATALOG_PAGE=off` | No Catalog item in the menu; `/catalog` answers "not found". The stock does not follow the jobs: nothing is taken from it at installation, no stock rows in the dashboard's "De rezolvat" list, no "Stock for this job" card (what was already taken can still come back if an installation is unticked) |
| `NEXT_PUBLIC_VOLTMIRA_AI` | Check in Vercel | No website lead form for installers (`/widget` and `/api/widget-lead` answer "not found"), no proposal or lead assistant, no AI bill list (BOM) or study reader. The homepage's "VoltMira today" then shows a lead the installer adds by hand instead of the form. Read when the site is built: after changing it, deploy again. On, the assistants call Anthropic with `ANTHROPIC_API_KEY` |
| `MSIGN_ENABLED` | Check in Vercel | No real qualified signature through MSign. Never tested live |
| `QSIGN_MOCK` | Should be off | In production, with both this and `MSIGN_ENABLED` off, qualified signing is not offered at all. On, it offers a simulation, which must never run for real clients |
| `SFS_ENABLED` | Check in Vercel | e-Factura says plainly that access to SFS is not set up. Never tested live |
| `EFACTURA_SIMULATION` | Should be off | On, the live site would answer "accepted" with a made-up fiscal number. Keep it off in production |
| New-lead alerts in Telegram (`TELEGRAM_ALERT_BOT_TOKEN` + `CREDENTIALS_SECRET_KEY`, an https `NEXT_PUBLIC_APP_URL`) | Check in Vercel | Settings, Notifications says Telegram alerts are not switched on, with no connect button. The new-lead email still goes (it needs `RESEND_API_KEY`). Never tested live |
| Facebook and Instagram lead forms (`META_APP_ID` + `META_APP_SECRET` + `META_VERIFY_TOKEN` + `CREDENTIALS_SECRET_KEY`; `META_GRAPH_VERSION` optional, v24.0 by default; `META_LOGIN_CONFIG_ID` only for Facebook Login for Business) | Off (no Meta app yet) | Settings, Notifications says the lead forms are not switched on, with no connect button; `/api/meta/webhook` answers "not found". Needs `add-meta-leads.sql` and VoltMira's own Meta app, approved by Meta for `leads_retrieval` (see below). Never tested live |

### Setting up the Meta app (once, by the account owner)

1. At developers.facebook.com, create an app for VoltMira with the Facebook Login (or Facebook Login for Business) and Webhooks products.
2. Login settings, valid OAuth redirect address: `https://app.voltmira.com/api/meta/callback` (the same host as `NEXT_PUBLIC_APP_URL`). With Facebook Login for Business, also make a configuration with the four permissions of step 5 and put its id in `META_LOGIN_CONFIG_ID`.
3. Webhooks, object Page: callback address `https://app.voltmira.com/api/meta/webhook`, verify token = the value of `META_VERIFY_TOKEN` (any long random text, kept in Vercel only). Subscribe to the field `leadgen`.
4. App settings: the privacy address `https://voltmira.com/privacy`, and as data deletion instructions the same page (disconnecting a page in Settings deletes its token; a person can write to us to have their data erased).
5. Ask Meta for Advanced Access to `pages_show_list`, `pages_manage_metadata`, `pages_read_engagement` and `leads_retrieval` (app review, with a screen recording of the connect flow). Meta also asks for business verification. Until it approves, only people with a role on the app can connect their pages, which is enough to test with one installer.
6. Put `META_APP_ID`, `META_APP_SECRET` and `META_VERIFY_TOKEN` in Vercel, run `add-meta-leads.sql`, deploy, then press Verify and save on the webhook in the Meta app.
7. Each installer: in Meta Business Suite, Leads Access, make sure VoltMira is allowed (when the page restricts which apps may read its leads), then Settings, Notifications, "Connect a Facebook page". Send one test lead with Meta's lead ads testing tool and check that it reaches Leads.

## Money switches (everything is free since 2026-12-05)

| Switch | Live today | Rule |
|---|---|---|
| `JOB_FEES` | Should be off | Stays off. No fee per job |
| `PACK_PAYWALL` | Should be off | Stays off. No paid bank packs |

## Everything on (2026-12-23)

The user: "turn everything on", on the laptop now and without the CNED map. On the laptop that is `npm run dev:all` (`lib/devAll.js`, checked by `lib/devAll.test.js`). For the live site, set these in Vercel (Production) before the next deploy, and write the date in the tables above:

| Switch | Set to | Note |
|---|---|---|
| `CATALOG_PAGE` | nothing, or `on` | On by default from the next deploy. Stock follows the jobs only once `add-stock-moves.sql` has run |
| `ESTIMATE_PAGE`, `OFFER_NEARBY`, `OFFER_TRACKING` | `on` | |
| `OFFER_FINANCING`, `OFFER_SUPPORT` | `on`, on purpose | They put bank loans and support programmes on the client's offer. Financing and subsidies were set aside in the 2026-10-23 plan, so decide these two knowingly |
| `REPORT_PDF` | `on` | Needs `ANALYSIS_SIGNING_SECRET` too |
| `NEXT_PUBLIC_VOLTMIRA_AI` | `on` | Then deploy again (it is read when the site is built) |
| `MY_GOOGLE` | `on` | Only after Google sign-in is set up in the homeowners' Supabase project; on the laptop the stand-in plays Google |
| `OFFER_READ`, `BILL_READ` | `on` | Only with `ANTHROPIC_API_KEY` and the shared limiter (Upstash); `OFFER_READ` also needs a passed accuracy check. `mock` works only outside production |
| `CNED_DATA` | off | Until CNED agrees in writing |
| `GRID_QUEUE` | nothing, or `on` once you decide | Nothing means off on the live site. Before turning it on run `npm run grid-queue`, then again about once a month: the lists are a copy kept in the code (`lib/data/mdGridQueue.js`), and a copy older than 75 days says so on the page |
| `JOB_FEES`, `PACK_PAYWALL` | off | Everything is free |
| `QSIGN_MOCK`, `EFACTURA_SIMULATION` | off | Simulations; on the laptop `dev:all` writes them as `off`, because local Studio uses the live database |
| `FUNNEL_COUNT` | off | Locked until the privacy page covers the counts |
| `MSIGN_ENABLED`, `SFS_ENABLED` | off | Until the MSign contract and SFS access exist |

## Before every deploy

1. Fill in any "check in Vercel" value that changed since the last deploy.
2. For every switch that is off, open the pages that mention its feature (homepage, FAQ, methodology, Verify, the client's offer) and make sure none of them promises it.
3. Turning a switch on is a product decision: write the date and the reason in this file.
