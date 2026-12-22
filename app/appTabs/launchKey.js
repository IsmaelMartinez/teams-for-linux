/**
 * The key that identifies a tab's link, so the same link selects its open tab.
 *
 * Pure (no Electron imports) so it is unit-testable.
 */

/**
 * Identifies "the same link" so clicking Outlook twice in the launcher switches
 * to the open Outlook tab rather than opening a second one. The query stays in
 * the key: it is what tells two documents apart (SharePoint's
 * `onedrive.aspx?id=...`), so different files always get their own tab. Only
 * the fragment and a trailing slash are ignored; the host is case-insensitive.
 */
function launchKeyOf(url) {
  try {
    const parsed = new URL(url);
    const pathname =
      parsed.pathname.length > 1 && parsed.pathname.endsWith("/")
        ? parsed.pathname.slice(0, -1)
        : parsed.pathname;
    return parsed.origin.toLowerCase() + pathname + parsed.search;
  } catch {
    return null;
  }
}

module.exports = { launchKeyOf };
