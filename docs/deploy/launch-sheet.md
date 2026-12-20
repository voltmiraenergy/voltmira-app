# Launch sheet

One page to check before every deploy: each switch the code reads, what it does when it is not set, and what people see while it is off. A page must never promise something a switch turns off.

Last checked: 2026-12-20.

- "Live today" is filled in only where it was read from the live site with a plain public request. Everything else says "check in Vercel": open Vercel, the project, Settings, Environment Variables, Production, and write the value here.
- Every switch is off unless its value is exactly `on`. A missing variable means off.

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
| `OFFER_FINANCING` | Check in Vercel | No bank loan section on the client's offer, its PDF or the loan route; the monthly loan payment is 0 |
| `OFFER_SUPPORT` | Check in Vercel | No support programme section on the client's offer |
| `ESTIMATE_PAGE` | Check in Vercel | No public estimate page for the installer |
| `OFFER_NEARBY` | Check in Vercel | No "nearby systems' production" on the offer |
| `OFFER_TRACKING` | Check in Vercel | No reading time per section of the offer |
| `CATALOG_PAGE` | Check in Vercel | No Catalog item in the menu; `/catalog` answers "not found" |
| `MSIGN_ENABLED` | Check in Vercel | No real qualified signature through MSign. Never tested live |
| `QSIGN_MOCK` | Should be off | In production, with both this and `MSIGN_ENABLED` off, qualified signing is not offered at all. On, it offers a simulation, which must never run for real clients |
| `SFS_ENABLED` | Check in Vercel | e-Factura says plainly that access to SFS is not set up. Never tested live |
| `EFACTURA_SIMULATION` | Should be off | On, the live site would answer "accepted" with a made-up fiscal number. Keep it off in production |

## Money switches (everything is free since 2026-12-05)

| Switch | Live today | Rule |
|---|---|---|
| `JOB_FEES` | Should be off | Stays off. No fee per job |
| `PACK_PAYWALL` | Should be off | Stays off. No paid bank packs |

## Before every deploy

1. Fill in any "check in Vercel" value that changed since the last deploy.
2. For every switch that is off, open the pages that mention its feature (homepage, FAQ, methodology, Verify, the client's offer) and make sure none of them promises it.
3. Turning a switch on is a product decision: write the date and the reason in this file.
