// app/(legal)/privacy/page.jsx
//
// Keep the provider list in step with the code: every service named here is
// one the app actually calls (lib/claudeClient.js, lib/telegram.js,
// lib/inverters/*, lib/ratelimit.js, components/SiteDesigner.jsx, ...). When a
// provider is added or dropped, update the table and the date in the same change.
import LegalShell from "../LegalShell.jsx";

export const metadata = {
  title: "Privacy Policy | VoltMira",
  description:
    "What personal data VoltMira processes for solar installers, their clients and leads, which providers help us, how long we keep it and how to exercise your GDPR rights.",
  alternates: { canonical: "/privacy" },
};

const PROVIDERS = [
  ["Supabase", "Database, sign-in and file storage for all app data. My VoltMira uses its own separate project, and Supabase Auth sends its account emails (confirming a new account, choosing a new password)"],
  ["Vercel", "Hosting, application servers and cookieless website statistics"],
  ["Anthropic", "The AI features described in section 4"],
  ["Resend", "Service emails: proposal alerts, new-lead alerts, invitations, password resets"],
  ["Cloudflare Turnstile", "Telling people from bots on the sign-in page"],
  ["Upstash", "Rate limiting, to stop abuse of public forms and the demo"],
  ["Sentry", "Error reports: what broke and on which page, when enabled"],
  ["Google", "Sign in with Google, in VoltMira Studio or My VoltMira, if you choose it, and map imagery in the roof designer when enabled"],
  ["Esri (ArcGIS)", "Map tiles and satellite imagery in the roof designer, in VoltMira Studio's maps of clients, offers and portfolios and on a contact's own page, and in the address map of the homepage, Discover and the offer check (map requests only)"],
  ["OpenStreetMap tile server", "The street map of the address map on Discover and the offer check, when you switch to it (map requests only)"],
  ["OpenStreetMap Nominatim", "Turning an address or a place name into map coordinates, and a point into a village name (the text or the coordinates only)"],
  ["OpenStreetMap Overpass API", "The buildings around a project's address when the roof designer looks for the client's house, where the power grid is around a plant's site outside Moldova, and what a connection route crosses (coordinates only): overpass-api.de, or the private.coffee and kumi.systems mirrors when it is busy. In Moldova the power grid comes from a copy of OpenStreetMap kept in VoltMira, and nothing is sent for it"],
  ["NASA POWER", "Wind data for a plant's site, for the wind screening, recorded temperatures for the proposal check when technical details are entered, and how sunny each month was at a My VoltMira property, to weigh the production readings typed there (coordinates only)"],
  ["European Commission JRC (PVGIS)", "Solar irradiance data for a location (coordinates only)"],
];

const OPTIONAL = [
  ["Telegram", "Delivers the lead assistant's messages through the installer's own bot, and new-lead alerts (the lead's name, phone and what they left) through VoltMira's alerts bot to the team members who connect their own Telegram"],
  ["Meta Platforms (Facebook, Instagram)", "Lead forms: the leads people send through a Facebook page's lead forms, on Facebook or on the Instagram account linked to the page, read once the installer connects that page (section 2)"],
  ["Huawei FusionSolar, Solarman, Growatt", "Production readings, using credentials the installer provides"],
  ["Make.com", "Automations the installer builds in their own Make.com scenario"],
];

