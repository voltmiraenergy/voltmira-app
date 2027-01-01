# Romania: how exported energy is valued from January 2027

Read on 2027-01-01. Code: `engine/engine.js` (`MARKETS.RO`, `RO_RULE`, `romanianExport`). Tests: `engine/romania.test.js`, `lib/romaniaOffers.test.js`.

## The rule

| What | Source |
|---|---|
| Up to 200 kW per consumption place, each billing month's exports are settled at the price of active energy in the client's supply contract, without the supply component, imbalance costs, VAT, network tariffs, system service, cogeneration, green certificates and excise | Law 160/2026 (Monitorul Oficial 603, 2026-07-23), art. 73^1 (3) of Law 123/2012 |
| The quantity matched with the month's imports and the surplus above it are valued at the same price. The money is set against the bill or paid out; no kWh carries over | ANRE Order 67/2026 (Monitorul Oficial 946, 2026-11-13), methodology art. 12 to 14 |
| In force since 2026-07-26, for running contracts too; suppliers had until 2026-12-31 to adapt their systems | Law 160/2026 art. III; methodology art. 8 |
| Granted until 2030-12-31, then the energy is sold at the month's weighted average price of the day-ahead market. That price applies from the start between 200 and 400 kW | art. 73^1 (4) and (9) |

What the home buys keeps its full price, VAT and network included.

## In the engine

- A kWh used at home is worth the bill price. A kWh sent out is worth `credit`, which moves with the bill price, until the end of 2030, then `roAfterRon`, flat.
- `credit` = bill price / (1 + VAT) - regulated part - supply component. A price typed in Settings (`roExportRon`) replaces it.
- Check: 1.26 / 1.21 - 0.53 - 0.12 = 0.391 lei, against 0.395 in Hidroelectrica's December 2026 offer for prosumers (0.515 bought, 0.395 sold).
- The regulated part, lei/kWh without VAT, Electrica (DEER) area, January 2027: distribution 0.3813, transport 0.0402 + 0.0042, system service 0.0110, green certificates 0.0740 (the 2026 value), cogeneration 0.0122, excise 0.0077. Together 0.53. Retele Electrice Romania 0.507, Oltenia 0.514, Delgaz Grid 0.569.
- `roAfterRon`, 0.40, is an assumption. The monthly averages from November 2025 to November 2026 ran from 0.51 to 1.37.

## Offers already sent

An offer freezes `roRule` with its other settings. One that has none was computed with the 1:1 credit and keeps it, its figures and its wording
(`lib/engineSettings.js` `snapshotEngine`, `lib/roScheme.js`).

## One home by hand

6 kWp at 1,250 kWh/kWp, 5,000 kWh a year, a 5 kWh battery, 1.26 lei/kWh, 5.35 lei per euro, 1,050 EUR/kWp and 500 EUR/kWh, from February 2027, expected case.

1. Made: 6 x 1,250 = 7,500 kWh. Used directly, 35 % of the use: 1,750 kWh. Given back by the battery: 1,471 kWh. Used at home: 3,221 kWh, 42.9 %.
2. The battery takes 1,634 kWh to give back 1,471. Sent out: 7,500 - 1,750 - 1,634 = 4,116 kWh. Bought: 5,000 - 3,221 = 1,779 kWh.
3. First year: 3,221 x 1.26 = 4,058 lei, plus 4,116 x 0.3913 = 1,611 lei, less 235 lei of upkeep = 5,433 lei.
4. Price: (6 x 1,050 + 5 x 500) x 5.35 = 47,080 lei. Paid back in 8.0 years (6.7 to 10.0 across the three cases). The old rule gave 6,515 lei and 6.7 years.

## Not covered

The actual price after 2030; hourly use (the daytime share is an assumption); firms that recover VAT or are on medium voltage; installations above 400 kW;
battery replacement, charging from the grid and dynamic tariffs; grants; tax on the money received. The public estimate converts at the static 4.97 lei per euro.
