// lib/download.js: hand the browser a file made on the page. Client only.

/** @param {BlobPart} data @param {string} type @param {string} name */
export function downloadFile(data, type, name) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
