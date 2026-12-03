/**
 * Which links count as Microsoft 365 apps (the Teams app launcher: Outlook,
 * Word, Excel, OneDrive/SharePoint, Planner, To Do, Loop, ...). These open as
 * tabs in the app tab bar instead of the default browser.
 *
 * Pure (no Electron imports) so it is unit-testable.
 */

// Exact hosts and domain suffixes the launcher links to.
const M365_DOMAINS = [
  "office.com", // www.office.com, outlook.office.com, to-do.office.com, tasks.office.com, forms.office.com, ...
  "office365.com", // outlook.office365.com
  "cloud.microsoft", // m365.cloud.microsoft, outlook.cloud.microsoft, loop.cloud.microsoft, planner.cloud.microsoft, ...
  "microsoft365.com", // www.microsoft365.com
  "sharepoint.com", // SharePoint and OneDrive for Business (<tenant>-my.sharepoint.com)
  "onenote.com", // www.onenote.com (OneNote for the web)
  "live.com", // onedrive.live.com, outlook.live.com, *.officeapps.live.com (Office web viewers/editors)
  "microsoftstream.com",
  "powerbi.com",
  "powerapps.com",
  "powerautomate.com",
  "dynamics.com",
  "yammer.com",
  // My Apps portal: launches company single-sign-on apps such as Workday, which
  // then load in the same tab.
  "myapps.microsoft.com",
  "myapplications.microsoft.com",
  "account.activedirectory.windowsazure.com",
  "myaccount.microsoft.com",
  "mysignins.microsoft.com",
  "whiteboard.microsoft.com",
  "clipchamp.com",
];

// Teams itself is handled by the main window, never as an app tab. Sign-in
// pages are never tabs either: apps open them as popups and wait for the
// result through the popup's opener.
const EXCLUDED_HOSTS = [
  "teams.cloud.microsoft",
  "teams.microsoft.com",
  "teams.live.com",
  "login.live.com",
];

function hostnameOf(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

function matchesDomain(hostname, domain) {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

function isM365AppUrl(url) {
  const hostname = hostnameOf(url);
  if (!hostname) return false;
  if (EXCLUDED_HOSTS.some((host) => matchesDomain(hostname, host))) return false;
  return M365_DOMAINS.some((domain) => matchesDomain(hostname, domain));
}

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

module.exports = { isM365AppUrl, launchKeyOf };
