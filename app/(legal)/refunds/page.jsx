// app/(legal)/refunds/page.jsx
import LegalShell from "../LegalShell.jsx";

export const metadata = {
  title: "Refund Policy | VoltMira",
  description:
    "VoltMira is free and sells nothing, so there is nothing to refund. A payment made to us by mistake is returned in full.",
  alternates: { canonical: "/refunds" },
};

export default function Refunds() {
  return (
    <LegalShell title="Refund Policy" updated="5 December 2026">
      <p className="note">
        VoltMira is free for everyone, for homeowners and for installers using VoltMira Studio. We sell
        nothing: there is no subscription, no fee for a signed job and no commission, so there is nothing
        to pay and nothing to refund.
      </p>

      <h2>A payment made by mistake</h2>
      <p>
        If money ever reached us by mistake, for example a transfer sent to us instead of to an
        installer, we return it in full, at any time. Email{" "}
        <a href="mailto:voltmiraenergy@gmail.com">voltmiraenergy@gmail.com</a> with the transfer
        reference. We reply within <b>2 business days</b>, and the money is sent back by bank transfer.
        This never limits any right you have under the law of your country.
      </p>

      <h2>Paying your installer</h2>
      <p>
        Installers issue their own invoices from VoltMira Studio. A refund of what you paid an installer
        is between you and that installer: VoltMira never receives that money.
      </p>

      <h2>If this changes</h2>
      <p>
        If we ever charge for something, this page will say how refunds work at least 30 days before
        the charge starts, as our <a href="/terms">Terms of Service</a> promise.
      </p>

      <h2>Contact</h2>
      <p>
        Any question:{" "}
        <a href="mailto:voltmiraenergy@gmail.com">voltmiraenergy@gmail.com</a>.
      </p>
    </LegalShell>
  );
}
