/**
 * engine/equipment/sources.js: where every value in VoltMira's equipment register was read.
 *
 * Only the maker's own documents go in: its datasheet (a PDF it publishes) or its own product page. Each source records the address it was
 * read from, the day it was read, the SHA-256 of the exact bytes that were read (so a later reader can tell whether the maker changed the
 * file), the revision the document prints when it prints one, and where in it the values are. A value that could not be read from one of
 * these is not in the register; a model whose document could not be fetched is not in the register.
 *
 * Pure data; no I/O.
 */

/**
 * The order of trust between kinds of source, strongest first. The register itself holds only the first two kinds; the others are where a
 * value of the same equipment can come from in a check (a datasheet the person uploaded, the offer, what the installer says), and the
 * electrical checks use this order to choose (engine/electrical.js).
 */
export const SOURCE_ORDER = ["official_datasheet", "official_page", "certification_listing", "uploaded_datasheet", "offer", "installer_claim"];

const RETRIEVED = "2026-12-12";

export const SOURCES = {
  "jinko-jkm425-445n-54hl4r-v": {
    kind: "official_datasheet", maker: "Jinko Solar",
    title: "JKM425-445N-54HL4R-(V) datasheet",
    url: "https://www.jinkosolar.com/uploads/JKM425-445N-54HL4R-(V)-F4-EN(1).pdf",
    revision: "JKM425-445N-54HL4R-(V)-F4-EN (2023)",
    retrieved: RETRIEVED,
    sha256: "d959fc9edd232458f1b7469f189ffdf296e769845ba96e57438d864a89de946b",
    where: "page 2, SPECIFICATIONS, the STC columns (the table is drawn, not text: read from the page image at 170 dpi)",
    language: "en",
  },
  "trina-tsm-neg9r28-de-2026-a": {
    kind: "official_datasheet", maker: "Trina Solar",
    title: "Vertex S+ NEG9R.28 datasheet (German edition)",
    url: "https://www-cdn.trinasolar.com/wwwstorage/sites/8/260227_Datasheet_Vertex-S_NEG9R.28_DE_2026_A_web.pdf",
    revision: "TSM_DE_2026_A",
    retrieved: RETRIEVED,
    sha256: "4dcf598634431290651b28baed0f99d961900e707ea6d2ab446f25b247c7b473",
    where: "page 2, the electrical data at STC and the temperature ratings",
    language: "de",
  },
  "deye-sun-5-12k-sg04lp3-eu": {
    kind: "official_datasheet", maker: "Deye",
    title: "SUN-5/6/8/10/12K-SG04LP3-EU datasheet",
    url: "https://www.deyeinverter.com/deyeinverter/2026/04/25/BDatasheetSUN-5-12K-SG04LP320260424en-4jti.pdf",
    revision: null,
    retrieved: RETRIEVED,
    sha256: "d23a9afb9f18a043a5c9dcaa683ceac909d29f34875d595a2aa5e4e0afbc9d95",
    where: "page 2, the technical data table (PV string input, AC output, efficiency)",
    language: "en",
  },
  "deye-sun-3-6-6k-sg03lp1-eu": {
    kind: "official_datasheet", maker: "Deye",
    title: "SUN-3.6/5/6K-SG03LP1-EU datasheet",
    url: "https://www.deyeinverter.com/deyeinverter/2023/02/27/rand/3800/%E3%80%90B%E3%80%9130240102200951_%E5%8D%95%E9%A1%B5%20SUN-(3.6-6)K-SG03LP1.pdf",
    revision: null,
    retrieved: RETRIEVED,
    sha256: "87e857c34fc8b9977b4351a185015de2ccce2acfda0b3e27ab92115e4372f087",
    where: "page 2, the technical data table (PV string input, AC output, efficiency)",
    language: "en",
  },
  "deye-sun-3-6k-sg04lp1-eu-240513": {
    kind: "official_datasheet", maker: "Deye",
    title: "SUN-3/3.6/5/6K-SG04LP1-EU datasheet",
    url: "https://www.deyeinverter.com/deyeinverter/2024/05/15/datasheet_sun-3-6k-sg04lp1_240513_en.pdf",
    revision: "240513",
    retrieved: "2026-12-20",
    sha256: "c10f2df1de8cc52478510698642cc35f259308882b9214f2d77c71e00f4e898f",
    where: "page 2, the technical data table (PV string input, AC input/output, efficiency)",
    language: "en",
  },
  "huawei-sun2000-3-10ktl-m1-specs": {
    kind: "official_page", maker: "Huawei",
    title: "SUN2000-3/4/5/6/8/10KTL-M1 specifications (High Current Version)",
    url: "https://solar.huawei.com/en/products/sun2000-3-4-5-6-8-10ktl-m1/specs/",
    revision: null,
    retrieved: RETRIEVED,
    sha256: "d2334a5d9f520b4934985e9b7a11ef8604f6819463da4382212376103577889d",
    where: "the specifications table of the High Current Version (the PDF datasheet could not be fetched: the server answered 504 twice)",
    language: "en",
  },
  "huawei-luna2000-5-10-15-s0-specs": {
    kind: "official_page", maker: "Huawei",
    title: "LUNA2000-5/10/15-S0 specifications",
    url: "https://solar.huawei.com/en/products/luna2000-5-10-15-s0/specs/",
    revision: null,
    retrieved: RETRIEVED,
    sha256: "a014a9a43c673ea624d25b2b89c6f5488a9f8e5e3694e631b110da584c4237d8",
    where: "the specifications table, its footnotes 1 and 6 and the list of compatible inverters",
    language: "en",
  },
  "phono-draco-n-96-16bb-2025-05": {
    kind: "official_datasheet", maker: "Phono Solar",
    title: "Draco Module Series N-TOPCon 96-16BB, 440-460 W datasheet",
    url: "https://www.phonosolar.com/static/upload/file/20260424/GL-EN-210R-DRACO-N-96-16BB-2.pdf",
    revision: "GL-EN-VERSION 2025.05.10",
    retrieved: "2026-12-20",
    sha256: "a9d0b5c64400aadbd13dd6cc6d1cf574733b116bc176f6038f6edb7815b1b466",
    where: "page 2, Electrical Typical Values (the STC columns), Temperature Ratings and Absolute Maximum Rating",
    language: "en",
  },
  "sungrow-sh5-10rt-20-v23": {
    kind: "official_datasheet", maker: "Sungrow",
    title: "SH5.0/6.0/8.0/10RT-20 Residential Hybrid Three Phase Inverter datasheet",
    url: "https://info-support.sungrowpower.com/application/pdf/2024/01/17/DS_20240111_SH5.0_6.0_8.0_10RT-20_Datasheet_V23_EN.pdf",
    revision: "Version 23 (2024)",
    retrieved: "2026-12-20",
    sha256: "587acb6ed532295f28f61680625358c20877bd4bcca2af4fc86c3d062f2b97d2",
    where: "page 2, the table: PV Input, Input / Output (AC), Efficiency, Protection & Function",
    language: "en",
  },
  "fronius-symo-gen24-10-plus-page": {
    kind: "official_page", maker: "Fronius",
    title: "Fronius Symo GEN24 10.0 Plus technical data",
    url: "https://www.fronius.com/en/help-center/solar-energy/products/solar-inverters/gen24/symo-gen24-plus/fronius-symo-gen24-10-0-plus",
    revision: null,
    retrieved: RETRIEVED,
    sha256: "a7dc6bd6d2e292ff1c8747b6d0f1b503975918be78546ebd85b364ae141d59bd",
    where: "the technical data: input data, output data, efficiency",
    language: "en",
  },
};

/**
 * Makers whose models were looked for and could not be read from an official copy, so they are NOT in the register (kept so the gap is
 * visible, not so the values can be used).
 */
export const NOT_IN_REGISTER = [
  { maker: "LONGi", family: "Hi-MO 6 (LR5-54HTH)", reason: "no official datasheet copy could be fetched" },
  { maker: "JA Solar", family: "JAM54D40", reason: "no official datasheet copy could be fetched" },
  { maker: "Pylontech", family: "US5000", reason: "no official datasheet copy could be fetched" },
  { maker: "Deye", family: "SE-G5.1 Pro-B", reason: "the maker's battery site refuses automated reading (403); not worked around" },
];
