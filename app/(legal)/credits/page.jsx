// app/(legal)/credits/page.jsx — the photographs and videos on the homepage and sign-in page.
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
const CC0 = { name: "Creative Commons Zero (CC0 1.0), public domain dedication", href: "https://creativecommons.org/publicdomain/zero/1.0/" };
const PEXELS = { name: "Pexels License", href: "https://www.pexels.com/license/" };
const CCBYSA4 = { name: "Creative Commons Attribution-ShareAlike 4.0 licence (CC BY-SA 4.0)", href: "https://creativecommons.org/licenses/by-sa/4.0/" };
const CCBYSA3 = { name: "Creative Commons Attribution-ShareAlike 3.0 licence (CC BY-SA 3.0)", href: "https://creativecommons.org/licenses/by-sa/3.0/" };
const CCBY4 = { name: "Creative Commons Attribution 4.0 licence (CC BY 4.0)", href: "https://creativecommons.org/licenses/by/4.0/" };

// Homepage v11: four photographs of Moldova from Wikimedia Commons, each under CC BY-SA 4.0, which asks for the author, the licence and a note of any change.
// The changes are listed once below the list: resized, colour-adjusted, and (the dawn photograph only) a second layer cut from its dark shapes.
const MOLDOVA = [
  { title: "Pragurile Nistrului. Dimineața pe răcoare. 2", author: "Alexandru Damashkan", href: "https://commons.wikimedia.org/wiki/File:Pragurile_nistrului._Dimineata_pe_racoare_._2.jpg", where: "Homepage, first screen: the sky and the river, under the moving sun" },
  { title: "Monasterio Orheiul Vechi, Orhei, Moldavia", author: "Diego Delso", href: "https://commons.wikimedia.org/wiki/File:Monasterio_Orheiul_Vechi,_Orhei,_Moldavia,_2023-11-02,_DD_09-11_HDR.jpg", where: "The page of the sun and the solar market in numbers, first screen (earlier a homepage band above the comparison of the sun in Europe)" },
  { title: "Lacul Comsomolistilor mun. Balti", author: "Bogachuk Anya", href: "https://commons.wikimedia.org/wiki/File:Lacul_Comsomolistilor_mun._Balti.jpg", where: "Homepage, the band about who pays" },
  { title: "Sunset Moldova", author: "Evghenii Pitica", href: "https://commons.wikimedia.org/wiki/File:Sunset_Moldova.jpg", where: "Homepage, closing section" },
  // homepage v14 and the sign-in page: three photographs of solar installations (Germany and Spain), same licence, cropped and resized
  { title: "Gutshof Nassanger, Scheune (a farm building with a solar roof, Germany)", author: "Ermell", href: "https://commons.wikimedia.org/wiki/File:Gutshof_Nassanger_Scheune-20220807-RM-161209.jpg", where: "Homepage, first screen, and the sign-in page" },
  { title: "Paneles solares en Cariñena, España (solar trackers, Spain)", author: "Diego Delso", href: "https://commons.wikimedia.org/wiki/File:Paneles_solares_en_Cari%C3%B1ena,_Espa%C3%B1a,_2015-01-08,_DD_09-12_PAN.JPG", where: "Homepage, the band above the independence statement" },
  { title: "Solaranlage auf einem Hausdach (solar panels on a house roof, Germany)", author: "Jürgen Striewski", href: "https://commons.wikimedia.org/wiki/File:Solaranlage_auf_einem_Hausdach.jpg", where: "Discover page" },
  // the sign-in page (2026-11-11): a wind farm in Calabria, same licence, cropped to its right half and resized
  { title: "Montebello Jonico, Parco Eolico di Fucidà (a wind farm on a hill above the sea, Italy)", author: "Benjamin Smith", href: "https://commons.wikimedia.org/wiki/File:Montebello_Jonico_-_Parco_Eolico_di_Fucid%C3%A0.jpg", where: "The My VoltMira sign-in page until 15 December 2026 (cropped to the right half)" },
];

