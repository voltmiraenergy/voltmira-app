# VoltMira: business and product plan, revision 2 (2026-11-11)

**VoltMira. Your independent energy advisor.**
Commercial proposition: **Verify your solar offer before signing.** (RO: "Verifică oferta solară înainte să semnezi.")

This revision applies your corrections of 2026-11-11. It is a plan only: nothing in the application was changed, committed, deployed or migrated.

**The objective of the next phase is not a bigger product. It is to prove that consumers will pay for an accurate, trustworthy and independent verification of their energy investment.**

How to read this document: **[F]** is a fact I read at the named source; **[S]** is a figure from a secondary source (press citing an authority); **[H]** is a hypothesis that needs customer research, an expert or a quote before it is relied on.

## What changed from revision 1

| Revision 1 | Revision 2 |
|---|---|
| Rebrand to "the solar offer checker" | Brand stays "Your independent energy advisor"; Verify is the main acquisition and paid feature; Discover stays a free tool; the wider advisory vision stays |
| Banks, leasing and business outreach as profit lines | Removed from the model. Consumers only: households, businesses and farms judging their own investment. Bank partnerships are a separate future option that needs your approval |
| Seven tiers | Four: free preliminary verification, 299 MDL report, 499 MDL three-offer comparison, optional expert review at a price still to validate |
| Expert review "in 48 hours" | No turnaround promised until an engineer is contracted and capacity is measured |
| Revenue table | Full model: revenue by product, card fees, AI cost, engineer cost, acquisition, refunds, fixed costs, founder pay, tax, contribution margin. Revenue is never shown as profit |
| "About 2,400 buyers a year" | Connections (demonstrated) kept apart from quote seekers (unknown) |
| "First in Moldova" used with a caveat | Not claimed at all until a documented competitor review exists |
| Liability capped at the report price | Not assumed. Listed as a question for counsel |
| Price index after 100 offers | Consent, confidentiality, normalisation, traceability and sample-size rules; no "overpriced" verdict from an average |
| Site repositioning as build step A | No landing-page redesign. Build order follows your eight priorities |

## 1. Market: demonstrated figures, then estimates

### Demonstrated (official CNED pages, read 2026-11-11)

| Figure | Value | Reference date | Source |
|---|---|---|---|
| Prosumers, total | 9,927 | end of June 2026 | [F] cned.gov.md, Installed capacities |
| under net metering | 5,051 | end of June 2026 | [F] same |
| under net billing | 4,876 | end of June 2026 | [F] same |
| Capacity under both schemes | 220.40 MW (21 % of renewable capacity) | end of June 2026 | [F] same |
| Net-billing beneficiaries | 5,190, with 113.22 MW | end of August; the page text gives no year, its chart files are named august_2026 | [F] cned.gov.md, Mecanismul de facturare netă |
| of which households | 3,647 with 27.93 MW | same | [F] same |
| of which non-household | 1,543 with 85.29 MW | same | [F] same |

Earlier points, from press citing CNED [S]: 3,662 net-billing prosumers at the end of 2025, 3,998 at the end of February 2026, 4,364 at the end of April 2026.

Derived by arithmetic from the figures above:
- Net billing grew by 314 in July and August 2026 [F to F], and by about 1,530 from January to August 2026 [S to F]: roughly 160 to 190 new connections a month.
- Households are 70 % of net-billing beneficiaries but 25 % of the capacity. Average size: about 7.7 kW per household, about 55 kW per non-household beneficiary.
- The net-metering count has not moved (5,051) in any 2026 figure, consistent with a scheme closed to new entrants.

Not read: CNED's monthly dashboard (a Power BI panel my tools cannot open). Check it for September and October before quoting anything publicly.

### Not demonstrated

| Question | Status |
|---|---|
| How many people request a solar quote in a year | Unknown. A connection is not a quote request: some people ask and never buy, some buy without the support scheme, and one buyer may gather several offers. I use scenario ranges in section 5, never a point figure |
| How many offers a buyer collects | [H] decides whether the 499 MDL comparison has a market |
| In what form offers arrive (PDF, photo, chat message, spreadsheet) | [H] decides how much of the scans and photos work is needed |
| Whether an independent check already exists in Moldova | Two searches (Romanian, Russian) found none. That is weak evidence. No "first" claim until a written review covers installers' own "free offer analysis", engineering consultancies, energy auditors, NGOs and social-media services |
| Registered installers | 38 registered, more than 100 working outside the register [S, Logos Press]. If confirmed at CNED, this is the strongest argument for the service |

### Rules and regulation: what is and is not verified