export default function Privacy() {
  return (
    <LegalShell title="Privacy Policy" updated="24 December 2026">
      <p className="note">
        This policy explains what personal data VoltMira processes, why, who helps us process it and
        what you can do about it. Our database and application servers are in the EU, we use no
        advertising trackers, and we never sell your data or your clients&rsquo; data.
      </p>

      <h2>1. Who we are</h2>
      <p>
        VoltMira makes VoltMira Studio, free quoting and sales software for solar installers in Moldova and Romania, and a free energy estimate and electricity-bill reading tool for homeowners and businesses on voltmira.com, with My VoltMira, an optional free account for keeping the
        properties and analyses a person chooses to save. It is
        operated by its founder, Bogdan Toctarov, pending formal incorporation. The registered company
        name and address will be published here once incorporation completes. For any privacy question
        or request, write to <a href="mailto:voltmiraenergy@gmail.com">voltmiraenergy@gmail.com</a>.
      </p>
      <p>
        We act in two roles. For installers&rsquo; own accounts, for visitors to voltmira.com and for
        people with a My VoltMira account, VoltMira is the <b>controller</b>. For the information installers enter about their clients
        and leads, <b>the installer is the controller</b> and VoltMira is their <b>processor</b>,
        acting only on their instructions.
      </p>

      <h2>2. What we process</h2>
      <ul>
        <li>
          <b>Installer accounts</b>: name, email, company details, logo and profile photo, team roles,
          and either your password (stored only as a hash by our sign-in provider) or the name and
          email of your Google account if you sign in with Google. VoltMira is free, so we hold no card
          or payment details. Your company&rsquo;s tax id (IDNO), if you enter it, is printed on the
          documents you make for your clients.
        </li>
        <li>
          <b>Installers&rsquo; clients</b>: names, phone numbers, email addresses, property addresses
          and map coordinates, electricity consumption and bills, roof and system details, prices,
          proposals, notes, site photos, and the name and signature a client gives when accepting a
          proposal.
        </li>
        <li>
          <b>People who use an installer&rsquo;s website widget or chat assistant</b>: what they type
          (address, monthly bill, name, phone or email, preferred survey times) and the conversation
          itself. Contact details go to the installer only after the person agrees to it in the chat.
        </li>
        <li>
          <b>Proposal activity</b>: when a client opens a proposal link, we record opens, time viewed,
          interactions with the quote (such as the battery or financing toggles), questions asked to
          the proposal assistant, any discount or option it recorded, and acceptance. This is shown to
          the installer who sent the proposal and is never used for advertising.
        </li>
        <li>
          <b>Deal room documents and bank links</b>: documents an installer files on a plant&rsquo;s
          permit checklist are kept in private storage that only their company can read. When they
          share a read-only link with a bank, we record when it was opened, what was opened or
          downloaded, the questions asked through it, the browser type, and a keyed hash that tells
          one visitor from another. The IP address itself is not stored. This is shown only to the
          installer who shared the link.
        </li>
        <li>
          <b>Connected inverter accounts</b>: if an installer connects a Huawei FusionSolar, Solarman
          or Growatt account, we store its login credentials encrypted with AES-256-GCM and use them
          only to fetch production readings for that installer&rsquo;s systems.
        </li>
        <li>
          <b>Connected Facebook pages</b>: if an installer connects a Facebook page, we store the
          page&rsquo;s access token encrypted with AES-256-GCM and use it only to read the leads people
          send through that page&rsquo;s lead forms, on Facebook or on the Instagram account linked to
          the page: the answers the form asked for, such as name, phone, email and address, and the
          installer&rsquo;s own questions. Answers about a person&rsquo;s birth date, gender, marital
          status or identity numbers are never kept. Disconnecting the page deletes its token at once.
        </li>
        <li>
          <b>Technical data</b>: request logs, which record each web address requested (for the homepage estimate that includes the address and figures typed into it), IP addresses (held briefly for rate limiting and abuse
          prevention) and a shortened browser user-agent string, used for security and for the
          &ldquo;proposal opened&rdquo; alert.
        </li>
        <li>
          <b>Visitors to voltmira.com</b>: aggregate page statistics collected without cookies. An
          address typed into the homepage estimate is turned into map coordinates by OpenStreetMap
          Nominatim, and the coordinates are sent to PVGIS for solar data (section 5). We do not save
          the address or tie the answer to you, unless you press Save in My VoltMira (below); the solar data is kept only for a location rounded to
          about a kilometre, so the same place is not looked up twice. The same holds for the figures
          typed into the offer check.
        </li>
        <li>
          <b>The independent check on the proposal page</b>: the offer you confirmed, the address and your
          answers go to our server, which calculates the assessment without any AI and without a database.
          The address text goes to OpenStreetMap Nominatim, the coordinates to PVGIS and, if you entered
          technical details, to NASA POWER for recorded temperatures. We store none of it unless you press Save in My VoltMira (below), and keep none of it
          in our logs, and keep a sun-data answer in memory only under coordinates rounded to about a
          kilometre. The assessment is a preliminary screening from public data and the values you gave.
        </li>
        <li>
          <b>My VoltMira accounts</b> (optional, for homeowners, businesses and farms): your email address
          and a password you choose, and your language. Our server passes the password on to our sign-in provider
          without keeping or logging it, and the provider stores only a one-way hash of it. The email address is used to confirm a new account once,
          by a link, and to send a link for a new password when you ask for one (there is no phone number). If you choose &ldquo;Continue with Google&rdquo; instead, Google confirms your email
          address to our sign-in provider and also passes on the name and picture of your Google account;
          My VoltMira uses only the email address. Only what you choose to save is kept: the properties you add (a name, a type, the
          address or place, yearly electricity use, roof tilt and direction, electricity supplier, how much
          power you use in the daytime, existing solar capacity, and whether you have a car charger;
          whatever you leave empty stays empty), and the analyses you press Save on (the values you
          confirmed, the results, findings, assumptions and sources as VoltMira calculated them, short
          excerpts of an offer beside each value it was read from, and the version of the method). Nothing
          is saved until you press Save, and the original offer or bill file is never saved. If you use the home tools of a property, what you
          type there is kept too: each month&rsquo;s electricity bill (kWh, amount and currency), each month&rsquo;s production reading, the
          equipment you list (type, maker, model, serial number, quantity, install, warranty and service dates, the installer&rsquo;s name and
          contact, and a note), and where each question to an installer stands, with your note of the answer. To weigh production readings
          against the weather, the coordinates of the property&rsquo;s saved estimate go to NASA POWER, and the answer is kept only in our
          server&rsquo;s memory. This data lives in a database project separate from VoltMira Studio, the installer app, and
          each person can read only their own records.
        </li>
      </ul>

      <h2>3. Why we process it, and on what legal basis</h2>
      <p>
        We rely on the EU General Data Protection Regulation (GDPR) and, in Moldova, Law no. 133/2011
        on personal data protection.
      </p>
      <ul>
        <li><b>Running your My VoltMira account</b> (sign-in, language, and the properties, analyses and home records you
          choose to save): performance of our contract with you. You can delete all of it at any time in
          Settings.</li>
        <li><b>Providing the service you signed up for</b> (accounts, quotes, proposals, alerts and
          support): performance of our contract with you.</li>
        <li><b>Processing your clients&rsquo; and leads&rsquo; data on your instructions</b>: our
          contract with you as your processor (GDPR Article 28). The lawful basis for collecting that
          data is yours, as its controller.</li>
        <li><b>Keeping the service secure</b> (rate limiting, bot protection at sign-in, error
          monitoring): our legitimate interest in a safe, working service.</li>
        <li><b>Measuring how the website is used</b>, in aggregate and without cookies: legitimate
          interest.</li>
        <li><b>Service emails</b> (proposal alerts, invitations, password resets): contract. We send
          no marketing email without your consent.</li>
      </ul>

      <h2>4. AI features</h2>
      <p>Some features use Claude, an AI model provided by Anthropic, through Anthropic&rsquo;s commercial API:</p>
      <ul>
        <li>
          <b>Bill reading</b>: a photo or PDF of an electricity bill is sent to Anthropic to read the
          consumption, billing period, tariff, amount due and supplier. On the homepage estimate this
          happens only after you tick a box agreeing to it. For a PDF, its text is taken out on our
          server and only that text is sent; a photo is shrunk and re-saved in your browser first,
          which also drops the camera&rsquo;s location and device details. VoltMira does not store the
          file or what was read from it. You see every value, with the words printed on the bill it came
          from, and correct it before anything is used; an installer does the same in their workspace.
          The reader has no tools and is told to treat anything written in a bill as data, not as
          instructions.
        </li>
        <li>
          <b>Proposal reading</b>: on the proposal check page, a solar proposal and the documents that
          go with it (an annex, equipment datasheets), up to six at a time, as PDFs, Excel workbooks,
          CSV files or photos, are opened in your browser, and each file itself never leaves your
          device. Email addresses, phone numbers, IBANs, identifiers that follow a label such as
          &ldquo;IDNO&rdquo;, and the name or address that follows a label such as &ldquo;Client&rdquo;
          or &ldquo;Address&rdquo; are replaced with placeholders where we can find them, and you see
          the exact text that would be sent, in a box you can edit. Names and addresses that carry no
          label cannot be found reliably, so personal details can remain: check the text before you tick
          the box that sends it. A scanned PDF or a photo has no text to mask: your browser turns each
          page into a picture (a photo is re-saved, which drops the camera&rsquo;s location and device
          details), you see every picture and can black out any part of it, and the picture with your
          black-out is what is sent. Pictures can show names, addresses, signatures and account
          numbers. Only that text and those pictures go to our server and on to Anthropic, which reads
          them with an AI model and sends the reading back. VoltMira does not store the text, the
          pictures or the reading and keeps no part of them in its logs; our hosting provider&rsquo;s
          request log records that a request was made, not what it contained. How long Anthropic keeps
          what it receives is set by its own terms. To notice the same file added twice, your browser
          computes a fingerprint of each file (a SHA-256 hash, from which the file cannot be rebuilt);
          the check then records, for each document, its file name, what it is, its page count and that
          fingerprint, never its contents, and they are kept only if you save the check to your account.
          You see every value beside the words it was read from, or marked as read from a picture, and
          correct it before anything is used. This reader is experimental: it has not yet been tested
          on real proposals, and reading pictures has not been tested either.
        </li>
        <li>
          <b>Energy yield studies</b>: when a user reads a wind or solar study from its PDF, the
          browser picks the pages with the energy results and only their text is sent to Anthropic to
          read the figures (for a scanned study, only the pages the user chose). VoltMira does not
          store the file, and the user reviews every value before it is applied.
        </li>
        <li>
          <b>Parts list</b>: the installer&rsquo;s description of a system and their own catalog are
          sent to draft a bill of materials.
        </li>
        <li>
          <b>Proposal assistant</b>: a client&rsquo;s questions and the figures from that proposal are
          sent to answer them. If the installer turns on negotiation, the assistant may record a
          discount or one of the alternative options the installer attached, but only within limits
          the installer set, and our server checks every such offer against those limits.
        </li>
        <li>
          <b>Lead assistant</b>: messages on the installer&rsquo;s website chat or Telegram bot are sent
          to answer the homeowner and prepare an estimate.
        </li>
      </ul>
      <p>
        Under Anthropic&rsquo;s commercial terms, data sent through its API is not used to train its
        models; how long Anthropic keeps what it receives is set by its own terms, not ours. The
        assistants say they are AI, and none of them makes a decision with legal or
        similarly significant effect on anyone: prices, contracts and site surveys are confirmed by the
        installer.
      </p>

      <h2>5. Who helps us</h2>
      <p>These providers process personal data for us, each only to deliver its part of the service and under its own data processing terms:</p>
      <div className="legal-table">
        <table>
          <thead><tr><th scope="col">Provider</th><th scope="col">What for</th></tr></thead>
          <tbody>
            {PROVIDERS.map(([name, what]) => <tr key={name}><td>{name}</td><td>{what}</td></tr>)}
          </tbody>
        </table>
      </div>
      <p>Only when an installer connects them:</p>
      <div className="legal-table">
        <table>
          <thead><tr><th scope="col">Provider</th><th scope="col">What for</th></tr></thead>
          <tbody>
            {OPTIONAL.map(([name, what]) => <tr key={name}><td>{name}</td><td>{what}</td></tr>)}
          </tbody>
        </table>
      </div>

      <h2>6. Where your data is, and transfers outside the EU</h2>
      <p>
        Our database (Supabase) and application servers (Vercel) are in the EU, in Stockholm, Sweden.
        Some providers are based outside the EU, notably Anthropic, Resend and Sentry in the United
        States. Where personal data leaves the EU, the transfer relies
        on an adequacy decision of the European Commission (such as the one for the United Kingdom, or
        the EU-US Data Privacy Framework for certified companies) or on the Commission&rsquo;s Standard
        Contractual Clauses. Write to us for a copy of the safeguards that apply.
      </p>

      <h2>7. How long we keep it</h2>
      <ul>
        <li>Account and workspace data, including clients, leads and proposals: while the account is
          open, then deleted within 30 days of closing it.</li>
        <li>My VoltMira: your email, language, properties, saved analyses and home records are kept while you keep the
          account; there is no automatic expiry in this version. In Settings you can delete your saved
          data, or the whole account, at any time. Deletion is immediate in the live database; the
          database provider&rsquo;s own backups age out on its schedule, and we cannot restore one
          person&rsquo;s data. The links in account emails are short-lived and work once.</li>
        <li>Proposal activity: up to 24 months, then deleted.</li>
        <li>Leads from the chat assistant, with the summary it prepared: in the installer&rsquo;s
          workspace until the installer deletes them or closes the account.</li>
        <li>Live demo workspaces: sample data only, deleted automatically after a short period.</li>
        <li>Rate-limit counters: expire automatically within a day at most.</li>
        <li>Backups: a rolling 30-day window.</li>
      </ul>

      <h2>8. Cookies and local storage</h2>
      <p>
        We use no advertising or tracking cookies. The only cookies set are strictly necessary: keeping
        you signed in, and bot protection at sign-in. If you use My VoltMira, a sign-in
        cookie that scripts cannot read is kept for up to 30 days, together with a small marker cookie that
        lets the public pages show &ldquo;My VoltMira&rdquo; instead of &ldquo;Sign in&rdquo; and holds no
        identity. Your theme and
        language choices are remembered in your browser&rsquo;s local storage and never leave your
        device. See the <a href="/cookies">Cookie Policy</a> for the full list.
      </p>

      <h2>9. Your rights</h2>
      <p>
        You can ask to access, correct, delete or export your personal data, to restrict or object to
        its processing, and to withdraw any consent you gave. Account owners can delete their account
        and all its data at any time from Settings, and so can people with a My VoltMira account (their saved
        data, or the whole account). To get a copy of your saved data, or for anything else, write to{" "}
        <a href="mailto:voltmiraenergy@gmail.com">voltmiraenergy@gmail.com</a>; we reply within one
        month.
      </p>
      <p>
        If you are a client or lead of an installer who uses VoltMira, the installer controls your data,
        so please contact them first. We will help them answer you, and if you write to us directly we
        will pass your request on.
      </p>
      <p>
        You can also complain to a data protection authority: ANSPDCP in Romania, the National Center
        for Personal Data Protection (CNPDCP) in Moldova, or the authority where you live in the EU.
      </p>

      <h2>10. Security</h2>
      <p>
        Data is encrypted in transit (TLS) and at rest. Each company&rsquo;s data is isolated with
        row-level security (in My VoltMira each person can read only their own records, and the workspace
        never uses an administrative key), service keys follow least privilege, credentials for connected accounts are
        encrypted with AES-256-GCM, and backups run daily. No system is perfectly secure; if a breach
        puts your data at risk we will tell affected account owners and the competent authority as the
        law requires.
      </p>

      <h2>11. Children</h2>
      <p>VoltMira is a business tool and is not directed at children under 16.</p>

      <h2>12. Changes to this policy</h2>
      <p>
        We will email account owners at least 14 days before any material change. The date at the top
        of this page always shows the current version.
      </p>
    </LegalShell>
  );
}
