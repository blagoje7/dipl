/**
 * Handing the user a file.
 *
 * Two cases, and they are genuinely different:
 *
 *   - the content is already in the browser (something built from an
 *     API response) — wrap it in a Blob and click a link at it;
 *   - the content is a URL the backend serves with its own filename —
 *     click a link at that instead. Fetching it into JavaScript first
 *     would mean reading the Content-Disposition header and rebuilding
 *     the download by hand, which is work to reproduce what the browser
 *     already does.
 */

/** A filename that will not upset a filesystem. */
export function safeFilename(name: string): string {
  return name.replace(/[^\w.-]+/g, "_").replace(/^[._]+|[._]+$/g, "") || "download";
}

/** Save content the browser already holds. */
export function downloadBlob(content: string, mimeType: string, filename: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  try {
    click(url, safeFilename(filename));
  } finally {
    // Freed immediately: the click has already started the download, and
    // leaving object URLs behind keeps their blobs alive for the life of
    // the page.
    URL.revokeObjectURL(url);
  }
}

/** Save whatever the backend serves at a URL, under the name it gives. */
export function downloadUrl(url: string): void {
  // No `download` attribute on purpose: the server sends a
  // Content-Disposition filename, and setting one here would override it.
  click(url);
}

function click(href: string, filename?: string): void {
  const anchor = document.createElement("a");
  anchor.href = href;
  if (filename) anchor.download = filename;
  anchor.style.display = "none";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
