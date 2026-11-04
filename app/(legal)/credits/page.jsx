// app/(legal)/credits/page.jsx — the photographs on the homepage and sign-in page.
//
// All three come from Unsplash or Pexels, whose licences allow commercial use
// without attribution; they are credited anyway. When a photo is swapped for
// one of a real VoltMira installation, remove its entry here. The photos of
// the retired landing versions (v2 to v7) are no longer shown and not credited.
// (v7 stays on disk, unserved; if it ever returns, its roof-designer screens show Esri World Imagery
// and need that credit back: "Esri, Maxar, Earthstar Geographics, and the GIS User Community".)
// The homepage is set in three typefaces served from this site (public/landing/v8/fonts), each under
// the SIL Open Font License 1.1, which asks for the copyright notice: listed below.
//
// While CNED_DATA is on (a local preview, lib/cnedData.js) it also lists the
// data behind the Green energy map: CNED, BNS and geoBoundaries.
import LegalShell from "../LegalShell.jsx";
import { cnedEnabled } from "../../../lib/cnedData.js";
import { ct } from "../../../lib/cnedText.js";

export const metadata = {
  title: "Photo Credits | VoltMira",
  description: "The photographers behind the images on the VoltMira homepage and sign-in page, and the licences they are used under.",
  alternates: { canonical: "/credits" },
};

const UNSPLASH = { name: "Unsplash License", href: "https://unsplash.com/license" };
const PEXELS = { name: "Pexels License", href: "https://www.pexels.com/license/" };

const PHOTOS = [
  {
    title: "Solar panels on a red tile roof",
    author: "Sergio Martins",
    source: "Unsplash",
    href: "https://unsplash.com/photos/solar-panels-on-a-red-tile-roof-1UtCVFoZwn4",
    licence: UNSPLASH,
    where: "Sign-in page",
  },
  {
    title: "Houses with Solar Panels on Roofs",
    author: "Marianne Rixhon",
    source: "Pexels",
    href: "https://www.pexels.com/photo/houses-with-solar-panels-on-roofs-6233727/",
    licence: PEXELS,
    where: "Homepage, the band between the estimate and the offer check (shown mirrored)",
  },
  {
    title: "Solar Panels during Dusk",
    author: "Magic K",
    source: "Pexels",
    href: "https://www.pexels.com/photo/solar-panels-during-dusk-6729427/",
    licence: PEXELS,
    where: "Homepage, closing section",
  },
  {
    title: "Aerial View of House with Solar Panels in Suburban Area",
    author: "Kindel Media",
    source: "Pexels",
    href: "https://www.pexels.com/photo/9875680/",
    licence: PEXELS,
    where: "Homepage, first screen (cropped, with an example roof outline and panels drawn over it)",
  },
];

const FONTS = [
  { name: "Inter", notice: "Copyright 2020 The Inter Project Authors", href: "https://github.com/rsms/inter" },
  { name: "Inter Tight", notice: "Copyright 2020 The Inter Tight Project Authors", href: "https://github.com/rsms/inter" },
  { name: "JetBrains Mono", notice: "Copyright 2020 The JetBrains Mono Project Authors", href: "https://github.com/JetBrains/JetBrainsMono" },
];

export default function Credits() {
  return (
    <LegalShell title="Photo Credits" updated="2 November 2026">
      <p className="note">
        The photographs on our homepage and sign-in page come from Unsplash and Pexels. Their licences
        allow free commercial use without attribution, but the photographers deserve the credit, so
        here it is. The photos show installations elsewhere, not VoltMira customer projects.
      </p>

      <h2>Photographs used</h2>
      <ul>
        {PHOTOS.map((p) => (
          <li key={p.href}>
            <a href={p.href} target="_blank" rel="noopener noreferrer">&ldquo;{p.title}&rdquo;</a>
            {" by "}<b>{p.author}</b>{" on "}{p.source}, used under the{" "}
            <a href={p.licence.href} target="_blank" rel="noopener noreferrer">{p.licence.name}</a>.
            {" "}<span className="muted">Used on: {p.where}.</span>
          </li>
        ))}
      </ul>

      <h2>Typefaces</h2>
      <ul>
        {FONTS.map((f) => (
          <li key={f.name}>
            <b>{f.name}</b>, {f.notice} (<a href={f.href} target="_blank" rel="noopener noreferrer">source</a>), used under the{" "}
            <a href="https://openfontlicense.org/open-font-license-official-text/" target="_blank" rel="noopener noreferrer">SIL Open Font License 1.1</a>.
            {" "}<span className="muted">Used on: the homepage.</span>
          </li>
        ))}
      </ul>

      <h2>Sun data</h2>
      <ul>
        <li>
          The yearly and monthly solar yield of a roof comes from{" "}
          <a href="https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en" target="_blank" rel="noopener noreferrer">PVGIS</a>,
          {" "}the European Commission&rsquo;s Joint Research Centre.
          {" "}<span className="muted">Used on: the homepage estimate and offer check.</span>
        </li>
        <li>
          Addresses are found with OpenStreetMap&rsquo;s Nominatim search, &copy; OpenStreetMap contributors, available under the{" "}
          <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener noreferrer">Open Database License</a>.
          {" "}<span className="muted">Used on: the homepage estimate and offer check.</span>
        </li>
      </ul>

      <h2>Map and grid data</h2>
      <ul>
        <li>
          The substations, high-voltage lines, towns and villages a plant&rsquo;s grid connection is measured against come from{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>,
          {" "}&copy; OpenStreetMap contributors, available under the{" "}
          <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener noreferrer">Open Database License</a>.
          {" "}<span className="muted">Used on: a plant&rsquo;s grid connection, in Portfolios.</span>
        </li>
      </ul>

      {/* the data behind the Green energy map, listed only while it is shown (CNED_DATA, lib/cnedData.js) */}
      {cnedEnabled() && (
        <>
          <h2>Data and maps</h2>
          <ul>
            <li>{ct("cr_cned", "en")}</li>
            <li>{ct("cr_bns", "en")}</li>
            <li>{ct("cr_shapes", "en")} <a href="https://www.geoboundaries.org" target="_blank" rel="noopener noreferrer">geoboundaries.org</a></li>
          </ul>
        </>
      )}

      <h2>Corrections</h2>
      <p>
        If you took one of these photographs and the credit is wrong or incomplete, or you would
        rather we stopped using it, write to{" "}
        <a href="mailto:voltmiraenergy@gmail.com">voltmiraenergy@gmail.com</a> and we will correct
        or remove it promptly.
      </p>
    </LegalShell>
  );
}
