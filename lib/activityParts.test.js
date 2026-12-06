// The activity feed as text pieces (lib/activity.js activityParts): every placeholder filled, the bold part marked, and nothing a person
// typed can become markup (the pieces are drawn as React text by components/ActivityText.jsx).
import { test } from "node:test";
import assert from "node:assert/strict";
import { activityParts } from "./activity.js";

const join = (parts) => parts.map((p) => (p.b ? `[${p.text}]` : p.text)).join("");

test("a translated row fills every placeholder, the address an offer was e-mailed to included", () => {
  const parts = activityParts({ key: "act_emailed", params: { b: "Casa Popescu", to: "ion@example.md" } }, "ro");
  const s = join(parts);
  assert.match(s, /\[Casa Popescu\]/, "the bold part");
  assert.match(s, /ion@example\.md/, "the address, which used to show as {to}");
  assert.ok(!/\{[a-z_]+\}/.test(s), "no placeholder left: " + s);
});

test("a name with markup in it stays text", () => {
  const parts = activityParts({ key: "act_sent", params: { b: '<img src=x onerror="alert(1)">' } }, "en");
  assert.deepEqual(parts.find((p) => p.b), { text: '<img src=x onerror="alert(1)">', b: true }, "kept as text, drawn as text");
  const legacy = activityParts({ text: "Follow-up sent for <b>Ana <script>x</script></b> (day 3)" }, "en");
  assert.equal(join(legacy), "Follow-up sent for [Ana <script>x</script>] (day 3)");
});

test("an old row with no key: its <b> marks the bold part, in either escaped form", () => {
  assert.equal(join(activityParts({ text: "Marked <b>Vila</b> as won" }, "ro")), "Marked [Vila] as won");
  assert.equal(join(activityParts({ text: "Marked &lt;b&gt;Vila&lt;&#x2F;b&gt; as won" }, "ro")), "Marked [Vila] as won");
  assert.equal(join(activityParts({ key: "act_no_such_key", text: "Plain words" }, "ru")), "Plain words", "an unknown key falls back to the stored words");
  assert.deepEqual(activityParts(null, "en"), []);
});
