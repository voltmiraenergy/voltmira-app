// lib/my/links.js: where the public pages are, in each language, and how a property is handed to them. Only an opaque id ever travels in an
// address (?property=<uuid>): never an address, a bill or a figure. The page asks for the property's details itself, as the signed-in person.
import { cleanId } from "./paths.js";
import { SITE_PATHS } from "../sitePaths.js";

const HOME = SITE_PATHS.home;
const DISCOVER = SITE_PATHS.discover;
const VERIFY = SITE_PATHS.verify;
const PRIVACY = "/privacy";
const TERMS = "/terms";

export const homeFor = (lang) => HOME[lang] || HOME.ro;
export const privacyFor = () => PRIVACY;
export const termsFor = () => TERMS;

const withProperty = (path, propertyId) => {
  const id = cleanId(propertyId);
  return id ? `${path}?property=${id}` : path;
};

/** The Discover tool (its own page since the v12 homepage), optionally with a property chosen. */
export const discoverFor = (lang, propertyId = null) => withProperty(DISCOVER[lang] || DISCOVER.ro, propertyId);
/** The Verify tool, optionally with a property chosen. */
export const verifyFor = (lang, propertyId = null) => withProperty(VERIFY[lang] || VERIFY.ro, propertyId);
