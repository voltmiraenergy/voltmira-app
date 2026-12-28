// lib/guideSwitch.js — the in-app guide's chapters that depend on a switch (app/(app)/guide/page.jsx). Pure.
// <!--ON:x-->…<!--/ON--> is kept while switch x is on, <!--OFF:x-->…<!--/OFF--> while it is off; the marks themselves go.
export const bySwitch = (html, on) => String(html)
  .replace(/<!--ON:(\w+)-->([\s\S]*?)<!--\/ON-->/g, (_, k, s) => (on[k] ? s : ""))
  .replace(/<!--OFF:(\w+)-->([\s\S]*?)<!--\/OFF-->/g, (_, k, s) => (on[k] ? "" : s));
