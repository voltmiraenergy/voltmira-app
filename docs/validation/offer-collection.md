# Collecting real offers

Goal: 8 offers to run the first evaluation, 30 as the target. Each one tests the reader, shows in what form offers really arrive, and starts a conversation with a possible customer.

## What mix to aim for

The evaluation needs (see `eval/README.md`):

- at least 4 PDFs with selectable text and at least 2 spreadsheets (`.xlsx`);
- offers in Romanian and in Russian;
- with a battery and without, and at least one hybrid system.

Beyond that, take whatever people actually have: phone photos, scans, messages. Do not ask anyone to convert a file. The form it arrives in is itself an answer (research question 2), so record it in `offer-log.csv` before doing anything else.

## Where to ask

1. People you know who installed panels in the last year or are comparing offers now.
2. Community groups about solar, home building and energy in Moldova (Facebook, Telegram, Viber). Read each group's rules first; ask the admin before posting.
3. People who post "which offer should I choose". Answer helpfully in public, then offer the free check in private.

Do not ask installers for their customers' offers. The service is independent of installers, and the offers must come from the people who received them.

## The message

Romanian:

> Salut! Lucrez la VoltMira, un serviciu independent care verifică ofertele pentru panouri fotovoltaice înainte de semnare. Nu vindem panouri și nu primim bani de la instalatori. Caut 30 de oferte reale (PDF, Excel sau poză) ca să testez cât de corect le citește instrumentul. Dacă îmi trimiți oferta ta, îți fac gratuit verificarea completă și îți spun ce întrebări merită puse instalatorului. Datele personale le șterg înainte de orice folosire, iar oferta nu o arăt nimănui. Scrie-mi în privat dacă vrei.

Russian:

> Здравствуйте! Я работаю над VoltMira, независимым сервисом, который проверяет предложения на солнечные панели до подписания договора. Мы не продаём панели и не получаем деньги от установщиков. Ищу 30 реальных предложений (PDF, Excel или фото), чтобы проверить, насколько точно инструмент их читает. Если пришлёте своё предложение, я бесплатно сделаю полную проверку и подскажу, какие вопросы стоит задать установщику. Личные данные удаляю до любого использования, предложение никому не показываю. Напишите мне в личные сообщения, если интересно.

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

## Handling each file

1. Log it in `offer-log.csv` first: date, how it arrived, format, language.
2. Make a working copy. Keep the original outside the repository and outside any synced folder you share.
3. Remove personal data **in the copy's content**: names, addresses, phones, e-mails, IBANs, signatures. A black box drawn in a PDF viewer leaves the text underneath; edit the source or export a clean copy.
4. Put the clean copy in `eval/samples/` as `NN-anything.pdf` (or `.xlsx`, `.csv`).
5. Fill its truth file by hand from the document, never from the reader's output (`eval/truth.template.json`).
6. Run `node scripts/eval-offers.mjs --check`. It costs nothing and tells you whether the files and the mix are valid.
7. Do the person's free check and send it. Note what the tool got wrong; that list is the input to priority 3.
8. If someone asks for deletion, delete the original, the copy, the truth file and the log row's free-text fields the same day.

## What to ask each person while you have their attention

Three questions, answers go in the log:

1. How many offers did you receive for this project?
2. How did the installer send it to you (e-mail, chat app, paper, in person)?
3. Would you be willing to talk for 20 minutes about how you chose? (This recruits for `interview-guide.md`.)