I could not read the law. The official register (legis.md) refuses automated access and I did not work around it. Everything below therefore rests on CNED pages or press, and none of it is verified against primary text.

| Claim | Evidence | Status |
|---|---|---|
| Net billing has applied since January 2024 | [F] CNED release of October 2024 | Official secondary source. A Ministry of Energy page says the reverse (net metering replacing net billing); probably an editing error, formally unresolved |
| Surplus is booked as a money credit, usable against later bills or paid out yearly on request | [F] same CNED release | Official secondary source |
| The price at which the surplus is valued, and who sets it | not on the CNED pages | Unverified |
| Quotas by category (43 MW individuals, 7 MW public bodies, 50 MW private, under Government Decision 401/2021, annex 2) | [F] CNED, state at August 2024 | Outdated: 113 MW is installed now, so the limits have changed |
| Net-metering owners keep the scheme until the end of 2027 | [S] press | Unverified |
| 200 kW ceiling per installation | [S] press | Unverified |
| Retail tariffs with VAT, by operator | code comments only | Unverified |

Consequence, already enforced in code: `VERIFICATION` in `lib/tariffRegister.js` stays empty, so no money finding can be red. That stays until you or counsel read Law 10/2016 as amended, Government Decision 401/2021 as amended, ANRE's regulation and tariff decisions, and each operator's published surplus prices, and record the article numbers and dates.

## 2. Business model

- **Customers:** only people and organisations deciding on their own energy investment: households, businesses, farms.
- **Money comes only from them.** No installer commissions, lead fees, paid rankings or institutional contracts.
- **Verify earns; Discover attracts.** Later advisory products (battery decisions, after-installation checks, the end of net metering) stay in the vision and out of this plan's numbers.
- **Future options, each needing your approval before any work:** bank or lender partnerships, grant funding, Romania.

| Product | Price | What it is | Status |
|---|---|---|---|
| Preliminary verification | free | Arithmetic, production against sun data, payback range, questions to ask | built |
| Professional report | 299 MDL | PDF with every check, its evidence, what is missing, questions and negotiation points | engine built; PDF and sale not |
| Three-offer comparison | 499 MDL | Up to three offers on the same assumptions | not built |
| Expert review | to validate [H] | A qualified engineer reviews the offer and the report | offered only once an engineer is contracted; turnaround stated only after the first ten reviews show real capacity |

A preliminary assessment is never presented as a certified engineering design. Strong technical conclusions (incompatibility, undersized protection, unsafe configuration) are issued only after an engineer has reviewed the method that produces them, and in the pilot only after an engineer or you has read the individual report.

## 3. Unit economics

Inputs:
- Card fee 2.5 % of the price [S: reported range 1.5 to 3.0 %, plus a monthly acquiring fee that needs a bank quote].
- AI reading: the reader uses Claude Opus 5 at 5 US dollars per million input tokens and 25 per million output [F, platform.claude.com pricing page]. One offer of up to 84,000 characters is about 35,000 tokens in and 4,000 out [H, to be measured by `scripts/eval-offers.mjs`, which records cost per proposal]: about 0.28 dollars, roughly 5 MDL at 17.36 MDL per dollar [F, National Bank rate of 23 May 2026, the latest I found]. I budget 8 MDL per paid offer to allow a retry.
- Engineer: 700 MDL per review [H, needs a real quote].
- Expert review price: 1,200 MDL as a placeholder [H].
- Refund allowance: 5 % of the price.

| Product | Price | Card fee | AI | Engineer | Contribution | Margin | After 5 % refunds |
|---|---|---|---|---|---|---|---|
| Free check, when the document is read by AI | 0 | 0 | 5 | 0 | minus 5 | n/a | n/a |
| Professional report | 299 | 7.5 | 8 | 0 | 283.5 | 95 % | 268.5 |
| Three-offer comparison | 499 | 12.5 | 24 | 0 | 462.5 | 93 % | 437.5 |
| Expert review (placeholder) | 1,200 | 30 | 8 | 700 | 462 | 39 % | 402 |

Two things follow.
- **Free checks are not free to you.** If one free check in ten leads to a sale, the nine others cost about 45 MDL per sale. Whether a cheaper model (Sonnet 5 costs 2 and 10 dollars per million) reads offers as accurately is a question for the evaluation, not an assumption.
- **Acquisition cost has a hard ceiling.** A report leaves about 220 MDL after refunds and free-check cost. Any channel that costs more than that per paying customer loses money on the 299 product. Nobody knows your acquisition cost yet; the pilot measures it.

## 4. Fixed costs

