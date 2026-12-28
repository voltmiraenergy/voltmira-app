# VoltMira: path to product-market fit and revenue (strategy, 2026-12-20)

## Context

You asked for a candid, evidence-led strategy for VoltMira in Moldova, with the earlier outside critique treated as hypotheses. You also said: no code or product changes unless you ask. So this plan changes nothing in the product.

**Your answers (2026-12-20):**
- You have talked to a few installers; none uses Studio with real clients.
- You work full-time, alone.
- VoltMira needs revenue in 6 to 12 months.

**Status:**
- Approved as a plan on 2026-12-20. Saved here as `docs/business/strategy-2026-12.md`; no code or product change came with it.
- Every product change below waits for your explicit go, item by item.
- Record each checkpoint decision (days 30, 60, 90) under a dated heading at the end of this file.
- 2026-12-20, item 2 done locally, not deployed or committed: while accounts are off, the homepage, FAQ and methodology show account-free wording in Romanian, English and Russian; the launch sheet is `docs/deploy/launch-sheet.md`.

**The conflict, decided.** On 2026-11-11 you set "consumers only, never drift toward installer platforms". This plan recommends installers as the first paying customer, which reverses that rule. You confirmed the reversal on 2026-12-20.

## What is known

### Verified (checked by me, 2026-12-20)

- **The live site** (public pages only, read with a generic request):
  - It serves the v17 homepage. Discover, Verify, the Studio sign-in and the My VoltMira sign-in all answer.
  - My VoltMira accounts are off in production: `/api/my/session` says `available: false`.
  - Correction (2026-12-20, found while fixing it): the overclaim was narrower than first written. "My VoltMira" is also the brand of the free homeowner tools, which work. The account card, the sign-in links in the menu and footer, and the trust line were already hidden while accounts are off. What still mentioned accounts: the cost answers on the homepage and the FAQ (listing "My VoltMira" as a third free product), the homepage question "Does my installer see what I save?", and one methodology sentence about saved checks.
