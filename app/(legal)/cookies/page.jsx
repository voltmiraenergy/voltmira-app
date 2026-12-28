// app/(legal)/cookies/page.jsx
//
// The sign-in cookie's lifetime comes from lib/authCookie.js (30 days,
// renewed while the app is in use); voltmira_lang is set by the language
// switchers (landing, /login) and the app layout. The My VoltMira cookies
// (vm-my-auth, vm_my) are defined in lib/my/cookies.js; vm-my-auth-code-verifier
// is the Google sign-in's one-time check (lib/my/auth.js handleGoogleStart).
// vm_onboard_done is set by the first-steps card of the dashboard
// (app/(app)/dashboard/OnboardingChecklist.jsx).
// If any changes, change the table too.
import LegalShell from "../LegalShell.jsx";

export const metadata = {
  title: "Cookie Policy | VoltMira",
  description:
    "The cookies VoltMira sets and why. Only strictly necessary cookies, no advertising or cross-site tracking, and cookieless website statistics.",
  alternates: { canonical: "/cookies" },
};

const COOKIES = [
  ["sb-…-auth-token", "Supabase, for VoltMira", "Keeps you signed in to your account or the live demo", "30 days from your last visit, or until you sign out"],
  ["vm-my-auth", "VoltMira", "Keeps you signed in to My VoltMira. Scripts on the page cannot read it", "30 days from your last visit, or until you sign out"],
  ["vm-my-auth-code-verifier", "VoltMira", "Only while you sign in to My VoltMira with Google: a one-time check that the answer from Google belongs to this browser. Scripts on the page cannot read it", "10 minutes, deleted as soon as the sign-in finishes"],
  ["vm_my", "VoltMira", "A marker that says you are signed in to My VoltMira, so the public pages can show \"My VoltMira\" instead of \"Sign in\". It holds no identity and no credential", "30 days, or until you sign out"],
  ["Turnstile cookies, if any", "Cloudflare", "Telling a person from a bot on the sign-in page", "Session"],
  ["voltmira_lang", "VoltMira", "Remembers the language you picked, so the sign-in page opens in it", "1 year"],
  ["vm_onboard_done", "VoltMira", "Remembers that you hid the first steps on your dashboard, so they stay hidden. Set only when you press Hide", "1 year"],
];

const STORAGE = [
  ["voltmira_theme", "Your light or dark theme choice"],
  ["voltmira_lang", "The language you chose, for pages that run in your browser"],
  ["voltmira_dash_tab", "The tab you last opened on your dashboard"],
  ["vm_dx_done", "The clients you left for tomorrow on your dashboard"],
  ["vm_map_asked", "Which client addresses your map and your contacts page have already looked up, so they do not ask again"],
];

export default function Cookies() {
  return (
    <LegalShell title="Cookie Policy" updated="28 December 2026">
      <p className="note">
        We use no advertising or cross-site tracking cookies, so there is no cookie banner: every
        cookie below is either <b>strictly necessary</b> to run the service or remembers a choice you
        made yourself, both of which the ePrivacy rules exempt from consent. This page lists exactly
        what is set and why.
      </p>

      <h2>Cookies</h2>
      <div className="legal-table">
        <table>
          <thead>
            <tr><th scope="col">Cookie</th><th scope="col">Set by</th><th scope="col">Purpose</th><th scope="col">Expires</th></tr>
          </thead>
          <tbody>
            {COOKIES.map(([name, by, why, exp]) => (
              <tr key={name}><td>{/\s/.test(name) ? name : <code>{name}</code>}</td><td>{by}</td><td>{why}</td><td>{exp}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2>Local storage</h2>
      <p>
        A few preferences are kept in your browser&rsquo;s local storage. They are read only by our own
        pages, never sent to us or anyone else, and you can clear them from your browser at any time.
      </p>
      <div className="legal-table">
        <table>
          <thead><tr><th scope="col">Key</th><th scope="col">What it remembers</th></tr></thead>
          <tbody>
            {STORAGE.map(([k, v]) => <tr key={k}><td><code>{k}</code></td><td>{v}</td></tr>)}
          </tbody>
        </table>
      </div>

      <h2>What we don&rsquo;t use</h2>
      <p>
        No Google Analytics, no Meta Pixel, no advertising or retargeting cookies and no cross-site
        tracking. Our website statistics (Vercel Web Analytics) are aggregate and work without setting
        a cookie, so they are not listed above.
      </p>

      <h2>If that changes</h2>
      <p>
        If we ever add a cookie that is not strictly necessary, we will ask for your consent before
        setting it, not after, and update this page.
      </p>

      <h2>Questions</h2>
      <p>
        Our <a href="/privacy">Privacy Policy</a> covers all the data we process. Anything else:{" "}
        <a href="mailto:voltmiraenergy@gmail.com">voltmiraenergy@gmail.com</a>.
      </p>
    </LegalShell>
  );
}
