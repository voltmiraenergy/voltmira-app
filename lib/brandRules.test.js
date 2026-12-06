// The installer app's look, held by a test (Batch 5 of the "one brand, two doors" plan): no shouted capitals, no
// spaced-out labels, corners of at most 8px, flat buttons and cards, and one shared tag in place of a dozen
// hand-made chips. The test reads the style sources as text, so it catches a rule the moment it is written back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { TABLE } from "./i18n.js";
import { tagClass, stateClass, TAG_TONES } from "../components/ui/tagClass.js";
import { stageClass } from "../app/(app)/studio/stageTone.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const rel = (p) => relative(ROOT, p).split(sep).join("/");

function walk(dir) {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && /\.(css|jsx?|mjs)$/.test(d.name) && !/\.test\.(js|mjs)$/.test(d.name))
    .map((d) => join(d.parentPath ?? d.path, d.name));
}

// Every installer style source: the app's pages and the shared components, plus the two public error screens.
const FILES = [...walk(join(ROOT, "app", "(app)")), ...walk(join(ROOT, "components")),
  join(ROOT, "app", "not-found.jsx")].map((p) => ({ path: rel(p), lines: readFileSync(p, "utf8").split(/\r?\n/) }));

/** Lines matching `re`, minus the allowed [file, text on the line] pairs and lines `skip` excuses, as "file:line  text". */
function offenders(re, allow = [], skip = () => false) {
  const out = [];
  for (const f of FILES) {
    f.lines.forEach((line, i) => {
      re.lastIndex = 0;
      if (!re.test(line) || skip(line)) return;
      if (allow.some(([file, bit]) => f.path.endsWith(file) && line.includes(bit))) return;
      out.push(`${f.path}:${i + 1}  ${line.trim().slice(0, 140)}`);
    });
  }
  return out;
}

test("the scan covers the installer app (a moved folder must not make the rules pass by reading nothing)", () => {
  assert.ok(FILES.length > 150, `only ${FILES.length} files read`);
  for (const must of ["app/(app)/AppTheme.jsx", "app/(app)/dx.css", "app/(app)/studio/hub.css", "components/SiteDesigner.css"]) {
    assert.ok(FILES.some((f) => f.path === must), must + " is read");
  }
});

