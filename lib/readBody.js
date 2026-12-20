// lib/readBody.js: the body of a request, read only up to a limit in bytes.
//
// `await req.text()` reads the whole body before anything can be checked, and a request sent in chunks has no content-length to refuse it by,
// so a route that checked only the header and then the text's length still held whatever was sent in memory first. (`text.length` also
// counts characters, not bytes: a body of three-byte letters was let through at three times the limit.) This reads the stream itself, counts
// bytes, and stops and cancels the stream the moment the limit is passed. On Vercel the platform refuses any body over 4.5 MB before the
// function runs; this is the limit of each route inside that, and the only limit on any other host.

/** A declared content-length over the limit, or a body that passes it while it is read: refused with "too_large". */
export async function readBytes(req, max) {
  const declared = Number(req.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) return { ok: false, code: "too_large" };
  if (!req.body) return { ok: true, bytes: new Uint8Array(0) };
  const reader = req.body.getReader();
  const parts = [];
  let n = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      n += value.byteLength;
      if (n > max) {
        try { await reader.cancel(); } catch { /* the stream is dropped either way */ }
        return { ok: false, code: "too_large" };
      }
      parts.push(value);
    }
  } catch {
    return { ok: false, code: "bad_request" };
  }
  const bytes = new Uint8Array(n);
  let at = 0;
  for (const p of parts) { bytes.set(p, at); at += p.byteLength; }
  return { ok: true, bytes };
}

/** The body as text (UTF-8), at most `max` bytes. */
export async function readText(req, max) {
  const r = await readBytes(req, max);
  if (!r.ok) return r;
  return { ok: true, text: new TextDecoder().decode(r.bytes), size: r.bytes.byteLength };
}

/** The body as JSON, at most `max` bytes, with its size in bytes; "bad_request" when it is not JSON. */
export async function readJsonBody(req, max) {
  const r = await readText(req, max);
  if (!r.ok) return r;
  try { return { ok: true, value: JSON.parse(r.text), size: r.size }; } catch { return { ok: false, code: "bad_request" }; }
}

/** A multipart or url-encoded form, at most `max` bytes, parsed from the bytes read (never from an unbounded stream). */
export async function readFormBody(req, max) {
  const r = await readBytes(req, max);
  if (!r.ok) return r;
  try {
    const form = await new Response(r.bytes, { headers: { "content-type": req.headers.get("content-type") || "" } }).formData();
    return { ok: true, form };
  } catch {
    return { ok: false, code: "bad_request" };
  }
}
