# Request for an independent engineering review

For the reviewing engineer. Everything you need to read is in `docs/engineering/methods.md` (about 200 lines); this page says what we ask of you and what we will do with your answer.

## What VoltMira is

VoltMira is an independent advisor for people deciding on a solar installation. A person brings an installer's offer; VoltMira checks the document's arithmetic, compares the claimed production with sun data for the address, estimates energy flows and payback as ranges, screens the string layout against the inverter's limits when the values are supplied, and lists questions for the installer. VoltMira sells no equipment and takes no money from installers.

Every result is labelled a preliminary assessment. It is not a design, a certificate or an engineering opinion, and it never says an installation is compliant or safe.

## What we ask

1. Read `docs/engineering/methods.md`, sections 5, 6.1 and 7 in particular.
2. Answer the questions below.
3. Tell us which findings VoltMira may state as conclusions, which only as questions for the installer, and which it should not raise at all.
4. Put your answers in writing, with your name, qualification and date. We will keep them on file and name you as reviewer only if you agree.

We ask for your judgement of the method. You are not asked to take responsibility for any individual customer's installation.

## Questions

**String screening (section 7)**

| # | Question |
|---|---|
| 1 | Are the voltage formula and the "margin temperature" derived from it correct for a screening check? |
| 2 | Are the checks the right ones: highest open-circuit voltage against the inverter's maximum DC voltage and the module's maximum system voltage; hot operating voltage against the bottom of the MPPT range; cold operating voltage against its top; string currents against the input limits; array power against maximum DC power? Is one missing that a screening should have? |
| 3 | The tool chooses no design temperature. Without one from the installer it shows the margin and asks which temperature was used. Is that the right behaviour, or should a named reference be used for Moldova? If so, which, and from what source? |
| 4 | The "attention" thresholds are within 3 % of a voltage limit and 5 % of a current limit. Are they reasonable? |
| 5 | The tool cites no standard, because none has been verified by us. Which standards or national rules should be named, if any, and for which check? |
| 6 | Not covered today: irradiance enhancement, low-temperature current margins, cable sizing, protection devices, shading, mismatch. Is it acceptable for a preliminary check to leave these out if it says so? Which one would you add first? |

**Energy and money (sections 5 and 6.1)**

| # | Question |
|---|---|
| 7 | Production is taken from PVGIS for the address, tilt and direction, with a planning band of 0.92, 1.00 and 1.08. Is the band reasonable for Moldova? |
| 8 | Without hourly data, the share of production used directly on site is an illustrative scenario by kind of property: home 25, 35, 50 %; business 45, 60, 75 %; farm 30, 45, 60 %; commercial building 40, 55, 70 % of each month's consumption. These have no external source. Are they plausible? What would you use? |
| 9 | Battery: 90 % round-trip efficiency and the stated usable capacity, with daily throughput limited by surplus and night-time load. Is this adequate for a preliminary estimate? |
| 10 | A battery in an offer is never called compatible with the inverter; the tool says the manufacturers' statement is missing. Is there a check you would trust from datasheet values alone? |

**Wording and limits**

| # | Question |
|---|---|
| 11 | Which of the findings above could harm a correct installer if stated strongly and wrongly? For each, what evidence should be required first? |
| 12 | Is there any finding you would require an engineer to confirm personally before it reaches a customer? |
| 13 | In Moldova, does reviewing installers' offers for a fee require a particular authorisation or attestation? |

## Sign-off

| Method | Accept as written | Accept with changes (list them) | Do not use | May be stated as a conclusion? |
|---|---|---|---|---|
| Document arithmetic (section 3) | | | | |
| Production against PVGIS (section 5) | | | | |
| Direct-use scenarios (6.1) | | | | |
| Battery flows (6.1) | | | | |
| String voltage screening (7) | | | | |
| String current screening (7) | | | | |
| Array power against inverter (7) | | | | |

Name, qualification, date:

Any connection with an installer, distributor or manufacturer whose offers VoltMira may review (please state it, or "none"):

## What happens with your answers

- Changes you require are made in the code and in `methods.md` before any paid report is sold.
- Findings you mark "question only" are worded as questions in the report.
- If you later review individual offers for customers, that is a separate arrangement, with its own fee and turnaround, agreed once we both know how long a review takes.
