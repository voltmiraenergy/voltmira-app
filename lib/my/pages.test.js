// lib/my/pages.test.js: rules about the SHAPE of My VoltMira that a reader of the code (or a future change) must not be able to break unnoticed:
// what it may import, what it may print, which pages need a sign-in, how every route is built, that nothing private can be cached or indexed.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isAppPath } from "../appPaths.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const noComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/[^\n]*/g, "$1");
function walk(dir, out = []) {
  if (!fs.existsSync(path.join(ROOT, dir))) return out;
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name).replaceAll("\\", "/");
    if (e.isDirectory()) walk(rel, out); else if (/\.(jsx?|mjs)$/.test(e.name)) out.push(rel);
  }
  return out;
}
/** The application's own code: not tests, not the test-only simulation of Supabase. */
const appCode = () => [...walk("lib/my"), ...walk("app/my"), ...walk("app/api/my")].filter((f) => !/\.test\.js$/.test(f) && !f.startsWith("lib/my/testing/"));

test("My VoltMira reaches the consumer project only through lib/consumerDb.js, as the signed-in person: no installer client, no service-role key, no admin door", () => {
  for (const f of appCode()) {
    const code = noComments(read(f));
    assert.ok(!/from\s+["'][./]*(?:lib\/)?supabase(?:-browser)?\.js["']|supabaseAdmin|supabaseServer|supabaseBrowser/.test(code), `${f}: the installer app's database client`);
    assert.ok(!/SUPABASE_SERVICE_ROLE_KEY|consumerSupabaseAdmin|consumerClientConfig|NEXT_PUBLIC_SUPABASE/.test(code), `${f}: a key or door My VoltMira must not use`);
    if (f !== "lib/my/client.js") assert.ok(!/from\s+["']@supabase\//.test(code), `${f}: a database library outside lib/my/client.js`);
  }
  const client = noComments(read("lib/my/client.js"));
  assert.ok(/consumerUserConfig\(env\)/.test(client) && !/consumerDbStatus|service/i.test(client), "the client is made from the anon-key config of the guarded door");
});

test("the browser never talks to the database: no Supabase library or project address in any file the browser loads for My VoltMira", () => {
  const browserFiles = [...walk("app/my").filter((f) => /_components\/.+\.jsx?$/.test(f)), "public/vm/save.js", "app/_verify/viewer.js"];
  for (const f of browserFiles) {
    const code = noComments(read(f));
    assert.ok(!/supabase/i.test(code), `${f}: mentions Supabase`);
    for (const m of code.matchAll(/fetch\(\s*([`"'])([^`"']+)/g)) assert.ok(m[2].startsWith("/"), `${f}: a request to another origin: ${m[2]}`);
  }
});

test("the test-only simulation of Supabase and the real-Postgres harness are never imported by the application", () => {
  for (const f of [...walk("lib"), ...walk("app"), ...walk("proxy.js".replace(/\.js$/, "")), "proxy.js"].filter((x) => x && !/\.test\.js$/.test(x) && !x.startsWith("lib/my/testing/"))) {
    const code = noComments(read(f));
    assert.ok(!/my\/testing\/|fakeSupabase|pgliteDb|@electric-sql\/pglite/.test(code), `${f} imports test-only code`);
  }
  const pkg = JSON.parse(read("package.json"));
  assert.ok(pkg.devDependencies["@electric-sql/pglite"] && !(pkg.dependencies || {})["@electric-sql/pglite"], "the real-Postgres harness is a development dependency only");
});

test("nothing in My VoltMira prints: no console call carries an address, a code, a token or an error message to the logs", () => {
  for (const f of appCode()) assert.ok(!/\bconsole\.(log|error|warn|info|debug|trace)\b/.test(noComments(read(f))), `${f} prints`);
  for (const f of ["public/vm/save.js"]) assert.ok(!/\bconsole\./.test(noComments(read(f))), `${f} prints`);
});

test("the save box on the public pages signs in with an e-mail and a password, by the same rules as My VoltMira, and never with the switched-off codes", async () => {
  const src = noComments(read("public/vm/save.js"));
  const { PASSWORD_MIN, PASSWORD_MAX_BYTES } = await import("./passwordStrength.js");
  assert.equal(Number((src.match(/const PW_MIN = (\d+);/) || [])[1]), PASSWORD_MIN, "the shortest password");
  assert.equal(Number((src.match(/const PW_MAX_BYTES = (\d+);/) || [])[1]), PASSWORD_MAX_BYTES, "the longest password");
  for (const route of ["/api/my/auth/signin", "/api/my/auth/signup", "/api/my/auth/forgot", "/api/my/auth/resend"]) assert.ok(src.includes(route), route);
  for (const gone of ["/api/my/auth/start", "/api/my/auth/verify", "one-time-code"]) assert.ok(!src.includes(gone), `${gone} is not used`);
  // every language has every text the file asks for
  const keys = [...new Set([...src.matchAll(/\bt\("(\w+)"/g)].map((m) => m[1]))];
  const block = (lang) => (src.match(new RegExp(`\\b${lang}: \\{([\\s\\S]*?)\\n  \\},`)) || [])[1] || "";
  for (const lang of ["ro", "en", "ru"]) for (const k of keys) assert.ok(new RegExp(`\\b${k}: "`).test(block(lang)), `${lang}: ${k}`);
});

test("every private page asks who the visitor is before it does anything else; only the sign-in pages do not", () => {
  const pages = walk("app/my").filter((f) => /\/page\.jsx$/.test(f));
  assert.ok(pages.length >= 9, pages.join(", "));
  for (const f of pages) {
    const open = f === "app/my/login/page.jsx" || f === "app/my/auth/confirm/page.jsx";
    const code = noComments(read(f));
    if (open) assert.ok(!/requireMy\(/.test(code) || f.endsWith("login/page.jsx"), `${f}`);
    else assert.ok(/await requireMy\(/.test(code), `${f} never asks for a sign-in`);
  }
});

test("every data route is built the same way: dynamic, in the Node runtime, handed to a handler that checks the origin, the sign-in and the limits", () => {
  const routes = walk("app/api/my").filter((f) => /route\.js$/.test(f));
  assert.ok(routes.length >= 12, routes.join(", "));
  for (const f of routes) {
    const code = noComments(read(f));
    assert.match(code, /export const dynamic = "force-dynamic"/, f);
    assert.match(code, /export const runtime = "nodejs"/, f);
    assert.match(code, /deps\(req\)/, `${f} does not pass the environment, address and limiter`);
    const methods = [...code.matchAll(/export (?:const|async function|function) (GET|POST|PATCH|PUT|DELETE|HEAD|OPTIONS)\b/g)].map((m) => m[1]);
    assert.ok(methods.length >= 1 && methods.every((m) => ["GET", "POST", "PATCH", "DELETE"].includes(m)), `${f}: ${methods}`);
    assert.ok(!methods.includes("OPTIONS"), `${f}: no CORS: these routes answer this site only`);
  }
  // and every handler of the data API goes through the shared wrapper
  const api = noComments(read("lib/my/api.js"));
  for (const m of api.matchAll(/export const (\w+) = \(([^)]*)\) =>\s*(\w+)\(/g)) assert.equal(m[3], "withUser", `${m[1]} is not wrapped by withUser`);
  assert.ok((api.match(/export const /g) || []).length >= 10);
});

test("a state-changing route is refused from another site, and a reading route is never open to one: the wrapper's mutate flag is on unless the route only reads", () => {
  const api = noComments(read("lib/my/api.js"));
  const reads = [...api.matchAll(/export const (\w+) = \([^)]*\) => withUser\([\s\S]*?\}, \{ mutate: false/g)].map((m) => m[1]);
  assert.deepEqual(reads.sort(), ["getPropertyApi", "listPropertiesApi"]);
});

test("the only raw HTML a page writes is the saved result's data block, escaped by safeJson", () => {
  const hits = [];
  for (const f of walk("app/my")) if (/dangerouslySetInnerHTML/.test(noComments(read(f)))) hits.push(f);
  assert.deepEqual(hits, ["app/my/analyses/[id]/page.jsx"]);
  const code = noComments(read("app/my/analyses/[id]/page.jsx"));
  assert.match(code, /dangerouslySetInnerHTML=\{\{ __html: safeJson\(/);
  assert.ok(!/<script\b/.test(code), "no script tag in a React page: the viewer loads from an effect, the data sits in an inert template");
});

test("nothing private can be cached or indexed: the proxy and the configuration both say so for every My VoltMira path", () => {
  const proxy = read("proxy.js"), cfg = read("next.config.mjs");
  assert.match(proxy, /isMyPath\(path\) \|\| isMyApi\(path\)/);
  assert.match(proxy, /"Cache-Control", "private, no-store, max-age=0"/);
  assert.match(proxy, /"X-Robots-Tag", "noindex, nofollow"/);
  for (const src of ["/my/:path*", "/my", "/api/my/:path*"]) assert.ok(cfg.includes(`source: "${src}"`), src);
  assert.ok(cfg.includes('"Cache-Control", value: "private, no-store, max-age=0"') || cfg.includes('key: "Cache-Control", value: "private, no-store, max-age=0"'));
  // the installer app's gate is untouched and handled after, so a My VoltMira path can never fall into it
  assert.ok(proxy.indexOf("isMyPath(path)") < proxy.indexOf("const isProtected"), "My VoltMira is decided before the installer gate");
  for (const p of ["/dashboard", "/projects", "/settings", "/team", "/leads", "/studio", "/portfolios", "/admin"]) assert.ok(isAppPath(p), `the installer gate still guards ${p}`);
  assert.match(proxy, /const isProtected =[\s\S]{0,80}isAppPath\(path\)/);
  assert.ok(!isAppPath("/my") && !isAppPath("/my/settings"), "My VoltMira is not in the installer's list");
  // pages that read the verify strings must have their source in the function
  for (const k of ['"/my"', '"/my/*"', '"/my/*/*"', '"/my/*/*/*"']) assert.ok(cfg.includes(`${k}: ["./app/_landing/verify.html"]`), k);
});

test("the three free route names of the product brief redirect to the workspace, and the installer's names are left alone", () => {
  const cfg = read("next.config.mjs");
  for (const n of ["properties", "analyses", "reports"]) assert.ok(cfg.includes(`source: "/${n}", destination: "/my/${n}"`), n);
  for (const taken of ["/login", "/dashboard", "/settings"]) assert.ok(!cfg.includes(`source: "${taken}", destination:`), `${taken} still belongs to the installer app`);
  for (const taken of ["app/login/page.jsx", "app/(app)/dashboard", "app/(app)/settings"]) assert.ok(fs.existsSync(path.join(ROOT, taken)), `${taken} is still there`);
});

test("the stylesheets follow the design system: no cyan, the three site fonts only, no gradients on the workspace, and the radius rule", () => {
  const hue = (hex) => {
    const n = parseInt(hex.length === 4 ? hex.slice(1).split("").map((c) => c + c).join("") : hex.slice(1), 16);
    const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((x) => x / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
    if (!d) return { h: 0, s: 0 };
    const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: (h * 60 + 360) % 360, s: d / (1 - Math.abs(max + min - 1)) };
  };
  for (const f of ["public/vm/my.css", "public/vm/save.css", "public/landing/v10/landing-v10.css", "public/landing/v11/landing-v11.css", "public/verify/verify.css"]) {
    const css = read(f);
    for (const m of css.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
      const { h, s } = hue("#" + m[1]);
      assert.ok(!(h >= 165 && h <= 200 && s > 0.35), `${f}: a cyan: #${m[1]}`);
    }
    assert.ok(!/cyan|aqua|turquoise/i.test(css), f);
  }
  const my = read("public/vm/my.css");
  assert.ok(!/linear-gradient|radial-gradient/.test(noComments(my.replace(/\.si-stage::before\{[^}]*\}/g, ""))), "no gradient on the workspace (only the veil over the sign-in photograph)");
  assert.match(my, /--f:'VM Inter'/); assert.match(my, /--fd:'VM Inter Tight'/); assert.match(my, /--fm:'VM Mono'/);
  assert.ok(!/fonts\.googleapis|fonts\.gstatic|@import/.test(my), "fonts are the site's own files");
  for (const m of my.matchAll(/url\((\/landing\/v8\/fonts\/[^)]+)\)/g)) assert.ok(fs.existsSync(path.join(ROOT, "public", m[1])), m[1]);
});

test("the pages and components follow the design rules in their own source: no em dash, middle dot, check mark or status dot", () => {
  const BAD = new RegExp("[" + String.fromCharCode(0x2014, 0x2713, 0x2714, 0x2705, 0x25cf, 0x25cb) + "]");
  const MIDDLE = String.fromCharCode(0x00b7);
  for (const f of [...walk("app/my"), ...walk("lib/my").filter((x) => !x.endsWith(".test.js") && !x.includes("/testing/")), "public/vm/save.js", "public/vm/save.css", "public/vm/my.css"]) {
    const s = read(f);
    assert.ok(!BAD.test(s), `${f}`);
    assert.ok(!s.replaceAll("кВт" + MIDDLE + "ч", "").includes(MIDDLE), `${f}: a middle dot`);
  }
});

test("the strength of a new password stands clear of its field: a line of three steps and a word, one component for both forms", () => {
  // the user, 2026-12-24, of the three grey squares glued to the field: "remove the square". The page's reset of margins (.my p{margin:0})
  // outranked the component's own, so the line touched the field; the reset now weighs nothing, and the line has its own space.
  const css = read("public/vm/my.css").replace(/\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/(?:^|[},\s])\.my (?:h[1-4]|p|ul|ol|dl|dd|figure)(?:,[^{}]*)?\{margin:0\}/.test(css), "no reset that outranks a component's own margin");
  assert.match(css, /:where\(\.my\) p,[^{}]*\{margin:0\}/, "the reset is there, without weight");
  const top = Number(/\.pw-str\{display:grid;margin:(\d+)px 0 0;/.exec(css)?.[1]);
  assert.ok(top >= 10, `the line starts ${top}px under the field, clear of the ring drawn round a field in use`);
  assert.match(css, /\.pw-str>\*\{grid-area:1\/1\}/, "the rule and the line take the same place, so the button below never moves");
  assert.match(css, /\.pw-str-now\{[^}]*visibility:hidden\}/, "no empty squares before anything is typed");
  assert.match(css, /\.pw-str\.on \.pw-str-now\{visibility:visible\}\s*\.pw-str\.on \.pw-str-rule\{visibility:hidden\}/);
  const one = noComments(read("app/my/_components/PwStrength.jsx"));
  assert.match(one, /aria-live="polite"/); assert.match(one, /<span className="pw-str-bar" aria-hidden="true">/, "the word says it; the line is only seen");
  for (const f of ["LoginForm", "PasswordForm"]) {
    const code = noComments(read(`app/my/_components/${f}.jsx`));
    assert.match(code, /<PwStrength id="[\w-]+" password=\{password\} score=\{score\} c=\{c\} \/>/, f);
    assert.ok(!/pw-str-bar|si-str/.test(code), `${f}: no copy of its own`);
  }
});

test("a browser that has not finished loading cannot submit a form by itself: the forms that carry an address or an e-mail stay inert until the page is interactive", () => {
  for (const f of ["LoginForm", "PropertyForm", "AnalysisMeta"]) {
    const code = noComments(read(`app/my/_components/${f}.jsx`));
    assert.match(code, /const ready = useHydrated\(\)/, f);
    assert.match(code, /disabled=\{busy \|\| !ready\}/, f);
  }
  // false on the server and during hydration, true after: the server's answer is used while the browser takes the page over
  assert.match(noComments(read("app/my/_components/useHydrated.js")), /useSyncExternalStore\(subscribe, \(\) => true, \(\) => false\)/);
});

test("what was typed while the page was still loading stays: each field drawn from state takes over what it holds when the page becomes interactive", () => {
  // found 2026-12-23: React's first redraw put back the empty address drawn on the server, so the first letters typed were lost and the
  // code went to another address. The field is read before any redraw (a layout effect), and only when the person has changed it.
  const hook = noComments(read("app/my/_components/useHydrated.js"));
  assert.match(hook, /export function useKeepEarlyTyping\(ref, set\) \{\s*useLayoutEffect\(\(\) => \{/);
  assert.match(hook, /if \(el && el\.value !== el\.defaultValue\) set\(el\.value\);/);
  // the fields that are on the page when it arrives and are drawn from state; the code field only appears later, in the browser
  for (const [f, ref, setter] of [["LoginForm", "emailRef", "setEmail"], ["PropertyForm", "kwhRef", "setKwh"], ["AnalysisMeta", "nameRef", "setName"]]) {
    const code = noComments(read(`app/my/_components/${f}.jsx`));
    assert.match(code, new RegExp(`useKeepEarlyTyping\\(${ref}, ${setter}\\);`), f);
    assert.match(code, new RegExp(`<input ref=\\{${ref}\\}[^>]*value=\\{\\w+\\}[^>]*onChange=`), f);
  }
});
