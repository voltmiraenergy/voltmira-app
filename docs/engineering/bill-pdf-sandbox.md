# Reading bill PDFs without parsing them on the server: the plan

Status: a plan (Verify Phase 9, 2026-12-14). Nothing here is built yet. The bill reader stays off unless `BILL_READ=on` (with an
`ANTHROPIC_API_KEY` and a shared rate limiter in production), so nothing changes for anyone until it is switched on.

## What happens today

- **Where.** `/discover` (`app/_landing/page-discover.html`, "Choose bills") posts a bill to `POST /api/bill-read` (`lib/billRoute.js`) when
  `GET /api/bill-read` says the reader is on. `/verify` does not read bills: a bill added there as a document is kept but not read
  (`lib/clarify.js`, `bill_not_read`).
- **How.** The route takes one file of at most 4 MB (`lib/uploadCheck.js`: type sniffed from the bytes, at most 12 pages). An image goes to
  the model as an image. A PDF is **parsed on the server**: `extractPdfPages` runs unpdf 2.1.0 (pdf.js 6.4.299 inside it) in the function's own
  process, then the text of each page goes to the model.
- **Since Phase 9** the body is read only up to its limit even without a content-length (`lib/readBody.js`), and the rate limits come first.

## Why that is worth changing

1. **The parser runs beside the keys.** The function that parses a stranger's PDF also holds `ANTHROPIC_API_KEY` and the rest of the
   server's environment. pdf.js is well maintained, but it is a large parser of a hostile format: in 2024 a crafted font in a PDF could
   run code in pdf.js (CVE-2024-4367, fixed in 4.2.67). One such bug in the version we run would reach those keys.
2. **A small PDF can cost a lot.** A 4 MB file can hold streams that expand to hundreds of MB, or pages that take seconds of CPU each. The
   page and size limits are checked on the bytes, not on what parsing them costs. Today nothing stops a parse that runs until the
   function's time limit, and nothing caps its memory.
3. **It is not how offers are read.** Offers are read in the visitor's browser (`lib/readerWorker.js`, in a Worker with the limits of
   `lib/docLimits.js`, including the expansion limits). The visitor sees the text, then agrees to send it. Bills are the only documents a
   server parses (`extractPdfPages` is the only server-side PDF parser in `app/` and `lib/`), and the privacy page says so: "For a PDF,
   its text is taken out on our server and only that text is sent".

## The options

| | What | Isolation | Work | What it changes for the visitor |
|---|---|---|---|---|
| **A (recommended)** | Read bill PDFs in the browser with the offer reader's Worker; send only the text (and images as images), after the same preview and consent as offers | The server never parses a PDF | Small: the Worker, limits and preview exist; `/api/bill-read` takes `{ pages: [...] }` instead of a file | They see what is sent before it is sent, as with offers. A scanned bill becomes pictures, as offers already do (Phase 2) |
| B | Keep server parsing, in a `worker_thread` with `resourceLimits` (for example 256 MB), a 10 s wall clock (`terminate()`), and `env: {}` so the worker gets no secrets | Stops runaway CPU and memory. Not a security boundary: same process, same memory | Small to medium | Nothing |
| C | A separate function with no secrets in its environment (or a sandbox) that takes bytes and returns page texts | Real: a parser bug reaches nothing worth having | Medium: a second deployment, its own limits, a signed call between the two | Nothing, a little slower |

## Recommendation: A, then remove the server parser

1. `app/_landing/page-discover.html` and its script: read a PDF bill with the same Worker as `/verify` (text PDFs give page texts;
   scans and photos go through the picture path with the same size limits). Show the preview and ask for consent, as `/verify` does.
2. `lib/billRoute.js`: accept `{ pages: string[] }` (checked like `/api/offer-read` checks text: `DOC_LIMITS` per page and in all) or
   `{ image }`. Remove `extractPdfPages` and the `unpdf` import. A PDF file posted to the route is refused with `415 pdf_in_browser`.
3. Tests: the route never imports unpdf (the same kind of check as `lib/readBody.test.js`'s "no route reads a body whole"); page texts over
   the limits are refused; the consent rule holds; the mock still gives its two invented bills.
4. Privacy page (`app/(legal)/privacy/page.jsx`, "Bill reading"): change "its text is taken out on our server" to "its text is taken out
   in your browser", only once step 2 ships, and keep the list of providers the code calls exact.
5. Browser check at 1440, 390 and 320 px in ro, en and ru: a text bill, a scanned bill, a refused bill.

If bills must stay on the server for a reason not known today, do **B and C together**: C for isolation, B inside it for cost.

## What this plan does not cover

- Which model reads the bill, and how well. The bill reader has no evaluation set yet, like the offer reader before Phase 9.
- HEIC photos and Safari/iOS: untested, as for offers.
