// lib/pdfBrowser.test.js: which installed browser local PDFs borrow (lib/renderProposalPdf.js). An Edge update in
// December 2026 made Edge quit at launch, and Edge was the only Windows choice, so every local PDF failed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { localBrowserPaths } from "./renderProposalPdf.js";

const only = (...have) => (p) => have.includes(p);
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const EDGE = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";

test("Windows: Chrome before Edge, only browsers that are installed", () => {
  assert.deepEqual(localBrowserPaths("win32", {}, only(CHROME, EDGE)), [CHROME, EDGE]);
  assert.deepEqual(localBrowserPaths("win32", {}, only(EDGE)), [EDGE]);
  assert.deepEqual(localBrowserPaths("win32", {}, only()), []);
});

test("CHROME_EXECUTABLE_PATH goes first, the installed ones stay as fallbacks", () => {
  assert.deepEqual(localBrowserPaths("win32", { CHROME_EXECUTABLE_PATH: "D:\\chrome\\chrome.exe" }, only(EDGE)), ["D:\\chrome\\chrome.exe", EDGE]);
});

test("macOS and Linux keep a Chrome-first list", () => {
  assert.equal(localBrowserPaths("darwin", {}, () => true)[0], "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  assert.equal(localBrowserPaths("linux", {}, () => true)[0], "/usr/bin/google-chrome");
});