const PHOTOS = [
  {
    title: "Solar panels (rows of panels on grass under a blue sky)",
    author: "Matt Bango",
    source: "StockSnap",
    href: "https://stocksnap.io/photo/solar-panels-GYLEJICBQT",
    licence: CC0,
    where: "VoltMira Studio, top of the dashboard; offers for systems on the ground",
  },
  {
    title: "Solar building",
    author: "Matt Bango",
    source: "StockSnap",
    href: "https://stocksnap.io/photo/solar-building-EPYDFKPLZJ",
    licence: CC0,
    where: "Homepage, the section on why a solar purchase should not need blind trust (earlier the offer check card), and the first screen of the offer check page",
  },
  {
    title: "Solar panels (an array in evening light)",
    author: "Matt Bango",
    source: "StockSnap",
    href: "https://stocksnap.io/photo/solar-panels-EFYB8VJXNT",
    licence: CC0,
    where: "Homepage, the VoltMira Studio section (earlier the estimate card), the first screen of the Discover page, and the VoltMira Studio sign-in page",
  },
  {
    title: "Solar panels (a field under green hills)",
    author: "Matt Bango",
    source: "StockSnap",
    href: "https://stocksnap.io/photo/solar-panels-VZK8YEAJDO",
    licence: CC0,
    where: "Homepage, the Discover section (earlier the band above the independence statement)",
  },
  {
    title: "Landscape sky",
    author: "Sergei Gussev",
    source: "StockSnap",
    href: "https://stocksnap.io/photo/landscape-sky-OYCUFAGHPN",
    licence: CC0,
    where: "Homepage, closing section",
  },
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
    where: "Homepage, closing section (earlier the band between the estimate and the offer check, shown mirrored)",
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
  // the preview of both products, /preview (2026-12-06): a solar park with wind turbines in Klanxbüll, Germany
  {
    title: "20131002 xl wiki 5191 (wind turbines above a solar park, Klanxbüll, Germany)",
    author: "Molgreen",
    source: "Wikimedia Commons",
    href: "https://commons.wikimedia.org/wiki/File:20131002_xl_wiki_5191.JPG",
    licence: CCBYSA3,
    where: "The homepage's first screen until 7 December 2026, and the link previews shared before then (resized and converted to modern image formats; the adapted image is shared under the same licence)",
  },
  // the My VoltMira sign-in page (2026-12-16): a giant solar canopy in Barcelona, first published on Unsplash under CC0
  {
    title: "Barcelona, Spain (a giant solar canopy against an evening sky)",
    author: "Biel Morro",
    source: "Wikimedia Commons",
    href: "https://commons.wikimedia.org/wiki/File:Barcelona,_Spain_(Unsplash_HCha-UHkIg8).jpg",
    licence: CC0,
    where: "Homepage, first screen; the first screens of the FAQ, About, Methodology and Site map pages; and, until 23 December 2026, the My VoltMira sign-in page and its home screen before anything is saved",
  },
  // the My VoltMira sign-in page since 2026-12-23 (the user: the canopy "repeats too often"): a street in Aichach, Bavaria, in the evening sun
  {
    title: "GER Aichach, Grubetstraße 004 (a street in the evening sun, and a house with a solar roof)",
    author: "-wuppertaler",
    source: "Wikimedia Commons",
    href: "https://commons.wikimedia.org/wiki/File:GER_Aichach,_Grubetstra%C3%9Fe_004.jpg",
    licence: CCBY4,
    where: "The My VoltMira sign-in page, and its home screen before anything is saved (resized and converted to modern image formats)",
  },
  // the homepage's first screen as video (Batch 14, 2026-12-07): two clips cut into one silent loop
  {
    title: "Wind farms Tattendorf and Pottendorf in Lower Austria, Austria-hover VNr°0012 (video)",
    author: "D-Kuru",
    source: "Wikimedia Commons",
    href: "https://commons.wikimedia.org/wiki/File:Wind_farms_Tattendorf_and_Pottendorf_in_Lower_Austria,_Austria-hover_VNr%C2%B00012.webm",
    licence: CCBYSA4,
    where: "Homepage, first screen video, and the link previews of every page (a 7.8 second cut, resized, without sound, joined to the clip below with crossfades; one frame is the still picture; the adapted video and pictures are shared under the same licence)",
  },
  {
    title: "Agrivoltaics pilot plant at Heggelbach Farm in Germany 05 (video)",
    author: "Tobi Kellner",
    source: "Wikimedia Commons",
    href: "https://commons.wikimedia.org/wiki/File:Agrivoltaics_pilot_plant_at_Heggelbach_Farm_in_Germany_05.webm",
    licence: CC0,
    where: "Homepage, first screen video, the solar panels over a wheat field (a 7.8 second cut, resized, without sound)",
  },
];

