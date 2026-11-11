# Paid pilot: what to measure

The pilot (plan priority 6) runs by hand: payment by company invoice or bank transfer outside the application, and a person reads every report before it is sent. It ends at 30 paying customers or after 8 weeks, whichever comes first.

Its product is not revenue. It is a set of measured numbers that replace the assumptions in sections 3 to 5 of `docs/business/plan.md`.

## One row per person in `pilot-log.csv`

Every person who brings a real offer gets a row, whether or not they pay.

| Column | What to write |
|---|---|
| `person_no`, `date_first_contact` | a number, never a name |
| `channel` | where they came from: search, a named group, a friend, press, other |
| `marketing_cost_mdl` | money spent to reach them, if it can be attributed; otherwise leave empty and count the total monthly |
| `language`, `kind_of_property` | ro or ru; home, business, farm |
| `offers_held` | how many offers they had |
| `offer_format` | pdf text, pdf scan, photo, xlsx, message, paper |
| `free_check_done`, `free_check_ai_cost_mdl` | yes or no; cost from the model's token usage |
| `product_offered`, `price_shown_mdl` | report, comparison, expert review; the price they saw |
| `bought`, `paid_mdl`, `payment_method`, `payment_fee_mdl` | the sale, as it happened |
| `paid_ai_cost_mdl` | reading cost for the paid product |
| `minutes_owner`, `minutes_engineer`, `engineer_fee_mdl` | time and money spent by people |
| `hours_to_delivery` | from payment to the report in their hands |
| `errors_found_before_sending` | what the human reading caught; feeds priority 3 |
| `refund_requested`, `refund_reason`, `refund_mdl` | as it happened |
| `factual_error_found_by_customer` | yes or no; a "yes" triggers the stop rule in the plan |
| `recommend_0_10` | "How likely are you to recommend this to someone comparing offers?" |
| `what_was_most_useful`, `what_was_missing` | their words |
| `consent_price_index` | yes or no |

## The numbers to compute at the end

| Number | Formula | Plan assumption it replaces |
|---|---|---|
| Free-to-paid conversion | buyers / people with a free check | 8 %, 12 %, 18 % |
| Product mix | sales of each product / all sales | section 5 shares |
| Average revenue per paying customer | total paid / buyers | about 446 MDL in the base mix |
| Refund rate | refunds / sales | 10 %, 5 %, 3 % |
| Card or transfer fee | fees / total paid | 2.5 % |
| AI cost per free check and per paid product | from token usage | 5 and 8 MDL |
| Engineer cost per expert review | fees / reviews | 700 MDL |
| Contribution per paying customer | (paid, minus refunds, fees, AI for paid and free checks, engineer fees) / buyers | about 300 MDL |
| Acquisition cost | marketing spend / buyers | unknown |
| Owner minutes per report | total minutes / reports | unknown; decides what must be automated |
| Delivery time | median hours to delivery | what may be promised later |
| Share with more than one offer | from `offers_held` | whether the comparison has a market |
| Share of formats | from `offer_format` | how much scan and photo work is needed |

Then check the launch criteria in section 8 of the plan against these numbers, one by one.

## Price

The report is offered at 299 MDL. If you decide to test other prices, keep it fair and readable:

- one public price per calendar week, the same for everyone that week;
- never a different price for different people on the same day;
- at least 25 people offered each price before comparing;
- with numbers this small a difference is a direction, not proof.

The four price questions in `interview-guide.md` can be asked after the sale too, of buyers and of people who declined.

## What ends the pilot early

- A factual error in a delivered report that the customer found. Stop selling, find the cause, tell the customer, refund.
- A complaint from an installer about a report. Stop, take legal advice, then decide.
- Fewer than 10 buyers after 100 free checks on real offers, at every price tested. This is the plan's stop rule.