| Item, per year | MDL | Basis |
|---|---|---|
| Hosting, database, mail, rate limiter, monitoring | 24,000 | [H] 2,000 a month; replace with real invoices |
| Accountant | 30,000 | [H] 2,500 a month; get quotes |
| Domain, tools, small items | 3,000 | [H] |
| Legal work, one time (terms, privacy text, rules memo, liability advice) | 15,000 | [H] could be more; get a quote |
| Professional liability insurance | not included | needs a quote; may be required for expert reviews |
| Marketing | 24,000, 60,000 or 120,000 | scenario choice |
| Founder pay | 0, or 180,000 as a placeholder | [H] 15,000 a month total cost; set your own number |

Tax: corporate income tax of 12 % is used on any profit [S, KPMG's 2026 tax card as quoted in search results; the document itself did not load]. No VAT is modelled, on the assumption that turnover stays under the registration threshold (reported as 1.2 million lei, rising to 1.5 million [S]). Which regime applies, and what a salary really costs, is for your accountant. I could not confirm payroll rates and have not used any.

## 5. Scenarios, first twelve months of paid sales

Volumes are assumptions about a funnel nobody has measured. "Free checks" means people who bring a real offer.

| Assumption | Conservative | Base | Optimistic |
|---|---|---|---|
| Free checks on a real offer | 400 | 1,200 | 2,500 |
| Share buying the report | 8 % | 12 % | 18 % |
| Share buying the comparison | 3 % | 5 % | 8 % |
| Share buying an expert review | 1 % | 2 % | 4 % |
| Refund rate | 10 % | 5 % | 3 % |
| Marketing spend | 24,000 | 60,000 | 120,000 |

For scale: 2,500 free checks would exceed the number of new net-billing connections in a year. The optimistic case needs most of the market, plus people who ask for quotes and never connect.

| MDL per year | Conservative | Base | Optimistic |
|---|---|---|---|
| Reports sold | 32 | 144 | 450 |
| Comparisons sold | 12 | 60 | 200 |
| Expert reviews sold | 4 | 24 | 100 |
| Revenue, reports | 9,568 | 43,056 | 134,550 |
| Revenue, comparisons | 5,988 | 29,940 | 99,800 |
| Revenue, expert reviews | 4,800 | 28,800 | 120,000 |
| **Gross revenue** | **20,356** | **101,796** | **354,350** |
| Refunds | minus 2,036 | minus 5,090 | minus 10,631 |
| Card fees | minus 509 | minus 2,545 | minus 8,859 |
| AI, paid products | minus 576 | minus 2,784 | minus 9,200 |
| AI, free checks | minus 2,000 | minus 6,000 | minus 12,500 |
| Engineer | minus 2,800 | minus 16,800 | minus 70,000 |
| **Contribution** | **12,435** | **68,577** | **243,160** |
| Fixed costs without marketing | minus 72,000 | minus 72,000 | minus 72,000 |
| Marketing | minus 24,000 | minus 60,000 | minus 120,000 |
| **Result before founder pay and tax** | **minus 83,565** | **minus 63,423** | **plus 51,160** |
| Income tax at 12 % | 0 | 0 | minus 6,139 |
| Result if the founder is unpaid | minus 83,565 | minus 63,423 | plus 45,021 |
| Result with founder pay of 180,000 | minus 263,565 | minus 243,423 | minus 128,840 |
| Acquisition cost per paying customer (marketing only) | 500 | 263 | 160 |

### What the model says

1. **At 299 and 499 MDL, in Moldova, with consumers only, year one does not pay a founder in any scenario.** It is a validation year that needs roughly 65,000 to 85,000 MDL of your own money in the two realistic cases.
2. **Break-even arithmetic.** A paying customer leaves about 300 MDL in the base mix. Covering recurring fixed costs (57,000 a year) with no marketing needs about 190 customers a year. Adding founder pay of 180,000 needs about 790. With an acquisition cost of 100 MDL each it needs about 1,185, close to 100 a month, against roughly 160 to 190 new net-billing connections a month in the whole country.
3. **The levers inside the consumer-only model**, in the order to test them:
   - Price. 299 MDL is about a quarter of one percent of a typical household system's cost. The pilot must test higher points for the same report.
   - Businesses and farms as consumers. They are 30 % of net-billing beneficiaries with systems averaging 55 kW, an investment several times a household's. Whether they want the same report at a different price is a research question, not a forecast line.
   - The expert review's price and the engineer's cost.
   - Whether unpaid channels (search, communities, word of mouth) can carry acquisition.
4. If those levers do not move, the honest conclusion will be that VoltMira in Moldova is a useful side business, and that a larger market or a partner is a strategic decision for you to take then.

## 6. Roadmap, in your priority order

No landing-page redesign. Homepage edits are limited to keeping statements true when a product's status changes.

| # | Priority | What happens | Done when |
|---|---|---|---|
| 1 | Preserve the code | A selective commit on `consumer-v2` by explicit paths, never `git add -A`, with a secret scan and the diff shown to you first. It needs your explicit authorisation. No push, no deploy | Commits exist and tests pass; untracked legacy assets and SQL stay untracked |
| 2 | Real-offer validation | You collect anonymised real offers (8 to start, 30 as the target, Romanian and Russian, with and without battery). Truth files by hand from `eval/truth.template.json`; `scripts/eval-offers.mjs` writes the report | `docs/features/offer-reading-eval.md` shows the measured result |
| 3 | Fix extraction failures | Work from the error taxonomy the report produces. Scans and photos (Session 2C) are built only as far as the collected offers show they are needed | Critical fields at least 95 % overall, 90 % each, zero silent errors |
| 4 | Engineering review | A qualified engineer reviews `docs/engineering/methods.md` and names which conclusions may be stated strongly | Written sign-off, with limits, on file |
| 5 | Professional PDF report | Built on the existing PDF pipeline (`lib/pdfRoutes.mjs`, static-weight fonts) from the same renderer as `/verify` (`app/_verify/results.js`); states that it is preliminary | A report you would hand to a stranger; read by the engineer |
| 6 | First paid pilot | By hand: payment by company invoice or bank transfer outside the app, every report read by a person before sending. No change to production payment settings | 30 paying customers or 8 weeks, whichever comes first |
| 7 | Feedback and unit economics | Every number in sections 3 to 5 replaced by a measured one | A one-page pilot report with real figures |
| 8 | Automation and scaling | Online payment, stored reports, the comparison product, the price index | Only after the launch criteria in section 8 are met |

## 7. Price intelligence: rules before any data is collected

1. **Consent.** A separate, explicit opt-in, not bundled with the service, withdrawable, with deletion on withdrawal.
2. **Confidentiality.** Offers are an installer's commercial documents. Counsel checks confidentiality wording in offers and competition-law limits on publishing price information before anything is stored. No installer is named in any output. Personal data is removed before storage.
3. **Normalisation.** Each line recorded as: DC kW, component category, price with and without VAT, currency and date, what the price includes (design, mounting, grid connection, battery kept separate), kind of property, district. Offers that cannot be normalised are left out, not guessed.
4. **Traceability.** Every data point keeps an internal reference to its document, page, the person who normalised it and the date.
5. **Sample-size rules.** Nothing is shown for a cell with fewer than 30 offers, fewer than 8 different installers, or one installer above 25 % of the cell. The output is a median and the middle half of the range, with the count and the period stated. These thresholds are my proposal; a statistician or counsel may tighten them.
6. **Wording.** Never "overpriced". The report says where the offer sits among N comparable offers from a stated period, and lists legitimate reasons for a higher price (equipment class, roof difficulty, warranty, service). A hundred offers do not make a representative market price; the index says what it is drawn from, every time.

## 8. Launch criteria

**Before the paid pilot starts (all required):**
- Code preserved (priority 1).
- Reader gate passed on real offers, or every pilot report is entered and checked by hand.
- Engineer's written review of the methods.
- A legal entity able to issue an invoice, and the accountant's answer on regime and receipts.
- Terms, privacy text and refund rule reviewed by counsel, including the "preliminary assessment, not a certified design" wording.
- Money verdicts stay at "needs clarification" unless the rules in section 1 are verified in writing.

**Before automation and public sale (all required):**
- At least 30 paid reports delivered.
- Refund requests under 10 %, with no refund caused by a factual error the customer found.
- Measured acquisition cost below the measured contribution per customer.
- At least 10 % of people who brought a real offer paid [H threshold; revisit with the data].
- Engineer capacity measured, if the expert review is to be offered.
- Counsel's answers on liability, consumer withdrawal rights and the price index.

**Stop or rethink:** fewer than 10 paying customers after 100 free checks on real offers at every price tested, or any confirmed case of a wrong strong conclusion reaching a customer.

## 9. Assumptions that need customer research

| # | Question | How to find out |
|---|---|---|
| 1 | How many people request quotes, and how many offers each gathers | 15 interviews with people who installed in the last year; ask installers |
| 2 | In what form offers arrive | The 30 collected offers |
| 3 | What people will pay, and for which product | Offer the report at different prices during the pilot; a four-question price survey |
| 4 | At what moment in the purchase they would use it | Interviews |
| 5 | What makes them trust it (named engineer, methods, sample report) | Interviews; which page they read before paying |
| 6 | Whether three-offer comparison is wanted | Share of pilot users holding more than one offer |
| 7 | Demand for an expert review and its price | Offer it by hand to pilot users |
| 8 | Romanian and Russian split | Pilot data |
| 9 | Where they ask for advice today | Interviews |
| 10 | What triggers a refund request | Pilot |
| 11 | Whether businesses and farms want the same report | 5 interviews |
| 12 | How many agree to share prices for the index | Opt-in rate in the pilot |
| 13 | Free-to-paid conversion and acquisition cost | Pilot |

## 10. Legal and engineering credibility: questions for professionals

For counsel:
- Whether any limit of liability is enforceable against a consumer under Moldovan law, and what wording and insurance are appropriate. This plan assumes none.
- Disclaimer wording that keeps "preliminary assessment" distinct from engineering design and certification.
- Withdrawal and refund rights for a digital service delivered at once.
- Risk when a private report criticises a named installer's offer.
- The current personal-data law and what it requires for uploaded documents.
- The price index: confidentiality and competition law.
- The evidence needed for any comparative or "first" advertising claim.

For the engineer:
- Review of each method in `docs/engineering/methods.md`: the string-voltage screening, the direct-use shares by kind of property, the battery flows.
- Which findings may be stated as conclusions and which only as questions.
- Whether reviewing offers for a fee requires a particular authorisation in Moldova.

For the accountant: tax regime, VAT position, receipts for online sales, cost of paying the founder.

## 11. Risks

| Risk | Likelihood | Effect | Response |
|---|---|---|---|
| Too few people pay at any price tested | high | the model fails | Pilot before building; the stop rule in section 8 |
| A wrong strong conclusion reaches a customer | medium | loss of trust, possible claim | Reader gate, human reading of every pilot report, engineer review, no red from assumptions |
| The rules are different from what the tool assumes | medium | wrong money figures | Money verdicts capped until verified; each report states the rule and date used |
| Acquisition costs more than a report earns | medium to high | every sale loses money | Unpaid channels first; ceiling in section 3 |
| No engineer available, or too costly | medium | no expert tier, weaker credibility | No promise until contracted; price set from a real quote |
| Installers react badly | medium | reputational pressure | Reports go to the customer only; facts and questions, not ratings |
| Liability | unknown | unknown | Counsel and insurance before the pilot |
| Free AI use is abused or costs run away | medium | cost without revenue | Rate limiter already built; reading can require an account |
| A general chatbot is "good enough" for buyers | medium | lower willingness to pay | Local rules, local prices, address-level sun data, a named engineer |
| Existing work is lost | present today | weeks of work | Priority 1 |
| Founder's time | high | slow progress | The roadmap is ordered so that each step yields evidence, not features |

## Verification of this plan

- Every figure in sections 1 and 3 carries its source and a fact, secondary or hypothesis mark.
- The arithmetic in section 5 can be recomputed from the assumption table and section 3.
- After the pilot, sections 3 to 5 are rewritten with measured numbers, and the launch criteria are checked against them.

## Sources

- https://cned.gov.md/en/content/installed-capacities
- https://cned.gov.md/ro/content/mecanismul-de-facturare-neta
- https://cned.gov.md/ro/content/cresterea-si-eficientizarea-prosumatorilor-prin-mecanismul-de-facturare-neta-evolutia-pana
- https://energie.gov.md/en/node/46271
- https://www.pv-magazine.com/2026/03/03/moldova-installs-315-mw-of-solar-in-2025/
- https://logos-pres.md/?p=88058
- https://logos-pres.md/ru/novosti/geff-i-maib-pomogayut-vnedryat-v-moldove-zelenuyu-energetiku/
- https://ipn.md/en/net-metering-energy-storage-and-the-future-of-prosumers-solutions-sought-in-parliament/
- https://ceelegalmatters.com/moldova/22991-moldova-energy-prosumption-falling-victim-to-its-own-success
- https://platform.claude.com/docs/en/about-claude/pricing
- https://www.bnm.md/ro/print/node/50252
- https://ilab.md/en/articles/website-integration-with-maib-victoriabank-micb-fincombank-paynet-1c-and-kommo-crm--what-businesses-need-to-know
- https://monitorul.fisc.md/en/mic/ce_comisioane_achita_comerciantii_din_moldova_cand_iti_platesti_cumparaturile_cu_cardul.html
- https://aimmoldova.substack.com/p/am-revenit-newsletter-antreprenorial_
- https://verbraucherzentrale.nrw/node/84212