test("no label is set in capitals by a style", () => {
  assert.deepEqual(offenders(/text-transform:\s*uppercase|textTransform:\s*["']uppercase["']/), []);
});

test("no label is spaced out (letter-spacing above .02em); codes people type keep their spacing", () => {
  const ALLOW = [
    ["components/PhoneField.jsx", "letter-spacing"],        // the country code beside a phone number (shared with /my/login)
    ["app/(app)/settings/FeesPanel.jsx", ".fp-idno .input"], // a 13-digit IDNO being typed
    ["app/(app)/portfolios/portfolio.css", ".pk-card"],      // the payment test card number
  ];
  const wide = [];
  for (const o of offenders(/letter-spacing:\s*\.?\d|letterSpacing:\s*["']?\.?\d/, ALLOW)) {
    for (const m of o.matchAll(/(letter-spacing|letterSpacing):\s*["']?(\.?\d[\d.]*)(em|px)?/g)) {
      const v = Number(m[2]);
      const px = m[3] === "px" || (!m[3] && m[1] === "letterSpacing"); // a bare number in a style object is px
      if (px ? v > 0.3 : v > 0.02) { wide.push(o); break; }
    }
  }
  assert.deepEqual(wide, []);
});

test("corners stay at 8px or less: the brand's corner (round bars, toggles and number circles excepted)", () => {
  const ALLOW = [["components/BootSplash.jsx", ".vm-boot-tile"]]; // the exact logo tile
  const round = [];
  for (const o of offenders(/border-radius:\s*\d+px|borderRadius:\s*\d+/, ALLOW)) {
    for (const m of o.matchAll(/(?:border-radius:\s*|borderRadius:\s*)(\d+)/g)) {
      const v = Number(m[1]);
      if (v > 8 && v < 50) round.push(o); // 50%+ and 99px are fully round shapes: bars, tracks, knobs, count circles
    }
  }
  assert.deepEqual(round, []);
  const dx = readFileSync(join(ROOT, "app", "(app)", "dx.css"), "utf8");
  assert.match(dx, /--dx-radius:\s*[0-8]px/, "the workspace card corner");
  const theme = readFileSync(join(ROOT, "app", "(app)", "AppTheme.jsx"), "utf8");
  assert.match(theme, /--radius:\s*[0-8]px/, "the app's corner token");
});

test("buttons are flat: no coloured glow (only a 0 0 0 focus ring) and no lift on hover", () => {
  // green, amber and their soft shades as a shadow colour
  const glow = offenders(/box-shadow:[^;}"]*(rgba\(\s*(30\s*,\s*107|42\s*,\s*133|79\s*,\s*181|232\s*,\s*155|244\s*,\s*180|246\s*,\s*185)|color-mix\(in srgb,\s*var\(--(green|amber))/, [],
    (line) => /box-shadow:\s*0 0 0 \d+px (rgba|color-mix)/.test(line)); // a focus or selection ring, not a glow
  assert.deepEqual(glow, []);
  assert.deepEqual(offenders(/:hover[^{]*\{[^}]*translateY\(-/), [], "a card or button that jumps up on hover");
  const theme = readFileSync(join(ROOT, "app", "(app)", "AppTheme.jsx"), "utf8");
  for (const sel of [".btn.primary{", ".btn.amber{"]) {
    const rule = theme.slice(theme.indexOf(sel), theme.indexOf("}", theme.indexOf(sel)));
    assert.match(rule, /box-shadow:none/, sel + " has no shadow");
  }
});

test("the hand-made chips are gone: every page uses the shared tag (.vm-tag)", () => {
  const OLD = ["cs-chip", "sv-chip", "fp-chip", "pp-chip", "gdx-st", "pmt-st", "ws-pill", "pf-badge", "pl-badge", "m-pending"];
  const found = offenders(new RegExp(`\\.(${OLD.join("|")})\\b|["'\` ](${OLD.join("|")})["'\` ]`));
  assert.deepEqual(found, []);
});

test("a missing value is a word, never a dash (lib/emptyValue.js)", () => {
  // a "—" written as a string or between tags is drawn on screen; in a comment it is not
  const drawn = offenders(/["'`>]—["'`<]/, [], (line) => /^\s*(\/\/|\*|\/\*|\{\/\*)/.test(line));
  assert.deepEqual(drawn, []);
});

test("the shared tag and state word come in four tones, each with its own colours", () => {
  assert.deepEqual([...TAG_TONES], ["ok", "warn", "bad", "info"]);
  assert.equal(tagClass("ok"), "vm-tag ok");
  assert.equal(tagClass(), "vm-tag", "no tone is the quiet tag");
  assert.equal(tagClass("loud"), "vm-tag", "an unknown tone falls back to quiet, never to a made-up class");
  assert.equal(tagClass("warn", { outline: true, className: "x" }), "vm-tag warn outline x");
  assert.equal(stateClass("bad"), "vm-state bad");
  assert.equal(stateClass("nope", "y"), "vm-state y");
  const theme = readFileSync(join(ROOT, "app", "(app)", "AppTheme.jsx"), "utf8");
  for (const tone of TAG_TONES) {
    assert.match(theme, new RegExp(`\\.app \\.vm-tag\\.${tone}\\{[^}]*color:var\\(--`), `.vm-tag.${tone}`);
    assert.match(theme, new RegExp(`\\.app \\.vm-state\\.${tone}\\{color:var\\(--`), `.vm-state.${tone}`);
  }
  assert.match(theme, /\.app \.vm-tag\{[^}]*border-radius:4px/, "a tag is a 4px tag, never a pill");
  assert.match(theme, /\.app \.vm-tag\{[^}]*text-transform:none/);
});

test("Studio stages map onto the tag tones", () => {
  assert.equal(stageClass("green"), "vm-tag ok pv-stage");
  assert.equal(stageClass("green-soft"), "vm-tag ok pv-stage");
  assert.equal(stageClass("amber"), "vm-tag warn pv-stage");
  assert.equal(stageClass("red"), "vm-tag bad pv-stage");
  assert.equal(stageClass("blue"), "vm-tag info pv-stage");
  assert.equal(stageClass("grey"), "vm-tag pv-stage", "an unmapped stage is the quiet tag");
});

test("no wording shouts: words in capitals are only acronyms and codes", () => {
  const ACRONYMS = new Set(["IDNO", "IDNP", "PVGIS", "MPPT", "IBAN", "ANAF", "ANRE", "LCOE", "JSON", "JPEG", "POST",
    "HTTPS", "RESEND", "FEE", "PDF", "API", "URL", "TVA", "CRM", "ФЭС", "СЕС", "РНОКПП", "ЄДРПОУ", "IMEI", "SCADA"]);
  const loud = [];
  for (const [key, row] of Object.entries(TABLE)) {
    for (const [lang, v] of Object.entries(row || {})) {
      if (typeof v !== "string") continue;
      for (const w of v.match(/\p{Lu}{4,}/gu) || []) if (!ACRONYMS.has(w)) loud.push(`${key} [${lang}] ${w}`);
    }
  }
  assert.deepEqual(loud, []);
});
