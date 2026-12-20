# VoltMira Verify: a guide for the reviewing engineer

VoltMira Verify reads a solar installer's offer for a homeowner, rebuilds the system it describes, and says, finding by finding, what holds
together, what needs a question to the installer, and what cannot be judged from the documents. It is a **preliminary screening**, not a
design, a certificate or an opinion, and the product says so on every result. Your review decides whether its methods and their wording
can be relied on.

## What is in this pack

- `index.md`: the cases, each with its headline and the label of each of the seven areas.
- One folder per case: `request.json` (what the page sent), `assessment.json` (every finding with its rule, formula, inputs and where each
  came from, assumptions, limits, missing items, and the versions the run used), `summary.json` (the figures the regression test checks),
  and the report in English and Romanian (`report-en.pdf`, `report-ro.pdf`, or the HTML when the pack was made without PDFs).
- `methods.md`: how every figure is computed, from what, with which thresholds, and what is not covered. Section 8 lists the points
  for each reviewer.

Every offer and home in the pack is invented. The sun is a recorded PVGIS answer for Chisinau. The offers were written to touch the
cases below, not to be typical.

## What we ask you to judge, most important first

1. **What may be called a problem.** A red finding needs documented values and a crossed limit. Anything resting on an assumption,
   a model or public data is at most a question (`methods.md` 1 and 6.5). Is the line drawn in the right place? Look at any case with
   `inconsistent` or `clarify` in `technical` or `financial`.
2. **The electrical screening** (`methods.md` 7): the voltage formula and margins; the 3 % and 5 % thresholds; the 10 K margin on a
   recorded cold temperature; the NOCT hot-cell model; an operating current over an input's limit as attention rather than a problem; the
   string assignment across inputs; the layout search when the offer gives none; the power coefficient standing in for a missing Vmp one.
   The screening runs on the makers' values in `register-layout-ok` (12 panels in one string), `register-string-too-long` (19 in one
   string: the one red the screening can give) and `register-no-layout` (which wirings could work). The demo offers name no exact models,
   so their technical area shows what happens without the makers' values.
3. **Production** (`methods.md` 5): PVGIS free-standing for panels on a roof; the three roofs read when the roof is not known (south 35,
   east and west 35 averaged, flat 10, case `home-roof-unknown`); the planning band (expected x 0.92 to 1.08) and the production
   difference formula.
4. **Use at home and the battery** (`methods.md` 6.1): the direct-use shares for each kind of property; 90 % round trip; at most one full cycle a day on the monthly path; the
   hourly path from a smart meter's year (case `home-meter`) against the scenario path (`home-demo`).
5. **The seven labels** (`methods.md` 1.6): the rule table and each area's main check. The headline is never better than the weakest area.
6. **The wording.** The reports in English and Romanian: does any sentence say more than the finding behind it?

## What is out of scope

The crediting rules and buy-back prices in Moldova (for the owner and counsel, `methods.md` 6.5), prices (none are judged), cable and breaker
sizing, earthing, shading, and any standard (none is cited, because none has been verified).

## How to send your review

For each point: agree, change (to what), or unsure (what would decide it). Name the case and the finding id (for example `tech.string` in
`confirmed-offer`) where it helps. Changes to a threshold or rule are made in the code with a test, and the regression offers then show,
case by case, what your change moved.
