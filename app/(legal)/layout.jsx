// app/(legal)/layout.jsx — loads brand fonts + body styling for legal pages.
// Each page sets its own title, description and canonical; the root layout's
// metadataBase turns "/privacy" into https://voltmira.com/privacy.
import "./legal.css";

export const metadata = {
  robots: { index: true, follow: true },
  openGraph: { siteName: "VoltMira", type: "article", images: ["/og.png"] },
};

export default function LegalLayout({ children }) {
  return (
    <>
      {/* the fonts come from the root layout's /app/fonts.css, served by this site */}
      {children}
    </>
  );
}
