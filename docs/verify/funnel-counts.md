# Counting where people stop: built, locked (A7, 2026-12-15)

The pilot needs to know where people give up between opening /verify and acting on a result. This answers that with daily totals and
nothing else.

It is built (`lib/funnelCount.js`, wired into the four routes below, tested in `lib/funnelCount.test.js`) and it is **locked**. Nothing
is counted until all three of these hold:

1. **The privacy page says so.** `PRIVACY_COVERS_COUNTS` in `lib/funnelCount.js` is `false`. A test compares it with
   `app/(legal)/privacy/page.jsx` and fails if they disagree in either direction. So it can only become `true` in the same change that
   publishes the paragraph below, after counsel has read it.
2. **The switch is set:** `FUNNEL_COUNT=on`, exactly that word.
3. **Upstash is configured.** Without it nothing is counted. No database is ever used instead.

## The rule

Counts only. No record about a person exists, so nothing can be linked to anyone, and there is nothing per person to export or
delete.

## What is counted

| Step | Where it is counted | Counter | Language |
|---|---|---|---|
| Opened /verify | Vercel's page statistics: already on, cookieless, and already on the privacy page | none new | |
| Asked for automatic reading | `POST /api/offer-read`, a real reading of an offer: it worked, or it did not | `read_ok`, `read_fail` | the page's |
| Got a result | `POST /api/offer-assess` answered with an assessment | `check_done` | the page's |
| Downloaded the report | `POST /api/offer-report` produced a PDF | `report_done` | the page's |
| Saved to My VoltMira | `POST /api/my/analyses` made a new save (status 201; saving the same analysis again is not counted twice) | `saved` | `any` |

Each counter is a whole number per **day** (UTC) and **language**: ro, ru, en, or `any` when the page did not say. Saves are always
`any`, because the save request carries no language and none was added. Counting happens on the server, inside routes the check
already calls. No script is added to the page.

One thing the browser now sends that it did not before: the check request (`/api/offer-assess`) carries the page language, so the
count can be filed under it. The check itself never reads it: the assessment and its fingerprint are the same with or without it
(tested).

**Not counted at all:**
- refusals: a rate limit, a malformed request, a switched-off feature, a forged report request;
- the reading preview (`OFFER_READ=mock`) and datasheet readings;
- a report downloaded later from a saved check in My VoltMira;
- the comparison of offers (it stays in the browser);
- copying the questions;
- "Report a mistake": a click is never tracked, and the e-mails you receive are counted by hand in the pilot log;
- scrolling, time on page, and anything that only happens in the browser.

**Never recorded with a count:**
- the IP address, a cookie or any identifier;
- the device, the browser, where the visitor came from;
- an account, an e-mail, an address, coordinates;
- any figure or file name from an offer;
- any time finer than the day.

## Storage

Upstash Redis, the service the visitor limits already use. It is already on the privacy page's list of providers, for rate limiting;
the paragraph below adds counting to its purpose. Production and staging use separate Upstash databases.

| Item | Rule |
|---|---|
| Key | `vm:count:v1:<YYYY-MM-DD>:<counter>:<lang>`, for example `vm:count:v1:2026-12-15:check_done:ro` |
| Value | a whole number, raised by one (`INCR`) |
| Lifetime | 400 days, then gone (the key is made with its expiry, `SET ... EX ... NX`, then raised; `INCR` keeps the expiry) |
| Locks | the three above. Your laptop's `.env.local` has an Upstash address: never set `FUNNEL_COUNT` there |
| Effect on a check | none. The count is sent with Next's `after()`, once the answer has gone, with a 1.5-second limit. If it fails, nothing is retried and the person sees no difference. A count that throws cannot change an answer (tested for each route) |

**Reading it:** `node --env-file=<a file with that environment's Upstash> scripts/funnel-counts.mjs --from 2026-12-01` prints the
weekly totals per step and language, and the share of checks that went on to a report or a save. It only reads (`MGET`) and never
prints the Upstash address or token. With tens of people a difference is a direction, not proof. Read weeks, not days.

## What has to happen before it runs

1. You approve this design.
2. Counsel reads the paragraph below. It is published on the privacy page, and the page's "last updated" date changes with it.
3. In that same change, `PRIVACY_COVERS_COUNTS` becomes `true`. The test will not pass otherwise.
4. Staging checklist, part B, step 12, passes on the preview (`docs/verify/pilot-readiness.md`).
5. You set `FUNNEL_COUNT=on` in production.

## The privacy paragraph (draft, for counsel)

The privacy page is in English only. Add to the item "Visitors to voltmira.com":

> When you use the offer check, we count how many offers are read automatically and how many of those readings fail, how many checks
> are completed, how many reports are downloaded and how many analyses are saved, as totals per day and per language. Nothing about
> you, your device or your offer is recorded with these totals, and they cannot be linked to you. They are kept for 400 days.

Add to the provider list, on the Upstash line: "and daily totals of how the offer check is used".

The legal basis is the one the page already gives for measuring use: "in aggregate and without cookies: legitimate interest".