const FONTS = [
  { name: "Inter", notice: "Copyright 2020 The Inter Project Authors", href: "https://github.com/rsms/inter" },
  { name: "Inter Tight", notice: "Copyright 2020 The Inter Tight Project Authors", href: "https://github.com/rsms/inter" },
  { name: "JetBrains Mono", notice: "Copyright 2020 The JetBrains Mono Project Authors", href: "https://github.com/JetBrains/JetBrainsMono" },
];

export default function Credits() {
  return (
    <LegalShell title="Photo Credits" updated="23 December 2026">
      <p className="note">
        The photographs on our homepage and sign-in page come from Wikimedia Commons, Unsplash and Pexels. The Unsplash and Pexels licences
        allow free commercial use without attribution, but the photographers deserve the credit, so
        here it is. The photos of Moldova are used under the licence their authors chose, which does require it. The photos of
        installations show installations elsewhere, not VoltMira customer projects.
      </p>

      <h2>Photographs of Moldova</h2>
      <ul>
        {MOLDOVA.map((p) => (
          <li key={p.href}>
            <a href={p.href} target="_blank" rel="noopener noreferrer">&ldquo;{p.title}&rdquo;</a>
            {" by "}<b>{p.author}</b>{" on Wikimedia Commons, used under the "}
            <a href={CCBYSA4.href} target="_blank" rel="noopener noreferrer">{CCBYSA4.name}</a>.
            {" "}<span className="muted">Used on: {p.where}.</span>
          </li>
        ))}
      </ul>
      <p className="muted">
        Changes made to these photographs: each was resized (some also cropped) and colour-adjusted for the page, and converted to modern image formats. From the first-screen photograph a second
        layer was made that keeps only its dark shapes (the far shore&rsquo;s trees and the rock) as transparent artwork, so that the sun on that page can set behind them.
        The adapted images are shared under the same licence.
      </p>

      <h2>Other photographs and videos used</h2>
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
          {" "}<span className="muted">Used on: the homepage estimate and offer check, and the client map in VoltMira Studio.</span>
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
        <li>
          The names and places of Moldova&rsquo;s cities, towns and villages come from{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>,
          {" "}&copy; OpenStreetMap contributors, available under the{" "}
          <a href="https://opendatacommons.org/licenses/odbl/" target="_blank" rel="noopener noreferrer">Open Database License</a>.
          {" "}<span className="muted">Used on: the client map, in VoltMira Studio.</span>
        </li>
        <li>
          The country&rsquo;s outline comes from{" "}
          <a href="https://www.geoboundaries.org" target="_blank" rel="noopener noreferrer">geoBoundaries</a>
          {" "}(UNHCR, OCHA FISS), available under{" "}
          <a href="https://creativecommons.org/licenses/by/3.0/igo/" target="_blank" rel="noopener noreferrer">CC BY 3.0 IGO</a>.
          {" "}<span className="muted">Used on: the client map, in VoltMira Studio.</span>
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
