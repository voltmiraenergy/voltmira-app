"use client";
// components/NewQuoteOffline.jsx: a "New offer" button for a server-rendered page. It opens the short window
// (components/NewOfferHost.jsx), which starts a draft on the device when there is no signal.
import { openNewOffer } from "./NewOfferHost.jsx";

export default function NewQuoteOffline({ className, children }) {
  return <button type="button" className={className} aria-haspopup="dialog" onClick={openNewOffer}>{children}</button>;
}
