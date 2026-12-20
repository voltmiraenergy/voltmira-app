# For counsel: four things to review (assembled 2026-12-15)

Moldovan personal-data law and the GDPR (servers are in the EU). The extracts below are copied unchanged from the repository files named above each one.

1. The counting paragraph (and the added Upstash line). Is it accurate and enough? Is legitimate interest the right basis? Is 400 days acceptable?
2. The privacy page as a whole: https://voltmira.com/privacy (source: docs/PRIVACY_POLICY.md and app/(legal)/privacy/page.jsx). It will also name the mail service chosen for the sign-in codes.
3. The Round 1 session consent, in Romanian and Russian (section 1 below). Is spoken consent enough?
4. The consent for donating an offer (section 4 below). What proof of consent has to be kept?

---

## 1. Counting where people stop: the privacy paragraph (docs/verify/funnel-counts.md)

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

## The privacy paragraph (draft, for counsel)

The privacy page is in English only. Add to the item "Visitors to voltmira.com":

> When you use the offer check, we count how many offers are read automatically and how many of those readings fail, how many checks
> are completed, how many reports are downloaded and how many analyses are saved, as totals per day and per language. Nothing about
> you, your device or your offer is recorded with these totals, and they cannot be linked to you. They are kept for 400 days.

Add to the provider list, on the Upstash line: "and daily totals of how the offer check is used".

The legal basis is the one the page already gives for measuring use: "in aggregate and without cookies: legitimate interest".

---

## 3. Round 1 session: opening and consent (docs/validation/pilot-session-script.md, section 1)

## 1. Opening and consent (2 minutes)

Say:

ro: „Mulțumesc că ați acceptat. Testăm VoltMira, nu pe dumneavoastră: dacă ceva nu e clar, e problema noastră. Oferta rămâne la
dumneavoastră: VoltMira nu o păstrează, iar eu nu o fotografiez și nu o copiez. Notez doar ce spuneți și unde vă opriți, fără
numele dumneavoastră. Ne putem opri oricând.”

ru: «Спасибо, что согласились. Мы проверяем VoltMira, а не вас: если что-то непонятно, это наша проблема. Предложение остаётся у
вас: VoltMira его не хранит, а я его не фотографирую и не копирую. Я записываю только то, что вы говорите и где останавливаетесь,
без вашего имени. Остановиться можно в любой момент.»

In Round 2, if they will use automatic reading, add:

ro: „Dacă folosiți citirea automată, textul pe care îl aprobați este trimis unui serviciu de inteligență artificială (Anthropic),
care îl citește. Nu este păstrat.”

ru: «Если вы используете автоматическое чтение, одобренный вами текст отправляется в сервис искусственного интеллекта (Anthropic),
который его читает. Он не хранится.»

Recording the screen is a separate question, and the answer is no unless they say yes.

---

## 4. Donating an offer: consent (docs/validation/offer-collection.md)

## Consent (draft, for counsel to review)

Send this before the person sends the file, and keep their written "yes" (a reply in the chat is enough for the test phase; counsel decides what is needed later).

Romanian:

> Sunt de acord ca VoltMira să folosească oferta pe care o trimit pentru a testa și îmbunătăți instrumentul de verificare. Înțeleg că:
> 1. numele, adresa, telefonul, e-mailul și alte date personale sunt șterse din copie înainte de folosire;
> 2. textul ofertei, fără aceste date, este prelucrat cu un serviciu de inteligență artificială (Anthropic, SUA);
> 3. oferta nu este publicată și este văzută doar de echipa VoltMira și de inginerul care verifică metoda;
> 4. pot cere oricând ștergerea ei, scriind la [adresa de e-mail];
> 5. primesc gratuit verificarea ofertei mele.
>
> Opțional, separat: sunt de acord ca prețurile din ofertă, fără numele meu și fără numele instalatorului, să fie incluse în statistici anonime despre prețuri. (da / nu)

Russian:

> Я согласен(на), чтобы VoltMira использовала присланное мной предложение для проверки и улучшения инструмента. Я понимаю, что:
> 1. имя, адрес, телефон, e-mail и другие личные данные удаляются из копии до использования;
> 2. текст предложения без этих данных обрабатывается сервисом искусственного интеллекта (Anthropic, США);
> 3. предложение не публикуется, его видят только команда VoltMira и инженер, проверяющий методику;
> 4. я могу в любой момент попросить удалить его, написав на [адрес e-mail];
> 5. я бесплатно получаю проверку своего предложения.
>
> Дополнительно, отдельно: я согласен(на), чтобы цены из предложения, без моего имени и без названия установщика, вошли в анонимную статистику цен. (да / нет)

The optional line is the price-index consent. It must stay separate and optional (plan, section 7). Record the answer in `offer-log.csv`. Do not store prices for the index until counsel has answered the confidentiality and competition questions.