- **The code:** `origin/main` is f1b793d (2026-12-12). Everything since sits unpushed on `verify-engine`: 5 commits plus about 183 changed or new files (A6/A7, December Phases 0 to 5, today's work). Most recent work is not live.
- **Money:** nothing is sold. The terms promise 30 days' notice before any charge.
- **Customer records:** none are written down. `docs/validation/pilot-log.csv`, `free-pilot-log.csv` and `offer-log.csv` hold headers only.
- **Analytics:**
  - Vercel page statistics are on (cookieless, page views only).
  - The homeowner funnel counter is built but locked. It needs a privacy text, `FUNNEL_COUNT=on` and Upstash.
  - Installer behaviour sits in the live installer database (`projects`, `proposals`, `proposal_events`, `activity`), summarised on the admin-only `/traction` page. I am not allowed to read that database.
- **Launch switches the code reads:** `OFFER_READ`, `BILL_READ`, `REPORT_PDF`, `MY_GOOGLE`, `OFFER_FINANCING`, `OFFER_SUPPORT`, `CNED_DATA`, `MSIGN_ENABLED`, `SFS_ENABLED`, `QSIGN_MOCK`, `JOB_FEES`, `PACK_PAYWALL`, `FUNNEL_COUNT`, `CATALOG_PAGE`, `ESTIMATE_PAGE`, `OFFER_NEARBY`, `OFFER_TRACKING`.
- **Never tested live:** MSign, SFS e-Factura, inverter portals, the Telegram lead bot, the proposal assistant and My VoltMira (no staging project, no real e-mail).
- **The Studio:**
  - 13 desktop navigation items (12 outside Moldova).
  - The first-run screen was retired on purpose. `OnboardingChecklist.jsx` exists but is unused.
  - The dashboard already computes time to quote (median, lead created to proposal sent), sent-to-signed rate, open rate, win rate and days to close (`lib/workflow.js` `periodCompare`, `app/(app)/dashboard/page.jsx`).
- **Trust material already written:**
  - `/methodology` covers sources, limits, independence, corrections and report versions.
  - The independence rule is tested (`lib/independence.test.js`).
  - An engineering review was requested (`docs/validation/engineer-review.md`); no reviewer's answer is on file.

### Secondary (written earlier, not re-checked)

- **Early installer accounts:** a comment written in the old first screen's code (August 2026, from the activity log then) says 10 of the first 12 real installer accounts never returned after day one: three made one offer and stopped in the editor, five loaded the sample data from Settings and did nothing more, two did nothing. The one that came back had a client open its proposal. (The file, `app/(app)/dashboard/FirstRun.jsx`, was removed on 2026-12-26; it is in git before that day.) This is the only behavioural evidence on record. It points to "a client opened my offer" as the moment of value.
- **September 2026 traction:** dominated by one workspace, possibly your own test account.
- **The market** (`docs/business/plan.md`, CNED figures read 2026-11-11):
  - About 160 to 190 new net-billing connections a month nationally.
  - Households are 70 % of beneficiaries (about 7.7 kW each). Businesses and farms are 30 % (about 55 kW each).
  - 38 registered installers, plus "more than 100" working outside the register (press figure).
- **The consumer revenue model** (`plan.md`): at 299 to 499 MDL per report, VoltMira needs about 790 paying customers a year to pay you. That is not credible against the size of the national market.

### Unknown (and how to find out cheaply)

| Unknown | Smallest way to find out |
|---|---|
| Real installer use today | Open `/traction` as platform admin, or run the read-only SQL below in the Supabase SQL editor (5 minutes) |
| Homeowner traffic to /discover and /verify, and where it comes from | Vercel, Analytics tab, last 30 days: views of /, /discover, /verify, /my/login, and top referrers (5 minutes) |
| Whether an installer's own preview counts as a client "open" | Check before trusting the opened figure. A one-hour code read, on your go |
| Installers' biggest time sink (offer, grid paperwork, client follow-up, or something else) | Interviews and shadowing (30-day plan) |
| What installers would pay, and for what | A founding-customer offer with a date and a price, after real use |
| Whether installers already use a free tool (OpenSolar, Excel and Word templates) | Ask in every interview |

Read-only baseline query. Paste it into the installer project's SQL editor. It changes nothing. It lists each workspace's real (non-sample) activity, so you can strike out demo and test workspaces by name:

```sql
with real_projects as (
  select p.* from public.projects p
  where coalesce((to_jsonb(p)->>'sample')::boolean, false) = false
),
props as (
  select pr.code, pr.company_id, pr.created_at, pr.accepted_at, pr.opens
  from public.proposals pr
  join real_projects rp on rp.id = pr.project_id
)
select c.name,
       c.created_at::date as signed_up,
       (select count(*) from real_projects rp where rp.company_id = c.id) as quotes,
       (select count(*) from props where props.company_id = c.id) as proposal_links,
       (select count(*) from props where props.company_id = c.id and props.opens > 0) as links_opened,
       (select count(*) from props where props.company_id = c.id and props.accepted_at is not null) as accepted_online,
       (select min(created_at)::date from props where props.company_id = c.id) as first_link,
       (select max(created_at)::date from props where props.company_id = c.id) as last_link,
       (select count(*) from props where props.company_id = c.id and props.created_at > now() - interval '30 days') as links_last_30_days
from public.companies c
order by proposal_links desc, c.created_at desc;
```

## Verdict

VoltMira has a lot of product and almost no customer evidence. The risk is not missing features. It is that nobody yet relies on any one of them.

**The single most important choice:** commit for 90 days to one customer and one job.
- **The customer:** Moldovan installer firms of 2 to 15 people selling home and small business systems.
- **The job:** turn a site visit into a correct, client-ready offer in Romanian or Russian that the client opens the same day.

Keep the homeowner tools free and independent, as the trust layer. Stop adding breadth until 5 installers send real offers from Studio every week.

**Why installers first:**
- The homeowner-only model needs hundreds of paid reports a year. The installer model needs about 15 to 20 paying firms, and you can reach every firm in Moldova in person.
- Installers make offers every week. Homeowners buy once.
- Every installer offer puts VoltMira in front of a homeowner.

**The candid caveat.** About 15 to 20 firms at roughly 1,000 MDL a month is a large share of a market of 40 to 140 firms. In Moldova alone this is a small, sustainable business at best. The 90 days test whether it is even that. Scale beyond it (Romania, larger commercial projects with bank documents) is a later decision for you, made on evidence.

## Top 3 priorities for the next 30 days

1. **Get the facts and make the live site honest.**
   - Run the baseline query and read Vercel Analytics.
   - Stop the live homepage promising My VoltMira accounts that are off.
   - Freeze new features. Fix only what blocks real users.
2. **Twelve installer interviews and five shadowed offers.** Learn where their time and lost deals really go before choosing the wedge for good.
3. **Concierge pilot with 3 to 5 installers.** Sit with them and make their next real offers in Studio, from their own prices, for real clients. Measure whether they send offers, whether clients open them, and whether the installer continues alone.

## 1. Customer, buyer, problem, promise

| | Recommendation | Confidence |
|---|---|---|
| Segment | Installer firms in Moldova, 2 to 15 people, mostly residential and small commercial; registered at CNED or not | Medium: the list is reachable; pain unproven |
| Buyer and user | The owner, who also writes most offers. One person, one decision | Assumption, confirm in interviews |
| Urgent problem (hypothesis) | Offers take long, look homemade, get the net-billing economics wrong, and vanish into Viber with no idea whether the client read them | Hypothesis |
| Alternative wedge | Grid connection paperwork for Premier Energy and RED Nord, if interviews rank it as the bigger time sink | Hypothesis |
| Promise | "A correct offer in Romanian or Russian, with Moldovan tariffs, that your client opens the same day, and you know when they do" | To test |
| Homeowner side | Free Discover and Verify, independent of anyone's money. A trust and brand asset, not the revenue line | Supported by plan.md's math |

## 2. The smallest valuable workflow

Lead (or a phone call) → quote from the installer's own prices → a client-ready web offer and PDF → shared on Viber → "your client opened it" alert → follow-up.

Everything else stays reachable but out of the way: jobs, service, grid, portfolios, documents, roof designer depth, inverter portals.

Switch the wedge to grid paperwork if interviews show it is the bigger pain (decision rule in the experiment table).

## 3. Installer activation journey

The early measures are short-cycle. A signed installation is a lagging check, never the only one.

| Step | Event (from data that already exists) | Target |
|---|---|---|
| 1. Workspace set up | Company name, logo, own prices or catalogue entered | Under 30 minutes, with help |
| 2. First real quote | A non-sample project with the installer's own prices | Same day |
| 3. **First offer shared (activation)** | A proposal link created for a real client | Within 7 days of signup |
| 4. **First client open (the moment of value)** | An `open` event on that proposal, not the installer's own preview | Within 2 days of sharing |
| 5. Habit | 2 or more offers shared in each of 3 of the next 4 weeks | Week 4 |
| 6. Outcome (lagging) | The proposal accepted, or the project marked won | Counted, not targeted, in 90 days |

**Onboarding order:**
1. Concierge first: you set up the first offer with the installer.
2. Then build only what the sessions show is needed. Likely candidates: the existing `OnboardingChecklist.jsx` with these four steps, a price-list import, and a shorter first-week navigation.

## 4. Customer discovery and experiments

**Who to talk to:**
- 12 installer owners: the few you already know, plus the CNED register and `Desktop/VoltMira-Prospects-MD-RO-2026-10-10.xlsx`. Mix sizes and towns (Chișinău, Bălți, the south).
- 5 homeowners who installed in the last 12 months.
- 3 homeowners collecting offers right now.

**What to observe** (shadow one real offer end to end):
- Minutes per offer and the tools used (Excel, Word, Viber, calculators).
- What the client receives, and how many revisions follow.
- Grid paperwork hours per job.
- Why deals are lost.
- Whether they already use OpenSolar or similar.

**What to write down:** add `docs/validation/installer-interviews.csv`, one row per firm, never personal data beyond the firm. Use the existing interview guide's style.

**Experiments:**

| # | Hypothesis | Test | Metric | Success threshold | Decision |
|---|---|---|---|---|---|
| E1 | Installers will send real offers from Studio if set up with them | Concierge pilot, 5 firms, 3 weeks | Real offers shared per firm; client opens | 3 of 5 firms share 2 or more real offers each; 2 continue alone in week 4 | Yes: keep the offer wedge. No: run E2, or reconsider installers first |
| E2 | Grid paperwork is the bigger, payable pain | Prepare the connection file for 3 real jobs with 2 firms | Hours per file before and after (measured in the session); stated price per file | 2 firms use it on real jobs and name a price of at least 300 MDL per file | Yes: make paperwork the wedge or paid add-on. No: drop it from the pitch |
| E3 | Active firms will pay | Founding-customer offer after 4 or more weeks of real use: a price, a start date, an invoice. Two price points across firms (e.g. 690 and 1,290 MDL a month) | Written commitments with a start date | 3 or more commitments by day 75 | Yes: invoice from the date. No at both prices: test per-offer or per-file pricing; if still no, the value is not there yet |
| E4 | A client-open alert is the moment of value | Compare firms whose clients opened the first offer within 2 days with firms whose clients did not | Week-4 retention of each group | Retention clearly higher with an early open (small numbers: report counts) | Yes: design onboarding to reach the first open. No: look for the real moment in interviews |
| E5 | Homeowners value the independent check | Run Verify by hand with 8 homeowners holding real offers | Share who change a question or a decision because of it | 4 of 8 | Yes: keep investing modestly in Verify. No: freeze it as-is |
| E6 | Direct founder outreach beats groups and ads for installers | Same message via visits, Viber and installer groups | Reply, then demo, then activation, per channel | One channel gets 30 % or more to a demo | Put all outreach time there |

## 5. Product and UX changes (each tied to a user problem; none built without your go)

| Change | User problem it solves | When |
|---|---|---|
| Hide or qualify My VoltMira mentions on the live homepage and FAQ while accounts are off | A homeowner is promised saving and cannot save; trust damage | Days 1 to 30 (small) |
| A one-page launch sheet: each switch, its production value, what users see when it is off; checked before every deploy | Pages promise what the configuration turns off | Days 1 to 30 (doc only) |
| Release freeze: commit what is verified and deploy one clean release; then only fixes for pilot users | 183 unpublished changes; no stable version for pilots | Days 1 to 30 |
| A first-week navigation for new workspaces: Dashboard, Leads, Quotes, Jobs; the rest under "More" | 13 destinations before the first result; 10 of 12 early accounts left on day one | Days 31 to 60, after watching 5 onboardings |
| The onboarding checklist from step 3, reusing `OnboardingChecklist.jsx` | New installers don't know the first useful step | Days 31 to 60 |
| On the client's offer page: "This offer is from [installer], made with VoltMira Studio. VoltMira did not check it. You can check any offer for free; the check does not know which tool made it." | A homeowner may read a Studio offer as VoltMira-certified | Days 31 to 60, wording tested on installers first |
| An installer entry page for outreach links (demo, book a setup session); the installer cards move out of the homeowner "What do you need?" block | Installers from outreach land on a homeowner page. The hero is already homeowner-first, so this is not a redesign | Days 61 to 90, only if outreach visitors don't reach the demo |
| Activation and the metrics below on `/traction` (admin only), from existing tables | You cannot see activation without hand-written SQL | Days 31 to 60 |

## 6. Monetization

- **Free, always:** Discover, Verify and My VoltMira for homeowners. Independence is the product there, and the consumer revenue math does not work in Moldova.
- **Free during the pilot:** all of Studio, for a founding cohort.
- **First paid candidate:** a flat monthly Studio subscription per firm for the offer workflow, once it is a weekly habit. Test about 690 to 1,290 MDL a month (hypotheses, not decided). Invoice by bank transfer; no payment software needed yet.
- **Second candidate, only if E2 says so:** grid connection files per job.
- **Later options, each needing your approval:** bank-ready document packs for business projects, using the bankability layer that is already built. That is a move toward bank and B2B work, which your 2026-11-11 rule excluded.
- **Do not charge for:** basic leads and quotes alone, seats, success fees on signed jobs (dropped once already), financing commissions (licensing open), or anything a homeowner pays to change a result.
- **Willingness-to-pay evidence that counts:** a signed commitment with a date and a price, then a paid invoice. Interview enthusiasm does not count.
- **Before the first invoice:** have an accountant confirm the invoicing entity and VAT, and update the terms with the 30-day notice.

## 7. Distribution in Moldova

**Installers:**
- **Direct founder sales:** a visit or video call, then a setup session.
- **Lists:** the CNED register, the prospect workbook, and the ASP company register by activity code.
- **Messages:** reuse the 2026-10-11 Moldova launch kit's Viber sequences, after removing claims you cannot prove (for example "45 minutes to 3 minutes").
- **Content that brings installers in:** short notes on net billing and grid connection changes, from primary sources.
- **Referral:** a free extra period for an installer who brings another (test it; installers are competitors, so expect it to be weak).
- **Partnership option:** equipment distributors know every installer. Ask one for introductions only. No distributor product.

**Homeowners:**
- Search (only voltmira.com is indexable).
- Answering questions in Moldovan solar Facebook and Viber groups, with Verify as the free answer.
- Press that already covers installers (Logos Press).
- **Never:** sell homeowner leads to installers.

**Trust:**
- Name a reviewing engineer once one agrees in writing (`docs/validation/engineer-review.md`).
- Keep `/methodology` prominent from Verify results and the homepage trust section.
- Make no "first in Moldova" claim.

## 8. Metrics (precise definitions; weekly, in one table)

**Definitions:**
- **Real workspace:** not a demo, not yours, and not in `TRACTION_EXCLUDE_COMPANY_IDS`.
- **Real offer:** a proposal whose project is not sample data.

| Metric | Definition |
|---|---|
| Activation | Share of real workspaces that share 1 or more real offers within 7 days of signup |
| Time to first useful result | Median hours from workspace creation to the first real offer shared |
| Client-opened rate | Share of real offers shared with 1 or more client opens within 2 days (only after confirming the installer's own preview is excluded) |
| Offers shared per active firm per week | The retention heartbeat. Count offers, not logins |
| Week-4 retention | Share of activated firms that share an offer in their 4th week after activation |
| Offer to signed (where measurable) | Offers accepted online or projects marked won within 60 days, over offers shared. Report counts while numbers are small |
| Customer value | Minutes per offer and paperwork hours per job, before and after. Measured in shadow sessions, labelled self-reported otherwise |
| Revenue | MDL invoiced and MDL collected per month; paying firms. Never shown as profit |

**Vanity metrics to ignore:** signups, page views alone, demo visits, sample-pipeline loads, total quotes including demo or test accounts, "pipeline value" typed by installers, total kWp.

## 9. Case study

**Publish only when all of these hold:**
- A firm has used Studio for 8 or more weeks.
- It has shared 10 or more real offers.
- Its before and after figures were measured in sessions, not estimated.
- It gave written consent covering what may be named.
- It read the final text.

**How to write it:**
- Clients stay anonymous.
- Numbers come from the activity data and the session notes.
- If the result is modest, publish it modestly. Never invent or round up.
- A template goes in `docs/validation/` when the time comes.

## 30/60/90-day plan

**Owners:**
- **You:** the founder.
- **Claude:** engineering. Product work starts only on your explicit go per item.
- **Outside help:** an accountant, a lawyer and a reviewing engineer.

**Effort:** in days of your time.

### Days 1 to 30: evidence and a working wedge

| # | Action | Priority | Owner | Effort | Depends on | Success measure | Stop or continue |
|---|---|---|---|---|---|---|---|
| 1 | Baseline: run the SQL above and read Vercel Analytics; write one page of numbers | Essential | You | 0.5 | Admin access | Real-use baseline written | n/a |
| 2 | Make the live site honest about switched-off features; write the launch sheet | Essential | You decide, Claude builds | 1 | 1 | No live page promises an off feature (checked by a crawl) | n/a |
| 3 | Release freeze: commit verified work, deploy one clean release, fixes only after that | Essential | You, Claude | 2 | Your commit and deploy OK | One stable release for pilots | n/a |
| 4 | 12 installer interviews, 5 shadowed offers | Essential | You | 8 | Prospect list | 12 rows in `installer-interviews.csv`; pains ranked | Fewer than 3 of 12 rank offers or paperwork in their top two: stop and rethink the wedge |
| 5 | Concierge pilot with 3 to 5 firms (E1) | Essential | You; Claude for blockers | 6 | 3, 4 | 3 firms share 2 or more real offers each | 0 to 1 firms by day 30: no new Studio work; back to interviews |
| 6 | Send the engineering review request to 2 or 3 engineers | Optional | You | 1 | none | One agrees by day 45 | none by day 60: ask a university contact |
| 7 | 5 homeowner interviews | Optional | You | 2 | none | Notes written | n/a |

### Days 31 to 60: activation and willingness to pay

| # | Action | Priority | Owner | Effort | Depends on | Success measure | Stop or continue |
|---|---|---|---|---|---|---|---|
| 8 | Activation metrics on `/traction` from existing tables | Essential | Claude | 2 | 1, your go | Weekly table without hand SQL | n/a |
| 9 | Onboarding from what the concierge sessions showed (checklist, first-week navigation, price import if needed) | Essential | Claude | 4 | 5, your go | 2 firms reach a first shared offer alone in under 1 day | Still stalled: keep concierge, build nothing more |
| 10 | Founding-customer offer at two price points (E3) | Essential | You | 2 | 5 | 2 or more written commitments by day 60 | 0 with 3 or more active firms: change price form (E2 or per offer) |
| 11 | Grow to 8 to 10 active firms via the best channel (E6) | Essential | You | 8 | 4, 5 | 8 firms activated | Under 5: fix activation before outreach |
| 12 | Independence line on client offer pages (wording tested on installers) | Optional | Claude | 1 | Interview feedback | Shipped, no installer objects strongly | Strong objections: rethink the wording, keep the rule |
| 13 | Paperwork test (E2), if interviews point there | Optional | You, Claude | 4 | 4 | E2 threshold | Below threshold: drop it |

### Days 61 to 90: revenue and repeatability

| # | Action | Priority | Owner | Effort | Depends on | Success measure | Stop or continue |
|---|---|---|---|---|---|---|---|
| 14 | Terms updated, accountant check, first invoices | Essential | You, accountant, lawyer | 3 | 10 | 3 or more firms invoiced or committed with dates | None: no billing work; decide at day 90 |
| 15 | Week-4 retention review of activated firms | Essential | You | 1 | 8 | 50 % or more retained | Below 30 %: the habit isn't there; narrow further or pause |
| 16 | Installer entry page for outreach (only if visitors don't reach the demo) | Optional | Claude | 2 | 11 data | Higher demo bookings per visit | n/a |
| 17 | Case study, if a firm qualifies | Optional | You | 2 | Section 9 rules | Published with consent | Don't publish otherwise |
| 18 | Day-90 decision: continue installers first, switch wedge, return to homeowners only, or pause; Romania and bank packs considered only here | Essential | You | 1 | All above | A written decision | n/a |

## Risks, assumptions and what would change this plan

- **Risk, market size:** the market is small. Even success in Moldova is a modest business. Evidence that changes this: 3 or more firms paying 1,000 MDL a month or more by day 90 suggests a sustainable small business. Fewer suggests the scale path (Romania or business projects) must be weighed earlier.
- **Risk, independence perception:** if installers pay VoltMira, homeowners may doubt Verify. Mitigation: the tested rule, public wording, never selling leads. Evidence that changes this: homeowners in E5 saying they would distrust it.
- **Risk, free global tools:** generic installer tools are free elsewhere. Studio must win on Moldovan specifics (tariffs, net billing, Romanian and Russian, grid paperwork). Evidence that changes this: interviewed installers already happy with a free tool.
- **Risk, solo capacity:** interviews, the pilot and engineering compete for your time. The plan caps engineering to unblocking. Every optional row can be dropped.
- **Assumption, buyer:** the owner is the buyer and writes the offers. If offers are written by a salesperson, onboarding and pricing change.
- **Assumption, alerts:** a client-open alert matters to installers (one data point from August). E4 tests it.
- **What would make homeowners the lead again:** E5 strong, and organic Verify traffic large enough in Vercel Analytics, with installers failing E1 and E3.

## What not to do yet

- No new modules: financing, procurement, marketplace, more inverter portals, more roof design, 3D.
- No billing software, no switching on `JOB_FEES` or `PACK_PAYWALL`, and no prices on the site before 3 firms commit in writing.
- No charging homeowners and no selling homeowner leads.
- No launch of My VoltMira accounts in production before staging, real e-mail and homeowner evidence.
- No paid ads before activation works.
- No Romania or Ukraine expansion and no bank sales before the day-90 decision.
- No homepage redesign.
- No published case study, "first in Moldova" claim or time-saved figure without measured, permissioned evidence.
- No `CNED_DATA` in production before CNED's written consent.

## Verification (how we will know the plan is working)

- **Weekly:** you fill the metrics table from section 8, from `/traction` (once item 8 exists) or the baseline SQL, plus the interview log.
- **Checkpoints:** day 30, day 60 and day 90. At each, compare against the stop or continue column and write the decision in `docs/business/strategy-2026-12.md` under a dated heading.
- **Before quoting any number publicly:** check it against its source row.

## Checkpoint decisions

(None yet. Add a dated heading at day 30, day 60 and day 90.)
